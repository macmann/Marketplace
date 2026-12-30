CREATE OR REPLACE VIEW business_collections AS
 SELECT o.store_id,o.id order_id,a.revision,(o.snapshot->>'total')::bigint * CASE WHEN a.after_state->>'payment'='refunded' THEN -1 ELSE 1 END amount,
 CASE WHEN o.snapshot#>>'{payment,type}' IN ('cash','cod','pickup') THEN 'cash' WHEN o.snapshot#>>'{payment,name}'='cash' THEN 'Digital · cash' ELSE o.snapshot#>>'{payment,name}' END method,
 a.actor,a.created FROM shop_orders o JOIN order_activity a ON a.order_id=o.id
 WHERE a.after_state->>'payment' IN ('paid','refunded') AND a.before_state->>'payment' IS DISTINCT FROM a.after_state->>'payment'
 AND a.action<>'lineReturn';

-- Reclassify only the legacy digital label during this locked migration.
ALTER TABLE business_payments DISABLE TRIGGER immutable_collection;
UPDATE business_payments p SET method=c.method FROM business_collections c
WHERE c.order_id=p.order_id AND c.revision=p.revision AND p.method IS DISTINCT FROM c.method;

ALTER TABLE business_payments ENABLE TRIGGER immutable_collection;

CREATE FUNCTION revoke_business_preset() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 UPDATE business_access SET preset='none',revision=revision+1 WHERE member=OLD.id AND store_id=OLD.store_id;
 DELETE FROM business_drafts WHERE actor=OLD.user_id AND store_id=OLD.store_id;
 RETURN NEW;
END $$;
CREATE TRIGGER business_membership_changed AFTER UPDATE ON store_memberships FOR EACH ROW
WHEN (OLD.status IS DISTINCT FROM NEW.status OR OLD.role IS DISTINCT FROM NEW.role)
EXECUTE FUNCTION revoke_business_preset();
