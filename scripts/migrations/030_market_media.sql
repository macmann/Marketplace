-- Keep even aggregate directory counts free of missing cover assets.
CREATE FUNCTION market_cover_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 PERFORM 1 FROM shop_media m JOIN shop_products p ON p.media[1]=m.id AND p.store_id=m.store_id
 WHERE p.id=NEW.id AND p.store_id=NEW.store_id FOR KEY SHARE OF m;
 IF NOT FOUND THEN RETURN NULL; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER market_cover_guard BEFORE INSERT ON market_index FOR EACH ROW EXECUTE FUNCTION market_cover_guard();
CREATE FUNCTION market_cover_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='DELETE' THEN
   DELETE FROM market_index b USING shop_products p WHERE p.store_id=OLD.store_id AND p.media @> ARRAY[OLD.id] AND p.media[1]=OLD.id AND b.id=p.id;
 ELSE
   PERFORM market_refresh(p.id) FROM shop_products p WHERE p.store_id=NEW.store_id AND p.media @> ARRAY[NEW.id] AND p.media[1]=NEW.id ORDER BY p.id;
 END IF;
 RETURN NULL;
END $$;
CREATE TRIGGER market_cover_change AFTER INSERT OR DELETE ON shop_media FOR EACH ROW EXECUTE FUNCTION market_cover_change();
DELETE FROM market_index b USING shop_products p WHERE b.id=p.id AND NOT EXISTS(SELECT FROM shop_media m WHERE m.id=p.media[1] AND m.store_id=p.store_id);
