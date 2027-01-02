// Preloaded only by the disposable production HTTP test process.
const original = global.fetch;
global.fetch = async (input, init) => {
  if (
    String(input.url ?? input) ===
    "https://token.actions.githubusercontent.com/.well-known/jwks"
  )
    return Response.json({ keys: [JSON.parse(process.env.FIXTURE_JWK)] });
  return original(input, init);
};
