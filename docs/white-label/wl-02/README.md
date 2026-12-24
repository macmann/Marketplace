# Merchant onboarding and management

[Validation and evidence](status.md) · [Platform setup and operator recovery](../README.md) · [Native architecture](../../native-store-builder.md)

## Operator guide

1. Confirm authorization from the business, its intended owner's email, public contact preferences and rights to the logo. Sign in as a platform ADMIN on the central domain. Open Administration → Merchants, or /admin/merchants. Use **Prepare a store**. Reopen saved applications in the queue.
2. Enter the private owner email separately from contact details for customers. Choose the business category, address and appearance. Check both preview widths. The preview is private to the authorized operator or applicant. Demonstrate on your screen. There is no shareable preview token.
3. Submit the application. Use **Invite owner**. Check invitation and mail status. SENT means the SMTP server accepted the message. FAILED means delivery was unavailable or unsuccessful. A pending invitation survives mail failure. Fix SMTP and resend to rotate the secret. Revoke a mistaken invitation. For an incorrect email before acceptance, begin review, request changes, correct the draft and submit again.
4. Use the queue to filter by method and status or search by name, address or application reference. Begin review. Inspect branding, address, owner acceptance and public details. Keep private notes separate from merchant feedback. Give a clear reason for changes or rejection. Refresh after another reviewer acts or the owner accepts.
5. Approve only after ownership is established. Select **Publish store** separately. Open the public domain and verify the merchant can sign in. The preparer receives no automatic membership. Use the store directory to check status, inspect events, suspend or reactivate. There is no deletion control.
6. For self-service applications start at review. The verified applicant is already the proposed owner. Avoid the privileged WL-01 creation CLI for routine onboarding. It remains a separate operator path for legacy stores and recovery.

## Merchant guide

- Use an existing ZaySine account or register on the central site. Verify email or phone before submitting. For merchant sign-in, ensure the account has an email and password. Invitations require a matching verified email.
- Open **Open a store** in the footer or /open-store when registration is enabled. Enter the store name and category. Leave any contact information you do not want customers to see empty. Your account email is separate.
- Pick a Latin website address. Burmese store names work independently. Choose **Check availability**, then save. A successful save reserves the address. An availability result alone does not reserve it.
- Add a logo or use the initial. Choose colours and a default language. Review the phone and desktop layouts. Marketplace interest is optional and does not distribute products. No native app is generated.
- Allow the saved indicator to appear before leaving. Return to /open-store to resume. After a network failure retry with **Save draft**. A stale revision requires reloading the latest draft. Copy any unsaved corrections first. No private draft is kept in browser storage.
- Submit for review. Check the same page for feedback. If changes are requested, edit the existing draft and submit again. Publication is performed by the platform after approval. Rejection or withdrawal allows a new application.
- For an assisted store or team invitation, sign in on the central site with the invited email, verify it, then reopen the complete email link. Check the store name and role before confirming. Request a new link if it has expired. Opening a link alone grants no access.
- Open **Manage store** on the store website. Sign in separately on each store host. Update public information in **My store**, branding in **Appearance**, and language and preferences in **Settings**. Save to apply changes to an active store. Copy the address or open the public storefront. Ask the platform for a published address change.
- Owners invite verified email accounts from **Team**. Select the least privileged role. Resend invalidates the previous link. A transfer requires separate confirmation and the recipient's acceptance. The initiating owner becomes a manager when acceptance succeeds. Other owners keep their roles.

## Rules and storage

| Actor | Granted operations |
| --- | --- |
| Platform ADMIN | Prepare assisted drafts, invite owners, review, publish, inspect and suspend or reactivate. No implicit store access |
| Applicant | Read own application and merchant feedback, edit eligible drafts, submit or withdraw |
| OWNER | Read, edit store, manage staff, invite, initiate transfer, read audit service |
| MANAGER | Edit profile, branding and preferences, read team |
| STAFF, VIEWER, FULFILMENT | Read store details and current identity only |
| Moderator, support, ordinary account | No platform merchant administration or automatic management |

**Application.** DRAFT → SUBMITTED → UNDER_REVIEW → APPROVED or REJECTED. CHANGES_REQUESTED returns the draft to its editor before resubmission. Withdrawal is allowed before a final decision. The operator edits unclaimed assisted drafts. After claim, the applicant handles corrections. Revisions protect every draft write and review. A unique open self application plus start keys make repeated clicks safe. Reviews retain the decision, revision, actor, time, internal notes and merchant feedback. Application history is a snapshot after conversion. Current stores and memberships are authoritative.

**Address.** Unsubmitted saves renew a 72-hour reservation. Changes requested give seven days before further saves. Submission and approval hold the address until a decision, withdrawal or publication. Review idle submissions operationally. Rejection and withdrawal release the hold. Expired draft records can be resumed if the address is still available. Database triggers take the same transaction advisory lock for the application hold and WL-01 registry assignment. Existing active and retired domain rows block reuse. Permanent addresses follow the controlled retire and assign procedure in the foundation guide.

**Invitations.** CLAIM, STAFF and TRANSFER have distinct server-side rules. PENDING can become ACCEPTED, REVOKED or EXPIRED. Expiry is enforced at 48 hours and displayed even before later cleanup. The email link puts the random secret in the fragment. Only a digest is persisted. An explicit same-origin POST verifies the secret, target, intended email, expiry and authority. Reissue revokes the old record. Issuance is capped at 30 per actor per hour, acceptance attempts at 30 per account per hour. Store locks serialize role changes. Acceptance rechecks the issuing owner's current membership version. The new owner is installed before the previous owner's demotion. The previous owner receives a best-effort SMTP notification. Delivery follows commit, so interruption can leave delivery PENDING. Check before resending. Protect mailboxes, links and SMTP logs.

**Publication.** An approved application, active verified owner, valid held platform address, name and category are required. The transaction creates a draft store, installs the owner, converts the reservation, activates the store and records events. No operational store exists before conversion. Unrelated WL-01 stores remain intact. Approved applications are frozen. Subsequent owner or manager changes to public profile and branding go live immediately with revision history. Domain changes remain platform-controlled. Ownership changes use invitations. Policy-sensitive changes can be handled by suspension and manual review.

**Brand v1.** Existing name, description, locale and accent columns remain canonical. Accent is the primary colour. Validated public_info holds version, secondary colour, category, geography, explicitly public contacts, optional address and the non-distributing marketplace preference. The renderer allowlists customer-facing fields. Logo bytes are scoped directly to the draft or store row. There are no assignable external asset IDs. Sharp validates the decoded format and rewrites single-frame JPEG, PNG or WebP to metadata-free WebP within 1024 × 1024. Limits are 5 MiB, 16 MP and 5,000 pixels per side. Draft replacement overwrites the prior bytes. Store updates retain snapshots by store and revision for operator recovery. History is retained until a retention policy is adopted. Backup size and inline HTML payloads should be monitored. Future launcher icons, splash artwork and template identity require separate assets and validation. Runtime colours do not identify a native app.

## Local development and validation

Use the [foundation setup](../README.md) with Node 24, a fresh disposable loopback wl_test, PostgreSQL 17, Redis 7 and Chromium. Run the following before starting the app. Use a private local mail catcher only. Test messages contain working short-lived credentials.

```bash
docker run --rm -d --name wlmail -p 127.0.0.1:1025:1025 -p 127.0.0.1:8025:8025 axllent/mailpit
export WHITE_LABEL_ENABLED=true MERCHANT_SELF_REGISTRATION_ENABLED=true
export PLATFORM_ROOT_DOMAIN=localhost APP_URL=http://localhost:3000 COOKIE_SECURE=false
export SMTP_HOST=127.0.0.1 SMTP_PORT=1025 EMAIL_FROM=operator@wl.invalid
npm run db:migrate && npm run db:seed
node --import tsx scripts/store-fixtures.ts
npm run build
npm run worker &
npm start &
```

Open http://localhost:8025 for mail. Use operator@wl.invalid at /admin/merchants, viewer@wl.invalid to accept an assisted application, or ordinary@wl.invalid for self-registration. Fixtures mark local email identities verified. Use FIXTURE_PASSWORD chosen in the foundation setup. Choose an unused label such as xyz-fashion instead of the existing xyz. Test at http://xyz-fashion.localhost:3000/manage.

```bash
node --import tsx --test tests/commerce/onboarding.test.ts
node --import tsx --test --test-concurrency=1 tests/commerce/{merchants,stores,browser}.test.ts
MERCHANT_SELF_REGISTRATION_ENABLED=false APP_URL=http://localhost:3021 npm start -- -p 3021 &
WHITE_LABEL_ENABLED=false APP_URL=http://localhost:3024 npm start -- -p 3024 &
# Once both servers are ready
node --import tsx --test tests/commerce/flags.test.ts
STORE_TEST_PORT=3021 node --import tsx --test tests/commerce/browser.test.ts
```

Use a clean fixture database for screenshots. Set CAPTURE=1 for the onboarding suite. Keep Mailpit idle during that test since it reads the latest message. The tests create stores, rotate simulated token digests, exercise suspension and change roles in disposable records. Do not use shared data. Stop local processes and discard test containers, including wlmail, when done.

## Deployment and rollback

Both flags default false. WHITE_LABEL_ENABLED=false closes both workflows and all merchant management. With just white-label enabled, assisted onboarding, invitation acceptance and existing stores work. Turning off MERCHANT_SELF_REGISTRATION_ENABLED pauses self-service creation and editing while existing merchants retain management. Enable both for public applications.

Follow the foundation rollout checks. Back up PostgreSQL and apply 012_merchants.sql through the checksum runner before enabling the matching web and tools versions. It adds application and review records, invitations, store profile fields, revision history and address triggers. Verify SMTP_HOST, SMTP_PORT, SMTP_SECURE, SMTP_USER, SMTP_PASSWORD and EMAIL_FROM. Only loopback SMTP on a local HTTP platform permits plaintext. Use a trusted TLS endpoint elsewhere. Set APP_URL to the canonical HTTPS origin and COOKIE_SECURE=true. Preserve Host and Origin and bypass caches on private pages. Permit the client script and multipart logo uploads. Rehearse a pilot with both locales, real mail delivery, proxy routing and backup restore in staging.

Pause self-service first if needed. For full rollback close merchant ingress, turn white-label off everywhere and roll back images together. Preserve migration history, holds, invitations, audit events and store data. A previous image lacks the new management screens. Disable old operator creation paths during rollback. Review pending invitations before re-enabling.
