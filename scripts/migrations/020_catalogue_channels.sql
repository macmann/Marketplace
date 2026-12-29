ALTER TABLE stores
 ADD COLUMN catalogue_web boolean NOT NULL DEFAULT true,
 ADD COLUMN catalogue_app boolean NOT NULL DEFAULT true,
 ADD COLUMN catalogue_opt_in timestamptz,
 ADD COLUMN catalogue_revision integer NOT NULL DEFAULT 1;
-- Never infer marketplace consent from a product toggle or an existing listing.
CREATE INDEX shop_owner_media ON shop_media(store_id,created DESC);
