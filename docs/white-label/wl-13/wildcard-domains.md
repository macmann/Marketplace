# Wildcard routing

Use one apex and one wildcard DNS record, plus explicit exceptions. A wildcard DNS entry is not a wildcard certificate or a Traefik router. The apex needs separate coverage. Point the wildcard and apex routers at one web service. Constrain the router to one tenant label, preserve the original Host and reject unknown authorities. Do not select tenants from X-Forwarded-Host. Remove client-supplied forwarding headers at the trusted edge.

On the service, active and verified primary domains, active store and eligible owner are required. Reserved labels include admin, api and www. The portal reserves drafts, validates submissions and rechecks publication. Suspension stops tenant resolution. No per-merchant DNS calls are made. The Operations sample checks application resolution only.

After authorization use dig for the apex, a fresh label and explicit overrides. Test HTTPS for an active, paused, reserved and absent store. Check renewal logs with the DNS challenge and monitor SAN expiry. A 404 for an absent store is expected. Wrong certificates require fixing ACME and router settings before activation.

Official references reviewed for this phase include [Coolify domains](https://coolify.io/docs/knowledge-base/domains), [Traefik ACME](https://doc.traefik.io/traefik/https/acme/) and [Cloudflare wildcard DNS](https://developers.cloudflare.com/dns/manage-dns-records/reference/wildcard-dns-records/). Verify the actual installed versions before changing proxy configuration.
