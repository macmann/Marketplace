CREATE TABLE operations_policy(
 revision bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 actor uuid NOT NULL REFERENCES users, changed timestamptz NOT NULL DEFAULT now(),
 pause_builds boolean NOT NULL, backlog_limit int NOT NULL CHECK(backlog_limit BETWEEN 1 AND 500)
);
