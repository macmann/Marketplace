# Validation and failure matrix

|Scope|Result|Evidence|
|---|---|---|
|Node, format, TypeScript, mobile contracts|PASSED|60 unit tests, Prettier, noEmit and 23 OpenAPI operations.|
|Migrations, app registration, Studio|PASSED|034 replay, deliberate transactional failure, access, binding, revision, share revocation and restore checks.|
|Browser|PASSED|Two separate owner mailboxes, real invitation and acceptance, publication, branding, preview, Studio queue requests. Dashboard storage test, JSON report and 390px overflow assertion.|
|Storage|PASSED|S3-compatible disposable service. 36 media files copied, resumed and verified. Twelve retained APK/AAB records across seven successful jobs.|
|Signing|PASSED|Disposable signer 41dab66573d254032f0e0a00d708a1d5198a1dff62a421422a3fb2d28773ec17. Golden Rose codes 2→3 with changed artwork, Nova Tech 1→2→5. HTTPS preview compilation and verification used a disposable key.|
|Exchange|PASSED|Simulated GitHub and OIDC. Association retries then GET 200 and PUT 204. Real compilation, positive control and 15 negative checks.|
|Checkout and business|PASSED|Discovery and withdrawal, mixed order recovery, concurrency, receipt privacy, refund, stock race, reconciliation, isolation and store-specific revocation.|
|Imports and notifications|PASSED|Simulated timeout, malformed responses, budget admission, 40 sends on four consumers, revocation and interrupted delivery checks.|
|Recovery|PASSED|Encrypted dump, checksum and isolated restore. See [measurements](backup-and-restore.md).|
|Containers|PASSED|Built runner, tools and Android verifier images. Web and worker healthy, migration completed, endpoints 200 and ffprobe 7.1.1. A local proxy CA was supplied via temporary BuildKit secret during npm ci.|
|Hosted regression at 5cd8f7e|PASSED|[Validate](https://github.com/macmann/Marketplace/actions/runs/53002958757), [Android merchant](https://github.com/macmann/Marketplace/actions/runs/53002958793), [Android development builder](https://github.com/macmann/Marketplace/actions/runs/53002958668). Includes installed emulator tests on independent fixtures.|
|Hosted private HTTPS exchange, real DNS/TLS, Coolify and R2|DEFERRED TO PRODUCTION SETUP|Requires approved ingress and infrastructure. No external transfers performed.|
|Production signing or Play submission|BLOCKED|No release compiler enabled or keys provisioned.|
|Live merchant app, AI and Telegram|NOT RUN|No authorized real pilot, provider traffic or notifications.|
|Independent merchant acceptance|DEFERRED TO UAT|No product-owner test is required in this phase.|

## Failure and recovery scenarios

|ID|Outcome|Observed scope|
|---|---|---|
|A|PASSED|Existing goldenrose hostname unavailable.|
|B|PASSED|Reserved admin label rejected.|
|C|PASSED|Non-administrator Studio access denied.|
|D|PASSED|Other-store data and revoked authority rejected.|
|E|PASSED|Missing signing file fails verification.|
|F|PASSED|Wrong certificate rejected by keytool comparison. Retired and expired registrations rejected.|
|G|PASSED|Wrong expected package fails manifest validation.|
|H|PASSED|Localhost hosted origin and release channel denied. No release binary produced.|
|I|PASSED|Request replay stable and concurrent second key denied.|
|J|PASSED|Expired lease resumed existing run without dispatch. Simulated restart state. Stalled local compilation interrupted and retried.|
|K|PASSED|Successful simulated provider run lacking a result failed closed without artifacts.|
|L|PASSED|Nova Tech version 4 failed at UPLOAD, new request 5 succeeded after restoring access.|
|M|PASSED|Expired OIDC and stale exchange window denied.|
|N|PASSED|Missing/altered artwork and bad digest denied. Splash test toggles presence for optional artwork.|
|O|PASSED|Ordinary user denied all four UI-generated downloads. Admin read-back verified each digest.|
|P|PASSED|Unreachable S3 endpoint prevented publication.|
|Q|PASSED|Pre-existing conflicting table caused migration rollback. Only the original table remained.|
|R|PASSED|Redis pointed at a closed loopback port. Preflight reported unavailable and exited nonzero. No shared Redis stopped.|
|S|PASSED|Missing backup key failed. Restore to unlabeled database refused.|
|T|PASSED|Isolated PostgreSQL restore and inventory comparison.|
|U|PASSED|Simulated AI timeout, invalid result and budget denial.|
|V|PASSED|Simulated Telegram transport failure, interruption and recovery.|
|W|PASSED|Suspended tenant lookup and runner eligibility denied.|
|X|PASSED|New stores lacked automatic consent. Withdrawal and checkout revalidation passed.|
|Y|PASSED|Two browser-led launches with distinct owners, brand, slug, UUID and artifacts.|
|Z|PASSED|Local version and signature continuity plus hosted emulator upgrade on independent test builds. Exact local binaries were not installed on a physical device.|
