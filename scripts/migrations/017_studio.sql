CREATE TABLE studio_projects(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), owner uuid NOT NULL REFERENCES users,
 store uuid UNIQUE REFERENCES stores, app uuid UNIQUE REFERENCES mobile_applications,
 design jsonb NOT NULL, revision integer NOT NULL DEFAULT 1,
 published jsonb, base integer NOT NULL DEFAULT 0, brand integer NOT NULL DEFAULT 0,
 step integer NOT NULL DEFAULT 1, created timestamptz NOT NULL DEFAULT now(), updated timestamptz NOT NULL DEFAULT now(),
 expires timestamptz, revoked timestamptz, onboarding uuid UNIQUE REFERENCES merchant_applications,
 CHECK ((store IS NULL)=(expires IS NOT NULL)), CHECK(store IS NOT NULL OR app IS NULL)
);
CREATE INDEX studio_owner ON studio_projects(owner,updated DESC);
CREATE TABLE studio_assets(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), project uuid NOT NULL REFERENCES studio_projects ON DELETE CASCADE,
 digest text NOT NULL, data bytea NOT NULL, created timestamptz NOT NULL DEFAULT now(), UNIQUE(project,digest)
);
CREATE TABLE studio_history(
 project uuid NOT NULL REFERENCES studio_projects ON DELETE CASCADE, revision integer NOT NULL, design jsonb NOT NULL,
 actor uuid NOT NULL REFERENCES users, created timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(project,revision)
);
CREATE TABLE studio_shares(
 project uuid PRIMARY KEY REFERENCES studio_projects ON DELETE CASCADE, token_hash text UNIQUE NOT NULL, design jsonb NOT NULL,
 expires timestamptz NOT NULL, created timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE android_builds ADD COLUMN splash bytea, ADD COLUMN provider text NOT NULL DEFAULT 'local'
 CHECK(provider IN ('github','local')), ADD COLUMN dispatch_mode text NOT NULL DEFAULT 'private'
 CHECK(dispatch_mode IN ('fixture','private'));
CREATE TABLE studio_leases(
 build uuid PRIMARY KEY REFERENCES android_builds, leased_until timestamptz NOT NULL,
 lease uuid NOT NULL, attempts integer NOT NULL DEFAULT 1
);
CREATE TABLE studio_runner_results(
 build uuid PRIMARY KEY REFERENCES android_builds, archive bytea NOT NULL, digest text NOT NULL,
 created timestamptz NOT NULL DEFAULT now()
);
