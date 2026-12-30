-- Business records supplement immutable WL-09 orders. No second sales ledger.
CREATE TABLE business_access(store_id uuid REFERENCES stores, member uuid REFERENCES store_memberships,
 preset text NOT NULL CHECK(preset IN ('cashier','report','none')), revision int NOT NULL, PRIMARY KEY(store_id,member));
CREATE TABLE business_commands(store_id uuid REFERENCES stores, operation uuid, actor uuid REFERENCES users, digest text NOT NULL,
 result jsonb NOT NULL, created timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(store_id,operation));
CREATE TABLE business_contacts(store_id uuid REFERENCES stores, id uuid DEFAULT gen_random_uuid(), name text NOT NULL,
 phone text NOT NULL,address text NOT NULL,town text NOT NULL,notes text NOT NULL,archived boolean DEFAULT false,
 revision int DEFAULT 1, PRIMARY KEY(store_id,id));
CREATE INDEX contact_search ON business_contacts USING gin ((lower(name)||' '||phone) gin_trgm_ops);
CREATE TABLE business_costs(store_id uuid REFERENCES stores, target uuid, cost bigint CHECK(cost>=0), revision int NOT NULL,PRIMARY KEY(store_id,target));
CREATE TABLE business_sales(store_id uuid,order_id uuid PRIMARY KEY, actor uuid REFERENCES users,contact uuid, detail text, notes text,
 tender bigint, change_due bigint, exchange uuid, foreign key(store_id,order_id) references shop_orders(store_id,id),
 foreign key(store_id,contact) references business_contacts(store_id,id),foreign key(store_id,exchange) references shop_orders(store_id,id));
CREATE INDEX business_contact_orders ON business_sales(store_id,contact);
CREATE TABLE business_lines(store_id uuid,order_id uuid, line int, category text, cost bigint, private_note text,photo text,
 primary key(order_id,line), foreign key(store_id,order_id) references shop_orders(store_id,id));
CREATE FUNCTION capture_cost() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 INSERT INTO business_lines(store_id,order_id,line,category,cost)
 SELECT NEW.store_id,NEW.id,i.n-1,p.category,coalesce(v.cost,d.cost)
 FROM jsonb_array_elements(NEW.snapshot->'items') WITH ORDINALITY i(item,n)
 LEFT JOIN shop_products p ON p.store_id=NEW.store_id AND p.id=(i.item->>'product')::uuid
 LEFT JOIN business_costs v ON v.store_id=NEW.store_id AND v.target=(i.item->>'variant')::uuid
 LEFT JOIN business_costs d ON d.store_id=NEW.store_id AND d.target=p.id;
 RETURN NEW;
END $$;
CREATE TRIGGER capture_order_cost AFTER INSERT ON shop_orders FOR EACH ROW EXECUTE FUNCTION capture_cost();
CREATE TABLE business_payments(store_id uuid,order_id uuid, revision int, amount bigint NOT NULL, method text NOT NULL,
 actor text NOT NULL,created timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(order_id,revision),
 foreign key(store_id,order_id) references shop_orders(store_id,id));
CREATE INDEX business_pay_day ON business_payments(store_id,created);
CREATE VIEW business_collections AS
 SELECT o.store_id,o.id order_id,a.revision,(o.snapshot->>'total')::bigint * CASE WHEN a.after_state->>'payment'='refunded' THEN -1 ELSE 1 END amount,
 CASE WHEN o.snapshot#>>'{payment,type}' IN ('cash','cod','pickup') THEN 'cash' ELSE o.snapshot#>>'{payment,name}' END method,
 a.actor,a.created FROM shop_orders o JOIN order_activity a ON a.order_id=o.id
 WHERE a.after_state->>'payment' IN ('paid','refunded') AND a.before_state->>'payment' IS DISTINCT FROM a.after_state->>'payment'
 AND a.action<>'lineReturn';
INSERT INTO business_payments SELECT * FROM business_collections;
CREATE FUNCTION capture_collection() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.after_state->>'payment' IN ('paid','refunded') AND NEW.action<>'lineReturn' AND NEW.before_state->>'payment' IS DISTINCT FROM NEW.after_state->>'payment' THEN
 INSERT INTO business_payments SELECT * FROM business_collections WHERE order_id=NEW.order_id AND revision=NEW.revision;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER capture_payment AFTER INSERT ON order_activity FOR EACH ROW EXECUTE FUNCTION capture_collection();
CREATE TRIGGER immutable_collection BEFORE UPDATE OR DELETE ON business_payments FOR EACH ROW EXECUTE FUNCTION protect_order_history();
CREATE TABLE business_returns(store_id uuid,order_id uuid,operation uuid,line int, quantity int CHECK(quantity>=0),
 restock boolean,refund bigint CHECK(refund>=0),reason text,actor uuid REFERENCES users,created timestamptz DEFAULT now(),
 PRIMARY KEY(store_id,operation),foreign key(store_id,order_id) references shop_orders(store_id,id));
CREATE INDEX business_return_order ON business_returns(order_id,line);
CREATE TRIGGER immutable_return BEFORE UPDATE OR DELETE ON business_returns FOR EACH ROW EXECUTE FUNCTION protect_order_history();
ALTER TABLE shop_movements ADD COLUMN return_key uuid;
DROP INDEX order_movement_once;
CREATE UNIQUE INDEX order_movement_once ON shop_movements(order_id,variant,kind,return_key) NULLS NOT DISTINCT WHERE order_id IS NOT NULL;
ALTER TABLE shop_movements ADD FOREIGN KEY(store_id,return_key) REFERENCES business_returns(store_id,operation);
CREATE TABLE business_expenses(store_id uuid REFERENCES stores,id uuid DEFAULT gen_random_uuid(),day date NOT NULL,amount bigint NOT NULL CHECK(amount>0),
 category text,description text,method text,photo text,actor uuid REFERENCES users,void boolean DEFAULT false,revision int DEFAULT 1,PRIMARY KEY(store_id,id));
CREATE INDEX expense_day ON business_expenses(store_id,day);
CREATE TABLE business_history(store_id uuid REFERENCES stores,operation uuid,actor uuid REFERENCES users,kind text,target uuid,reason text,previous jsonb,current_value jsonb,created timestamptz DEFAULT now(), PRIMARY KEY(store_id,operation));
CREATE TRIGGER immutable_business_history BEFORE UPDATE OR DELETE ON business_history FOR EACH ROW EXECUTE FUNCTION protect_order_history();
CREATE TABLE business_cash(store_id uuid REFERENCES stores,id uuid DEFAULT gen_random_uuid(),day date,actor uuid REFERENCES users,amount bigint,reason text,created timestamptz DEFAULT now(),PRIMARY KEY(store_id,id));
CREATE TABLE business_close(store_id uuid REFERENCES stores,day date,revision int,actor uuid REFERENCES users,figures jsonb,notes text,created timestamptz DEFAULT now(),PRIMARY KEY(store_id,day,revision));
CREATE TRIGGER immutable_close BEFORE UPDATE OR DELETE ON business_close FOR EACH ROW EXECUTE FUNCTION protect_order_history();
CREATE TABLE business_drafts(store_id uuid REFERENCES stores,actor uuid REFERENCES users,mode text,body jsonb,updated timestamptz DEFAULT now(),PRIMARY KEY(store_id,actor,mode));
CREATE INDEX business_history_range ON shop_orders(store_id,created,source);
