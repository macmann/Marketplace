CREATE TABLE revoked_baskets(store_id uuid REFERENCES stores, principal text, PRIMARY KEY(store_id,principal));
