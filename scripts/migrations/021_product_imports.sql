CREATE TABLE import_config(singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton), settings jsonb NOT NULL DEFAULT '{}', secrets jsonb NOT NULL DEFAULT '{}', updated timestamptz DEFAULT now(), heartbeat timestamptz);
INSERT INTO import_config DEFAULT VALUES;
CREATE TABLE import_assets(store_id uuid REFERENCES stores, actor uuid REFERENCES users, media uuid PRIMARY KEY, digest text NOT NULL, FOREIGN KEY(store_id,media) REFERENCES shop_media(store_id,id) ON DELETE CASCADE);
CREATE INDEX import_digest ON import_assets(store_id,actor,digest);
CREATE TABLE product_imports(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),store_id uuid NOT NULL REFERENCES stores, actor uuid NOT NULL REFERENCES users, hostname text NOT NULL,
 source text NOT NULL, fingerprint text NOT NULL, caption text NOT NULL, reference text NOT NULL, media uuid[] NOT NULL,
 state text NOT NULL DEFAULT 'queued', attempts int NOT NULL DEFAULT 0, due timestamptz NOT NULL DEFAULT now(), lease uuid,
 version int DEFAULT 1, suggestions jsonb, corrections jsonb DEFAULT '{}', warning text, match_id uuid,
 created timestamptz DEFAULT now(), expires timestamptz DEFAULT now()+interval '30 days', UNIQUE(store_id,actor,fingerprint));
CREATE INDEX import_queue ON product_imports(state,due);
CREATE INDEX import_history ON product_imports(store_id,actor,created DESC);
CREATE TABLE import_drafts(job uuid REFERENCES product_imports ON DELETE CASCADE, slot int, command uuid UNIQUE DEFAULT gen_random_uuid(), product uuid REFERENCES shop_products, PRIMARY KEY(job,slot));
CREATE TABLE import_usage(id bigserial PRIMARY KEY, job uuid, store_id uuid, actor uuid REFERENCES users, provider text, model text, quote text, units jsonb DEFAULT '{}', estimated bigint NOT NULL, status text, created timestamptz DEFAULT now());
CREATE INDEX import_cost ON import_usage(created,actor);
CREATE TABLE telegram_links(store_id uuid REFERENCES stores,actor uuid REFERENCES users, token text UNIQUE, expires timestamptz, pending bigint, chat bigint, active boolean DEFAULT false, consent boolean DEFAULT false, PRIMARY KEY(store_id,actor), UNIQUE(chat,store_id));
CREATE UNIQUE INDEX telegram_one_active ON telegram_links(chat) WHERE active;
CREATE TABLE telegram_events(update_id bigint PRIMARY KEY,chat bigint, store_id uuid, actor uuid, payload jsonb, album text, due timestamptz, state text, created timestamptz DEFAULT now());
CREATE INDEX telegram_queue ON telegram_events(state,due);
CREATE TABLE telegram_replies(chat bigint,message bigint,job uuid REFERENCES product_imports ON DELETE CASCADE, PRIMARY KEY(chat,message));
