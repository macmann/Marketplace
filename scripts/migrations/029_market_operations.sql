CREATE TABLE market_tracking(day date, store_id uuid, kind text, count bigint NOT NULL, started timestamptz NOT NULL DEFAULT now(),
 UNIQUE NULLS NOT DISTINCT(day,store_id,kind));
CREATE TABLE market_census(day date,store_id uuid, published int,available int,eligible int, participating boolean, observed timestamptz DEFAULT now(), PRIMARY KEY(day,store_id));
CREATE TABLE market_changes(store_id uuid,product uuid,event text,created timestamptz DEFAULT now());
CREATE INDEX market_changes_time ON market_changes(created,store_id);
CREATE INDEX market_changes_item ON market_changes(product,event);
CREATE INDEX merchant_engagement ON order_activity(created,order_id) WHERE actor LIKE 'm:%';
CREATE INDEX metric_order_date ON shop_orders(created,store_id);
CREATE INDEX metric_order_customer ON shop_orders(store_id,principal,created);
CREATE FUNCTION market_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_TABLE_NAME='stores' THEN
  IF OLD.marketplace_visible AND OLD.catalogue_opt_in IS NOT NULL AND NOT(NEW.marketplace_visible AND NEW.catalogue_opt_in IS NOT NULL) THEN
   INSERT INTO market_changes(store_id,product,event) SELECT store_id,id,'withdraw' FROM market_index WHERE store_id=NEW.id;
  END IF;
 ELSE
  IF NEW.status='published' AND OLD.status IS DISTINCT FROM 'published' THEN
   INSERT INTO market_changes(store_id,product,event) VALUES(NEW.store_id,NEW.id,'publish');
  END IF;
  IF OLD.status='published' AND OLD.approved AND NOT OLD.market_hold AND OLD.data#>>'{channels,market}'='true' AND
    (NEW.status<>'published' OR NOT NEW.approved OR NEW.market_hold OR NEW.data#>>'{channels,market}' IS DISTINCT FROM 'true') THEN
   INSERT INTO market_changes(store_id,product,event) VALUES(NEW.store_id,NEW.id,'withdraw');
  END IF;
 END IF;
 RETURN NULL;
END $$;
CREATE TRIGGER market_change_store AFTER UPDATE OF marketplace_visible,catalogue_opt_in ON stores FOR EACH ROW EXECUTE FUNCTION market_change();
CREATE TRIGGER market_change_product AFTER INSERT OR UPDATE ON shop_products FOR EACH ROW EXECUTE FUNCTION market_change();
CREATE TABLE market_cleanup(id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, actor text NOT NULL,created timestamptz DEFAULT now(),dry boolean NOT NULL,days int NOT NULL,counts jsonb NOT NULL);
CREATE INDEX market_old_plans ON market_checkouts(created);
CREATE INDEX market_old_marks ON market_marks(touched);
CREATE INDEX market_old_baskets ON shop_baskets(updated);
CREATE TABLE market_observation_start(singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),created timestamptz DEFAULT now());
INSERT INTO market_observation_start DEFAULT VALUES;
CREATE FUNCTION market_parent_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.source='market' THEN
  PERFORM 1 FROM market_checkouts WHERE id=NEW.group_id AND principal=NEW.principal FOR KEY SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'missing parent'; END IF;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER market_parent_guard BEFORE INSERT ON shop_orders FOR EACH ROW EXECUTE FUNCTION market_parent_guard();
