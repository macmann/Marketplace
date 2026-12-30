-- Only public product fields belong in marketplace retrieval.
CREATE FUNCTION market_text(data jsonb) RETURNS text LANGUAGE sql IMMUTABLE PARALLEL SAFE AS $$
 SELECT translate(lower(normalize(
 coalesce(data->>'name','') || ' ' || coalesce(data->>'translations','') || ' ' ||
 coalesce(data->>'attributes','') || ' ' || coalesce(data->>'tags','') || ' ' ||
 coalesce(data->>'label','') || ' ' || coalesce(data->>'options','')
 )), '၀၁၂၃၄၅၆၇၈၉','0123456789')
$$;
CREATE INDEX market_product_text ON shop_products USING gin(market_text(data) gin_trgm_ops)
 WHERE status='published' AND approved AND (data->'channels'->>'market')::boolean;
CREATE INDEX market_option_text ON shop_variants USING gin(market_text(data) gin_trgm_ops)
 WHERE active AND data->>'enabled'='true';
