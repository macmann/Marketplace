CREATE TABLE factory_jobs(
 id uuid PRIMARY KEY, actor uuid NOT NULL REFERENCES users, slug text UNIQUE NOT NULL,
 spec jsonb NOT NULL, logo bytea, splash bytea, owner_id uuid REFERENCES users,
 store uuid UNIQUE REFERENCES stores, app uuid UNIQUE REFERENCES mobile_applications,
 build uuid REFERENCES android_builds, request_key uuid NOT NULL DEFAULT gen_random_uuid(),
 state text NOT NULL DEFAULT 'INVITED', failure text, lease uuid, until_at timestamptz,
 created timestamptz NOT NULL DEFAULT now(), updated timestamptz NOT NULL DEFAULT now(), ready timestamptz
);
CREATE INDEX factory_queue ON factory_jobs(state,updated);
CREATE TABLE factory_signers(
 app uuid PRIMARY KEY REFERENCES mobile_applications, store uuid NOT NULL REFERENCES stores,
 package text UNIQUE NOT NULL, origin text NOT NULL, certificate text UNIQUE NOT NULL,
 expires timestamptz NOT NULL, sealed bytea NOT NULL, suspended boolean NOT NULL DEFAULT false,
 created timestamptz NOT NULL DEFAULT now(), rotated timestamptz
);
CREATE TABLE merchant_releases(
 id uuid PRIMARY KEY, app uuid NOT NULL REFERENCES mobile_applications, origin text NOT NULL,
 version int NOT NULL, minimum int NOT NULL CHECK(minimum>0 AND minimum<=version),
 certificate text NOT NULL, digest text NOT NULL, object_key text UNIQUE NOT NULL,
 status text NOT NULL CHECK(status IN ('CURRENT','PREVIOUS','RETIRED')),
 created timestamptz NOT NULL DEFAULT now(), UNIQUE(origin,version)
);
CREATE UNIQUE INDEX merchant_current ON merchant_releases(origin) WHERE status='CURRENT';
CREATE TABLE factory_grants(
 digest text PRIMARY KEY, job uuid NOT NULL REFERENCES factory_jobs,
 kind text NOT NULL CHECK(kind IN ('OWNER','CUSTOMER','MERCHANT')),
 artifact uuid REFERENCES android_artifacts, release uuid REFERENCES merchant_releases,
 expires timestamptz NOT NULL, revoked timestamptz, created timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX factory_active ON factory_grants(job,kind) WHERE revoked IS NULL;
CREATE TABLE factory_events(
 seq bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, job uuid REFERENCES factory_jobs,
 actor uuid REFERENCES users, action text NOT NULL, created timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX factory_history ON factory_events(job,seq);
CREATE FUNCTION factory_history_event() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='INSERT' OR OLD.state<>NEW.state THEN
 INSERT INTO factory_events(job,actor,action) VALUES(NEW.id,NEW.actor,NEW.state);
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER factory_progress AFTER INSERT OR UPDATE ON factory_jobs FOR EACH ROW EXECUTE FUNCTION factory_history_event();

-- A root rotation may replace ciphertext, never the public binding.
CREATE FUNCTION protect_factory_signer() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='DELETE' OR (NEW.app,NEW.store,NEW.package,NEW.origin,NEW.certificate,NEW.expires,NEW.created)
   IS DISTINCT FROM (OLD.app,OLD.store,OLD.package,OLD.origin,OLD.certificate,OLD.expires,OLD.created)
 THEN RAISE EXCEPTION 'Immutable preview signer'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER signer_binding BEFORE UPDATE OR DELETE ON factory_signers
 FOR EACH ROW EXECUTE FUNCTION protect_factory_signer();

-- A withdrawn store cannot silently reactivate previously distributed links.
CREATE FUNCTION withdraw_factory_access() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 UPDATE factory_grants SET revoked=now() WHERE revoked IS NULL AND job IN
  (SELECT id FROM factory_jobs WHERE store=NEW.id);
 RETURN NEW;
END $$;
CREATE TRIGGER factory_store_withdrawal AFTER UPDATE OF status ON stores
 FOR EACH ROW WHEN (OLD.status='ACTIVE' AND NEW.status<>'ACTIVE') EXECUTE FUNCTION withdraw_factory_access();
