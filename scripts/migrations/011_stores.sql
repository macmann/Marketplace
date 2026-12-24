CREATE TABLE stores (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 slug text UNIQUE NOT NULL CHECK(slug ~ '^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$'),
 display_name text NOT NULL CHECK(length(trim(display_name)) BETWEEN 1 AND 100),
 description text NOT NULL DEFAULT '' CHECK(length(description)<=500),
 status text NOT NULL DEFAULT 'DRAFT' CHECK(status IN ('DRAFT','ACTIVE','SUSPENDED','ARCHIVED')),
 locale text NOT NULL DEFAULT 'en' CHECK(locale IN ('en','my')),
 currency text NOT NULL DEFAULT 'MMK' CHECK(currency='MMK'),
 timezone text NOT NULL DEFAULT 'Asia/Yangon' CHECK(timezone='Asia/Yangon'),
 accent text NOT NULL DEFAULT '#136652' CHECK(accent ~ '^#[0-9a-f]{6}$'),
 marketplace_visible boolean NOT NULL DEFAULT false,
 created_by uuid NOT NULL REFERENCES users,
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 activated_at timestamptz, suspended_at timestamptz, archived_at timestamptz
);
CREATE FUNCTION guard_store_transition() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='INSERT' THEN
   IF NEW.status <> 'DRAFT' THEN RAISE EXCEPTION 'Start in draft'; END IF;
 ELSIF NEW.status<>OLD.status AND NOT (
   (OLD.status IN ('DRAFT','SUSPENDED') AND NEW.status IN ('ACTIVE','ARCHIVED'))
   OR (OLD.status='ACTIVE' AND NEW.status='SUSPENDED')
 ) THEN RAISE EXCEPTION 'Invalid store transition';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER store_transition BEFORE INSERT OR UPDATE ON stores
 FOR EACH ROW EXECUTE FUNCTION guard_store_transition();

CREATE TABLE store_domains (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 store_id uuid NOT NULL REFERENCES stores,
 hostname text UNIQUE NOT NULL CHECK(length(hostname)<=253 AND hostname ~ '^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?(\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)+$'
 AND split_part(hostname,'.',1) NOT IN ('www','admin','api','app','auth','accounts','manage','merchant','merchants','dashboard','static','assets','cdn','media','images','uploads','mail','smtp','support','help','status','dev','test','staging','build','builder','internal','system','root','vpn','localhost')),
 domain_type text NOT NULL DEFAULT 'PLATFORM_SUBDOMAIN' CHECK(domain_type='PLATFORM_SUBDOMAIN'),
 active boolean NOT NULL DEFAULT false, is_primary boolean NOT NULL DEFAULT false,
 verified_at timestamptz, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX one_primary ON store_domains(store_id) WHERE active AND is_primary;
CREATE INDEX store_domains_store ON store_domains(store_id);
CREATE TABLE store_memberships (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 store_id uuid NOT NULL REFERENCES stores, user_id uuid NOT NULL REFERENCES users,
 role text NOT NULL CHECK(role IN ('OWNER','MANAGER','STAFF','FULFILMENT','VIEWER')),
 status text NOT NULL DEFAULT 'ACTIVE' CHECK(status IN ('ACTIVE','SUSPENDED','REVOKED')),
 created_by uuid NOT NULL REFERENCES users,
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 revoked_at timestamptz, UNIQUE(store_id,user_id), UNIQUE(store_id,id)
);
CREATE INDEX memberships_user ON store_memberships(user_id,store_id);
CREATE TABLE store_events (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), store_id uuid REFERENCES stores,
 actor_id uuid NOT NULL REFERENCES users, action text NOT NULL, target text NOT NULL,
 details jsonb NOT NULL, correlation uuid NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX events_store ON store_events(store_id,created_at DESC);
