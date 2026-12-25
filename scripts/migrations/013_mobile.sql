CREATE TABLE mobile_applications (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 store_id uuid REFERENCES stores,
 audience text NOT NULL CHECK(audience IN ('CUSTOMER','MERCHANT')),
 CHECK ((audience='CUSTOMER')=(store_id IS NOT NULL)),
 platform text NOT NULL CHECK(platform IN ('ANDROID','IOS')),
 channel text NOT NULL CHECK(channel IN ('PRODUCTION','PREVIEW')),
 identifier text NOT NULL CHECK(length(identifier)<=180 AND identifier ~ '^[a-z][a-z0-9_-]*(\.[a-z][a-z0-9_-]*)+$'
  AND (platform='IOS' OR identifier NOT LIKE '%-%') AND (platform='ANDROID' OR position('_' in identifier)=0)),
 UNIQUE(platform,identifier),
 display_name text NOT NULL CHECK(length(trim(display_name)) BETWEEN 1 AND 48),
 status text NOT NULL DEFAULT 'DRAFT' CHECK(status IN ('DRAFT','ACTIVE','SUSPENDED','RETIRED')),
 minimum_build integer NOT NULL DEFAULT 1 CHECK(minimum_build>=1),
 latest_build integer NOT NULL DEFAULT 1 CHECK(latest_build BETWEEN minimum_build AND 2100000000),
 maintenance boolean NOT NULL DEFAULT false,
 created_by uuid NOT NULL REFERENCES users,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX mobile_store_apps ON mobile_applications(store_id);
-- Store and audience are inherited through the permanent parent. There is no
-- independently writable store_id on a revision or a session.
CREATE TABLE mobile_configuration_revisions (
 application_id uuid NOT NULL REFERENCES mobile_applications,
 revision integer NOT NULL CHECK(revision>0),
 based_on integer NOT NULL CHECK(based_on>=0 AND based_on<revision),
 schema_version integer NOT NULL CHECK(schema_version>0),
 layout jsonb NOT NULL CHECK(jsonb_typeof(layout)='object'),
 branding_revision integer,
 status text NOT NULL DEFAULT 'DRAFT' CHECK(status IN ('DRAFT','PUBLISHED','SUPERSEDED')),
 created_by uuid NOT NULL REFERENCES users,
 created_at timestamptz NOT NULL DEFAULT now(),
 published_at timestamptz,
 superseded_at timestamptz,
 CHECK((published_at IS NULL)=(status='DRAFT')),
 CHECK((superseded_at IS NOT NULL)=(status='SUPERSEDED')),
 PRIMARY KEY(application_id,revision)
);
CREATE UNIQUE INDEX mobile_one_published ON mobile_configuration_revisions(application_id) WHERE status='PUBLISHED';
CREATE INDEX mobile_compatibility ON mobile_configuration_revisions(application_id,schema_version,(layout->>'templateId'),revision DESC) WHERE status='SUPERSEDED';
CREATE FUNCTION protect_mobile_revision() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='DELETE' OR
 (to_jsonb(OLD)-'status'-'published_at'-'superseded_at') IS DISTINCT FROM
 (to_jsonb(NEW)-'status'-'published_at'-'superseded_at') OR
 NOT ((OLD.status='DRAFT' AND NEW.status='PUBLISHED') OR
 (OLD.status='PUBLISHED' AND NEW.status='SUPERSEDED' AND OLD.published_at=NEW.published_at))
 THEN RAISE EXCEPTION 'Immutable configuration'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER mobile_revision_guard BEFORE UPDATE OR DELETE ON mobile_configuration_revisions FOR EACH ROW EXECUTE FUNCTION protect_mobile_revision();
CREATE TABLE mobile_sessions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
 application_id uuid NOT NULL REFERENCES mobile_applications,
 access_digest text NOT NULL UNIQUE,
 refresh_digest text NOT NULL UNIQUE,
 issued_at timestamptz NOT NULL DEFAULT now(),
 rotated_at timestamptz NOT NULL DEFAULT now(),
 access_until timestamptz NOT NULL DEFAULT now()+interval '10 minutes',
 expires_at timestamptz NOT NULL DEFAULT now()+interval '30 days',
 revoked_at timestamptz, reason text,
 CHECK(access_until<=expires_at)
);
CREATE INDEX mobile_user_sessions ON mobile_sessions(user_id,application_id) WHERE revoked_at IS NULL;
CREATE INDEX mobile_application_sessions ON mobile_sessions(application_id) WHERE revoked_at IS NULL;
CREATE INDEX mobile_expiry ON mobile_sessions(expires_at);
CREATE TABLE mobile_spent_refresh (
 digest text PRIMARY KEY,
 session_id uuid NOT NULL REFERENCES mobile_sessions ON DELETE CASCADE
);
CREATE INDEX mobile_spent_session ON mobile_spent_refresh(session_id);
CREATE FUNCTION guard_mobile_application() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='DELETE' OR (OLD.id,OLD.store_id,OLD.audience,OLD.platform,OLD.channel,OLD.identifier)
 IS DISTINCT FROM (NEW.id,NEW.store_id,NEW.audience,NEW.platform,NEW.channel,NEW.identifier)
 OR OLD.status='RETIRED' THEN RAISE EXCEPTION 'Immutable application identity'; END IF;
 IF OLD.status<>NEW.status THEN
  IF NOT (NEW.status='RETIRED' OR (OLD.status IN ('DRAFT','SUSPENDED') AND NEW.status='ACTIVE') OR (OLD.status='ACTIVE' AND NEW.status='SUSPENDED'))
  THEN RAISE EXCEPTION 'Invalid application transition'; END IF;
  IF NEW.status<>'ACTIVE' THEN
   UPDATE mobile_sessions SET revoked_at=now(),reason='application' WHERE application_id=OLD.id AND revoked_at IS NULL;
  END IF;
 END IF;
 NEW.updated_at=now();
 RETURN NEW;
END $$;
CREATE TRIGGER mobile_identity_guard BEFORE UPDATE OR DELETE ON mobile_applications FOR EACH ROW EXECUTE FUNCTION guard_mobile_application();
CREATE FUNCTION revoke_mobile_account() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 UPDATE mobile_sessions SET revoked_at=now(),reason='account' WHERE user_id=NEW.id AND revoked_at IS NULL;
 RETURN NEW;
END $$;
CREATE TRIGGER mobile_account_security AFTER UPDATE OF password_hash,suspended,deleted_at ON users
 FOR EACH ROW WHEN (NEW.suspended OR NEW.deleted_at IS NOT NULL OR OLD.password_hash IS DISTINCT FROM NEW.password_hash)
 EXECUTE FUNCTION revoke_mobile_account();
CREATE FUNCTION revoke_mobile_store() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 UPDATE mobile_sessions SET revoked_at=now(),reason='store' WHERE revoked_at IS NULL AND application_id IN
 (SELECT id FROM mobile_applications WHERE store_id=NEW.id);
 RETURN NEW;
END $$;
CREATE TRIGGER mobile_store_security AFTER UPDATE OF status ON stores FOR EACH ROW
 WHEN (OLD.status='ACTIVE' AND NEW.status<>'ACTIVE') EXECUTE FUNCTION revoke_mobile_store();
