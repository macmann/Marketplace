ALTER TABLE shop_products ADD COLUMN market_hold boolean NOT NULL DEFAULT false,
 ADD COLUMN market_feature boolean NOT NULL DEFAULT false;
ALTER TABLE stores ADD COLUMN market_feature boolean NOT NULL DEFAULT false;
CREATE VIEW market_summaries AS
SELECT p.id,p.store_id,p.category,p.published,p.updated,p.market_feature featured,
 p.data->>'name' name,market_text(p.data)||' '||string_agg(market_text(v.data),' ') words,
 bool_or(x.ok) live,coalesce(min(x.amount) FILTER(WHERE x.ok),min(x.amount)) low,
 coalesce(max(x.amount) FILTER(WHERE x.ok),max(x.amount)) high,
 array_agg(x.amount) FILTER(WHERE x.ok) prices,array_agg(v.id) FILTER(WHERE x.ok) available_ids,
 min(h.due) due
FROM shop_products p JOIN shop_balance v ON v.product=p.id AND v.store_id=p.store_id
CROSS JOIN LATERAL (SELECT coalesce(v.data->>'price',p.data->>'price')::bigint amount,
 v.data->>'availability'<>'sold' AND (v.data->>'tracked'='false' OR v.available>0) ok) x
LEFT JOIN LATERAL (SELECT min(m.expires) due FROM shop_movements m WHERE m.variant=v.id AND m.expires>statement_timestamp() AND NOT EXISTS(SELECT FROM shop_movements r WHERE r.reservation=m.id)) h ON true
WHERE p.status='published' AND p.approved AND NOT p.market_hold AND (p.data->'channels'->>'market')::boolean
 AND v.active AND v.data->>'enabled'='true' AND p.category IS NOT NULL AND p.media[1] IS NOT NULL
GROUP BY p.id;
CREATE TABLE market_index AS SELECT * FROM market_summaries WITH NO DATA;
ALTER TABLE market_index ADD PRIMARY KEY(id), ADD FOREIGN KEY(store_id,id) REFERENCES shop_products(store_id,id) ON DELETE CASCADE;
CREATE FUNCTION market_refresh(product_id uuid) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
 PERFORM 1 FROM shop_products WHERE id=product_id FOR UPDATE;
 DELETE FROM market_index WHERE id=product_id;
 INSERT INTO market_index SELECT * FROM market_summaries WHERE id=product_id;
END $$;
CREATE FUNCTION market_sync() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE target uuid;
BEGIN
 IF TG_TABLE_NAME='shop_products' THEN target:=NEW.id;
 ELSIF TG_TABLE_NAME='shop_variants' THEN target:=coalesce(NEW.product,OLD.product);
 ELSE SELECT product INTO target FROM shop_variants WHERE id=coalesce(NEW.variant,OLD.variant); END IF;
 IF target IS NOT NULL THEN PERFORM market_refresh(target); END IF;
 RETURN NULL;
END $$;
CREATE TRIGGER market_product AFTER INSERT OR UPDATE ON shop_products FOR EACH ROW EXECUTE FUNCTION market_sync();
CREATE TRIGGER market_option AFTER INSERT OR UPDATE OR DELETE ON shop_variants FOR EACH ROW EXECUTE FUNCTION market_sync();
CREATE TRIGGER market_movement AFTER INSERT OR UPDATE OR DELETE ON shop_movements FOR EACH ROW EXECUTE FUNCTION market_sync();
CREATE FUNCTION market_rebuild() RETURNS void LANGUAGE plpgsql AS $$
BEGIN
 LOCK TABLE shop_products,shop_variants,shop_movements IN SHARE MODE;
 DELETE FROM market_index;
 INSERT INTO market_index SELECT * FROM market_summaries;
END $$;
SET LOCAL statement_timeout='5min';
SELECT market_rebuild();
CREATE INDEX market_idx_new ON market_index(published DESC,id);
CREATE INDEX market_idx_low ON market_index(low,id);
CREATE INDEX market_idx_high ON market_index(low DESC,id);
CREATE INDEX market_idx_category ON market_index(category,published DESC,id);
CREATE INDEX market_idx_store ON market_index(store_id,published DESC,id);
CREATE INDEX market_idx_terms ON market_index USING gin(words gin_trgm_ops);
CREATE INDEX market_idx_due ON market_index(due) WHERE due IS NOT NULL;
CREATE INDEX market_idx_recent ON market_index(updated DESC,id);
CREATE INDEX market_idx_feature ON market_index(featured) WHERE featured;
ANALYZE market_index;
