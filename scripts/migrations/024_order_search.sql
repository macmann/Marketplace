-- pg_trgm is already installed by the initial marketplace migration.
CREATE INDEX order_lookup ON shop_orders USING gin
 (lower(ref||' '||(snapshot#>>'{customer,name}')||' '||(snapshot#>>'{customer,phone}')) gin_trgm_ops);
CREATE INDEX order_recent ON shop_orders(store_id,created DESC,id DESC);
