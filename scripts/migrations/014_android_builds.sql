CREATE TABLE android_builds(
 id uuid PRIMARY KEY, app uuid NOT NULL REFERENCES mobile_applications,
 actor uuid NOT NULL REFERENCES users, request_key uuid NOT NULL, version integer NOT NULL CHECK(version BETWEEN 1 AND 2100000000),
 manifest jsonb NOT NULL, digest text NOT NULL, fingerprint text NOT NULL, asset bytea NOT NULL,
 status text NOT NULL DEFAULT 'QUEUED', failure text,
 created timestamptz NOT NULL DEFAULT now(), updated timestamptz NOT NULL DEFAULT now(),
 UNIQUE(app,version), UNIQUE(actor,request_key));
CREATE UNIQUE INDEX android_active ON android_builds(app) WHERE status IN ('QUEUED','RUNNING','VERIFYING','UPLOADING','CANCEL_REQUESTED');
CREATE INDEX android_queue ON android_builds(status,created);
CREATE TABLE android_events(seq bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 build uuid NOT NULL REFERENCES android_builds, status text NOT NULL, occurred timestamptz NOT NULL DEFAULT clock_timestamp());
CREATE INDEX android_history ON android_events(build,seq);
CREATE TABLE android_artifacts(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),build uuid NOT NULL REFERENCES android_builds,
 kind text NOT NULL CHECK(kind IN ('APK','AAB')), filename text NOT NULL, backend text NOT NULL CHECK(backend IN ('local','s3')),
 object_key text UNIQUE NOT NULL, bytes integer NOT NULL CHECK(bytes>0), digest text NOT NULL, certificate text NOT NULL,
 expires timestamptz NOT NULL DEFAULT now()+interval '7 days', deleted timestamptz, UNIQUE(build,kind));
CREATE INDEX android_retention ON android_artifacts(expires) WHERE deleted IS NULL;
CREATE FUNCTION android_transition() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='INSERT' THEN
   IF NEW.status<>'QUEUED' THEN RAISE EXCEPTION 'Invalid initial status'; END IF;
 ELSE
   IF (to_jsonb(NEW)-ARRAY['status','updated','failure']) IS DISTINCT FROM (to_jsonb(OLD)-ARRAY['status','updated','failure'])
   OR NOT (CASE OLD.status
    WHEN 'QUEUED' THEN NEW.status IN ('RUNNING','CANCELLED')
    WHEN 'RUNNING' THEN NEW.status IN ('VERIFYING','FAILED','CANCEL_REQUESTED')
    WHEN 'CANCEL_REQUESTED' THEN NEW.status='CANCELLED'
    WHEN 'VERIFYING' THEN NEW.status IN ('UPLOADING','FAILED')
    WHEN 'UPLOADING' THEN NEW.status IN ('SUCCEEDED','FAILED')
    ELSE false END) THEN RAISE EXCEPTION 'Invalid build transition'; END IF;
   IF NEW.status='SUCCEEDED' AND EXISTS(SELECT FROM jsonb_array_elements_text(NEW.manifest->'outputs') o(kind)
     WHERE NOT EXISTS(SELECT FROM android_artifacts a WHERE a.build=NEW.id AND a.kind=o.kind AND a.deleted IS NULL AND a.expires>now()))
   THEN RAISE EXCEPTION 'Incomplete artifacts'; END IF;
 END IF;
 NEW.updated=clock_timestamp();
 RETURN NEW;
END $$;
CREATE TRIGGER android_guard BEFORE INSERT OR UPDATE ON android_builds FOR EACH ROW EXECUTE FUNCTION android_transition();
CREATE FUNCTION android_event() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 INSERT INTO android_events(build,status) VALUES(NEW.id,NEW.status);
 RETURN NEW;
END $$;
CREATE TRIGGER android_progress AFTER INSERT OR UPDATE ON android_builds FOR EACH ROW EXECUTE FUNCTION android_event();
