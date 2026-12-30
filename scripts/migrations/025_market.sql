CREATE TABLE market_checkouts (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), principal text NOT NULL,
 operation uuid NOT NULL, digest text NOT NULL, plan jsonb NOT NULL,
 created timestamptz NOT NULL DEFAULT now(), UNIQUE(principal,operation)
);
CREATE INDEX market_history ON market_checkouts(principal,created DESC);
CREATE TABLE market_attempts (
 checkout uuid REFERENCES market_checkouts, store_id uuid REFERENCES stores,
 error text NOT NULL, PRIMARY KEY(checkout,store_id)
);
CREATE UNIQUE INDEX one_market_child ON shop_orders(group_id,store_id) WHERE source='market';
ALTER TABLE shop_orders ADD CHECK(source<>'market' OR group_id IS NOT NULL);
CREATE TRIGGER immutable_order_group BEFORE UPDATE OF group_id ON shop_orders FOR EACH ROW EXECUTE FUNCTION protect_order_history();
CREATE INDEX basket_owner ON shop_baskets(principal) WHERE items <> '[]';
CREATE TABLE market_marks (
 principal text NOT NULL, kind text NOT NULL CHECK(kind IN ('product','store','recent')),
 target uuid NOT NULL, touched timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(principal,kind,target)
);
CREATE INDEX market_marks_recent ON market_marks(principal,kind,touched DESC);
CREATE INDEX market_new ON shop_products(published DESC,id) WHERE status='published' AND approved;
CREATE VIEW market_daily AS SELECT created::date AS day,store_id,state,payment,count(*) orders,
 sum((snapshot->>'total')::bigint) order_value_mmk FROM shop_orders WHERE source='market' GROUP BY 1,2,3,4;
