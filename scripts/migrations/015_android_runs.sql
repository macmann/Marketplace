CREATE TABLE android_runs(
 build uuid PRIMARY KEY REFERENCES android_builds,
 run_id bigint UNIQUE NOT NULL,
 created timestamptz NOT NULL DEFAULT now());
