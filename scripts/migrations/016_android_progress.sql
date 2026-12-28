ALTER TABLE android_runs ADD COLUMN progress smallint NOT NULL DEFAULT 0 CHECK(progress BETWEEN 0 AND 3);
ALTER TABLE android_artifacts ADD COLUMN cleanup_attempts integer NOT NULL DEFAULT 0,
 ADD COLUMN cleanup_after timestamptz;
CREATE INDEX android_pending_cleanup ON android_artifacts(cleanup_after,expires) WHERE deleted IS NULL;
