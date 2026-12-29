CREATE TABLE shop_media(
 id uuid PRIMARY KEY, store_id uuid NOT NULL REFERENCES stores, actor uuid NOT NULL REFERENCES users,
 video boolean NOT NULL, created timestamptz NOT NULL DEFAULT now(), UNIQUE(store_id,id)
);
CREATE INDEX shop_media_age ON shop_media(created);
CREATE TABLE shop_collections(
 id uuid PRIMARY KEY,store_id uuid NOT NULL REFERENCES stores,name text NOT NULL,
 description text NOT NULL DEFAULT '',cover uuid,position integer NOT NULL,visible boolean NOT NULL,
 revision integer NOT NULL DEFAULT 1, UNIQUE(store_id,id),
 FOREIGN KEY(store_id,cover) REFERENCES shop_media(store_id,id)
);
CREATE TABLE shop_products(
 id uuid PRIMARY KEY,store_id uuid NOT NULL REFERENCES stores,slug text NOT NULL,
 status text NOT NULL CHECK(status IN ('draft','published','unpublished','archived')),
 approved boolean NOT NULL DEFAULT true,category text REFERENCES categories,
 data jsonb NOT NULL, media uuid[] NOT NULL,collections uuid[] NOT NULL,
 revision integer NOT NULL DEFAULT 1, actor uuid NOT NULL REFERENCES users,
 created timestamptz NOT NULL DEFAULT now(), updated timestamptz NOT NULL DEFAULT now(),published timestamptz,
 UNIQUE(store_id,id), UNIQUE(store_id,slug),
 CHECK(status<>'published' OR cardinality(media)>0 AND length(trim(data->>'name'))>0 AND (data->>'price')::bigint>0)
);
CREATE INDEX shop_recent ON shop_products(store_id,updated DESC,id);
CREATE INDEX shop_public ON shop_products(store_id,status,published DESC,id);
CREATE INDEX shop_search ON shop_products USING gin (lower(data->>'name') gin_trgm_ops);
CREATE INDEX shop_media_ref ON shop_products USING gin(media);
CREATE INDEX shop_groups ON shop_products USING gin(collections);
CREATE TABLE shop_variants(
 id uuid PRIMARY KEY, store_id uuid NOT NULL, product uuid NOT NULL, data jsonb NOT NULL,
 position integer NOT NULL, active boolean NOT NULL DEFAULT true,
 stock integer NOT NULL DEFAULT 0 CHECK(stock>=0),
 FOREIGN KEY(store_id,product) REFERENCES shop_products(store_id,id), UNIQUE(store_id,id)
);
CREATE INDEX shop_options ON shop_variants(product,position) WHERE active;
CREATE TABLE shop_movements(
 id uuid PRIMARY KEY, store_id uuid NOT NULL,variant uuid NOT NULL,actor uuid NOT NULL REFERENCES users,
 kind text NOT NULL,quantity integer NOT NULL,reason text NOT NULL,balance integer NOT NULL CHECK(balance>=0),
 created timestamptz NOT NULL DEFAULT now(),expires timestamptz,
 reservation uuid UNIQUE REFERENCES shop_movements,
 FOREIGN KEY(store_id,variant) REFERENCES shop_variants(store_id,id),
 CHECK((kind='reserve')=(expires IS NOT NULL))
);
CREATE INDEX shop_history ON shop_movements(variant,created DESC);
CREATE INDEX shop_holds ON shop_movements(variant,expires) WHERE expires IS NOT NULL;
CREATE TABLE shop_commands(store_id uuid REFERENCES stores,actor uuid REFERENCES users,key uuid,
 digest text NOT NULL,result jsonb NOT NULL,created timestamptz DEFAULT now(),PRIMARY KEY(store_id,actor,key));
CREATE TABLE shop_events(id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,store_id uuid REFERENCES stores,
 actor uuid REFERENCES users,action text NOT NULL,snapshot jsonb NOT NULL,created timestamptz DEFAULT now());
CREATE INDEX shop_events_store ON shop_events(store_id,id);
CREATE VIEW shop_balance AS SELECT v.*,v.stock-held.n available,held.n reserved FROM shop_variants v
 CROSS JOIN LATERAL (SELECT coalesce(sum(m.quantity),0)::integer n FROM shop_movements m
 WHERE m.variant=v.id AND m.expires>statement_timestamp() AND NOT EXISTS
 (SELECT 1 FROM shop_movements x WHERE x.reservation=m.id)) held;
