CREATE OR REPLACE FUNCTION capture_cost() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 INSERT INTO business_lines(store_id,order_id,line,category,cost)
 SELECT NEW.store_id,NEW.id,i.n-1,p.category,coalesce(v.cost,(p.data->>'cost')::bigint)
 FROM jsonb_array_elements(NEW.snapshot->'items') WITH ORDINALITY i(item,n)
 LEFT JOIN shop_products p ON p.store_id=NEW.store_id AND p.id=(i.item->>'product')::uuid
 LEFT JOIN business_costs v ON v.store_id=NEW.store_id AND v.target=(i.item->>'variant')::uuid;
 RETURN NEW;
END $$;
