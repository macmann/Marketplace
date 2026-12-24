ALTER TABLE stores ADD COLUMN public_info jsonb NOT NULL DEFAULT '{}' CHECK(jsonb_typeof(public_info)='object'),
 ADD COLUMN logo bytea, ADD COLUMN brand_revision integer NOT NULL DEFAULT 1;
CREATE TABLE merchant_applications(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 method text NOT NULL CHECK(method IN ('SELF','ASSISTED')),
 creator uuid NOT NULL REFERENCES users, applicant uuid REFERENCES users,
 owner_email text, store_id uuid UNIQUE REFERENCES stores,
 status text NOT NULL DEFAULT 'DRAFT' CHECK(status IN ('DRAFT','SUBMITTED','UNDER_REVIEW','CHANGES_REQUESTED','APPROVED','REJECTED','WITHDRAWN')),
 profile jsonb NOT NULL DEFAULT '{}' CHECK(jsonb_typeof(profile)='object'), logo bytea,
 hostname text, reserved_until timestamptz, revision integer NOT NULL DEFAULT 1,
 step integer NOT NULL DEFAULT 1 CHECK(step BETWEEN 1 AND 4),
 submitted_at timestamptz, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 CHECK(store_id IS NULL OR (applicant IS NOT NULL AND status='APPROVED'))
);
CREATE UNIQUE INDEX one_self_draft ON merchant_applications(applicant) WHERE method='SELF' AND status IN ('DRAFT','SUBMITTED','UNDER_REVIEW','CHANGES_REQUESTED');
CREATE INDEX merchant_queue ON merchant_applications(status,updated_at DESC);
CREATE INDEX merchant_address ON merchant_applications(hostname);
CREATE INDEX merchant_applicant ON merchant_applications(applicant);
CREATE TABLE merchant_reviews(
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 application uuid NOT NULL REFERENCES merchant_applications,
 reviewer uuid NOT NULL REFERENCES users, revision integer NOT NULL,
 previous text NOT NULL, decision text NOT NULL, feedback text NOT NULL, internal_note text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(application,revision)
);
CREATE TABLE merchant_invites(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 kind text NOT NULL CHECK(kind IN ('CLAIM','STAFF','TRANSFER')),
 application uuid REFERENCES merchant_applications, store_id uuid REFERENCES stores,
 recipient text NOT NULL, role text NOT NULL CHECK(role IN ('OWNER','MANAGER','STAFF','FULFILMENT','VIEWER')),
 CHECK((kind='CLAIM')=(application IS NOT NULL) AND (application IS NULL)<>(store_id IS NULL)),
 CHECK((kind='STAFF')=(role<>'OWNER')),
 status text NOT NULL DEFAULT 'PENDING' CHECK(status IN ('PENDING','ACCEPTED','REVOKED','EXPIRED')),
 digest text NOT NULL UNIQUE, expires_at timestamptz NOT NULL,
 issuer uuid NOT NULL REFERENCES users, authority_version timestamptz,
 accepted_by uuid REFERENCES users, accepted_at timestamptz, revoked_at timestamptz,
 delivery text NOT NULL DEFAULT 'PENDING' CHECK(delivery IN ('PENDING','SENT','FAILED')),
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX open_claim ON merchant_invites(application) WHERE status='PENDING';
CREATE UNIQUE INDEX open_team ON merchant_invites(store_id,recipient) WHERE status='PENDING';
CREATE UNIQUE INDEX open_transfer ON merchant_invites(store_id,issuer) WHERE kind='TRANSFER' AND status='PENDING';
CREATE INDEX invite_store ON merchant_invites(store_id,created_at DESC);
CREATE INDEX invite_app ON merchant_invites(application);
CREATE TABLE store_brand_history(
 store_id uuid NOT NULL REFERENCES stores, revision integer NOT NULL,
 profile jsonb NOT NULL, logo bytea, created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(store_id,revision)
);
-- Same transaction lock for legacy CLI assignments and pending reservations.
CREATE FUNCTION check_merchant_address() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.hostname IS NULL THEN RETURN NEW; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(NEW.hostname,375));
 IF TG_TABLE_NAME='store_domains' THEN
   IF EXISTS(SELECT FROM merchant_applications WHERE hostname=NEW.hostname AND reserved_until>clock_timestamp()) THEN RAISE EXCEPTION 'Address reserved'; END IF;
 ELSIF NEW.reserved_until IS NOT NULL AND (
   EXISTS(SELECT FROM store_domains WHERE hostname=NEW.hostname) OR
   EXISTS(SELECT FROM merchant_applications WHERE hostname=NEW.hostname AND id<>NEW.id AND reserved_until>clock_timestamp())
 ) THEN RAISE EXCEPTION 'Address reserved';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER reserve_address BEFORE INSERT OR UPDATE OF hostname,reserved_until ON merchant_applications FOR EACH ROW EXECUTE FUNCTION check_merchant_address();
CREATE TRIGGER protect_reservation BEFORE INSERT OR UPDATE OF hostname ON store_domains FOR EACH ROW EXECUTE FUNCTION check_merchant_address();
