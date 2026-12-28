# From merchant to Android download

1. Confirm Settings identifies a configured development provider. A configuration check cannot guarantee an online worker. Search Applications by merchant, app name or slug. Filter by template, draft or download availability. Start **Create app** for an eligible store. An active owner, verified canonical domain and active store are required. Manage reuses the existing project.
2. Enter the launcher label, language, version and sample collection. The package comes from the merchant slug. Publishing locks the app name and identity. Changing a sample collection only changes the browser preview.
3. Drop a PNG, JPEG or WebP into Branding or choose a file. Use a square image with generous margins and at least 96 pixels per side. Inspect the mask previews. The public store logo changes upon publication. **Use store logo** copies the current artwork into the launcher slot. A later logo replacement leaves the launcher alone. Use a separate icon or the generated initial instead. Splash defaults to the launcher. Native artwork and background changes require a build.
4. Choose Boutique for fashion, Catalog for electronics, Luxe for beauty or Market for groceries. In Templates, select Compare on two cards and switch language, detail or dark screenshots. Applying a template resets sections and sample products. Undo before leaving if needed.
5. Apply a palette or enter hex colours. Improve contrast adjusts the secondary colour when the pair falls below 4.5 to 1. This check covers the selected pair only. Drag sections or use arrows. The header and store information stay at the ends. Open Content to set bilingual headings, source, item count and grid or rail. Catalog also offers a list. Reset layout restores template defaults.
6. In Preview, switch English and Burmese, light and dark, screen width and presentation mode. Browse sample items and inspect product detail. Escape exits presentation. Wait for Saved before changing pages. Save draft reloads the project. Open Identity → Draft history to restore a revision as a new draft. Reload on a concurrent edit conflict after recording unsaved changes.
7. In Review, compare the draft with the published design and expand changes since last build. **Publish configuration** updates compatible clients on their next configuration fetch. **Publish & build** publishes and queues a development package after confirmation. Pick APK for direct installation, AAB for bundle inspection, or both. AABs cannot be installed directly. A failed build can leave an already published configuration active.
8. Build centre shows actual events. Leave the tab while the worker runs. Cancel before verification where available. On failure check source pin, storage space, signer and worker logs using the build ID. Fix the cause before Retry. Retry allocates a new version. Review the current draft again after branding changes. Open Releases, select a build and download each unexpired file. Compare the SHA-256 in details against the downloaded file. Do not send a development APK to production customers.

## Three-minute sales walkthrough

Use Sales demos → Create demo with a fictional name such as Mya Beauty Studio. Upload authorised sample art, select Luxe and Beauty, then choose a warm palette. Preview both languages and present full screen. Save, reopen and use Review → Create private link. Anyone with the link can see that frozen sample for up to 24 hours. Issuing another invalidates the first. Revoke after the presentation. Previously loaded pages recheck every 30 seconds. Screenshots cannot be withdrawn.

Start merchant onboarding creates one assisted draft containing the business name, colours, language and logo. It invalidates the existing link. Continue through normal review, recipient verification, address and ownership checks. No samples are converted to real products. Demo APK generation is unavailable. Archive removes a demo from the active list. Demos expire after 14 days.

## Repeatable checks

On an isolated checkout install dependencies, migrate and seed a fresh loopback PostgreSQL database named `wl_test`. Enable Redis and set the localhost development flags from the [setup inventory](../production-setup.md). Set a temporary strong FIXTURE_PASSWORD outside Git. Run these in order.

```sh
node --import tsx scripts/store-fixtures.ts
npm run mobile:fixtures
node --import tsx scripts/studio-fixtures.ts
node --import tsx scripts/android-demo.ts
```

The Android demo enqueues development jobs. Run `node --import tsx scripts/android-worker.ts` with the WL-06 toolchain and pinned source, separately from Next dev. Use the same database, origin and private storage. The native development API expects localhost port 3030. In a separate shell with matching configuration run `node --import tsx scripts/studio-check.ts` and `node --import tsx scripts/studio-browser.ts`. The latter expects Chromium at /usr/bin/chromium or CHROMIUM_PATH. The checks create disposable drafts. Use the Shwe Cherry Fashion merchant for the guided build above. Never point fixtures at real data.
