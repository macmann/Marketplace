-- Originals never pass through an image delivery endpoint.
ALTER TABLE studio_assets ADD CONSTRAINT studio_scope UNIQUE(project,id);
CREATE TABLE studio_originals(
 project uuid NOT NULL, source uuid NOT NULL, digest text NOT NULL,
 original bytea NOT NULL CHECK(octet_length(original) BETWEEN 1 AND 5242880),
 created timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(project,digest),
 FOREIGN KEY(project,source) REFERENCES studio_assets(project,id) ON DELETE CASCADE
);
CREATE INDEX studio_original_sources ON studio_originals(project,source);
CREATE TABLE studio_renditions(
 project uuid NOT NULL, source uuid NOT NULL, asset uuid NOT NULL,
 purpose text NOT NULL CHECK(purpose IN ('logo','header','launcher','splash','favicon')),
 transform jsonb NOT NULL,
 PRIMARY KEY(project,source,purpose,transform),
 FOREIGN KEY(project,source) REFERENCES studio_assets(project,id) ON DELETE CASCADE,
 FOREIGN KEY(project,asset) REFERENCES studio_assets(project,id) ON DELETE CASCADE
);
CREATE INDEX studio_rendition_assets ON studio_renditions(project,asset);
