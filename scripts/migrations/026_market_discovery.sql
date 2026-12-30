CREATE TABLE market_home (
 singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),
 sections text[] NOT NULL,
 updated timestamptz NOT NULL DEFAULT now()
);
INSERT INTO market_home(sections) VALUES(ARRAY['arrivals','shops','recent']);
CREATE INDEX market_product_saves ON market_marks(target)
 WHERE kind='product' AND principal LIKE 'market:u:%';
CREATE INDEX market_child_receipt ON shop_orders(group_id,principal) WHERE group_id IS NOT NULL;
CREATE INDEX market_products_by_category ON shop_products(category,store_id)
 WHERE status='published' AND approved AND (data->'channels'->>'market')::boolean;
