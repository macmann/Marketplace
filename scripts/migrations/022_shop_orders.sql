CREATE TABLE order_settings(store_id uuid PRIMARY KEY REFERENCES stores, revision integer NOT NULL, config jsonb NOT NULL);
CREATE TABLE shop_baskets(store_id uuid REFERENCES stores, principal text, items jsonb NOT NULL DEFAULT '[]', address jsonb, updated timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(store_id,principal));
CREATE TABLE shop_orders(
 id uuid PRIMARY KEY, store_id uuid NOT NULL REFERENCES stores, ref text UNIQUE NOT NULL, principal text NOT NULL,
 source text NOT NULL, group_id uuid, snapshot jsonb NOT NULL, state text NOT NULL DEFAULT 'pending', payment text NOT NULL,
 fulfilment text NOT NULL DEFAULT 'unfulfilled', revision integer NOT NULL DEFAULT 1, deadline timestamptz,
 created timestamptz NOT NULL DEFAULT now(), UNIQUE(store_id,id));
CREATE INDEX shop_inbox ON shop_orders(store_id,created DESC);
CREATE INDEX shop_purchases ON shop_orders(store_id,principal,created DESC);
CREATE INDEX shop_deadlines ON shop_orders(deadline) WHERE deadline IS NOT NULL;
ALTER TABLE shop_movements ALTER COLUMN actor DROP NOT NULL, ADD COLUMN order_id uuid,
 ADD FOREIGN KEY(store_id,order_id) REFERENCES shop_orders(store_id,id), ADD CHECK(actor IS NOT NULL OR order_id IS NOT NULL);
CREATE UNIQUE INDEX order_movement_once ON shop_movements(order_id,variant,kind) WHERE order_id IS NOT NULL;
CREATE TABLE order_activity(order_id uuid REFERENCES shop_orders, revision integer, actor text NOT NULL, action text NOT NULL,
 before_state jsonb, after_state jsonb NOT NULL, note text, asset uuid, operation uuid NOT NULL, created timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(order_id,revision));
CREATE TABLE order_images(id uuid PRIMARY KEY, store_id uuid NOT NULL REFERENCES stores, order_id uuid, content bytea NOT NULL, created timestamptz DEFAULT now(),FOREIGN KEY(store_id,order_id) REFERENCES shop_orders(store_id,id));
CREATE TABLE order_receipts(store_id uuid REFERENCES stores,principal text, key uuid, digest text NOT NULL,result jsonb NOT NULL,created timestamptz DEFAULT now(),PRIMARY KEY(store_id,principal,key));
CREATE TABLE order_alerts(store_id uuid REFERENCES stores, actor uuid REFERENCES users, chat bigint NOT NULL, events text[] NOT NULL, lang text NOT NULL, PRIMARY KEY(store_id,actor));
CREATE TABLE order_outbox(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),store_id uuid NOT NULL REFERENCES stores, actor uuid REFERENCES users, chat bigint NOT NULL, event text NOT NULL, operation uuid NOT NULL, order_id uuid, status text DEFAULT 'queued', tries integer DEFAULT 0,due timestamptz DEFAULT now(), UNIQUE(store_id,actor,operation,event),FOREIGN KEY(store_id,order_id) REFERENCES shop_orders(store_id,id));
CREATE INDEX order_due ON order_outbox(status,due);
CREATE TABLE order_deliveries(job uuid REFERENCES order_outbox, attempt integer, outcome text DEFAULT 'uncertain',created timestamptz DEFAULT now(),PRIMARY KEY(job,attempt));
CREATE FUNCTION protect_order_history() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'immutable order history'; END $$;
CREATE TRIGGER immutable_history BEFORE UPDATE OR DELETE ON order_activity FOR EACH ROW EXECUTE FUNCTION protect_order_history();
CREATE TRIGGER immutable_purchase BEFORE UPDATE OF snapshot,store_id,id,source,principal,ref,created ON shop_orders FOR EACH ROW EXECUTE FUNCTION protect_order_history();
