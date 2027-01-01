# Regression record

Source under test is wl-14. The baseline is main 20507f4. Release compilation landed in 8c20101. Scale fixtures landed in 85ab2ae and the report change in 69ebb8e. Gallery automation landed in 7bb12e5. The handoff package records the final SHA. GitHub reruns workflows according to each path filter. The container rehearsal used the build before the analytics edit. The later Validate workflow covers the production build of the updated source.

| Area | Result | Evidence |
|---|---|---|
| Baseline validation | PASSED | [Validate](https://github.com/macmann/Marketplace/actions/runs/53013453595), replay through 034 on PostgreSQL 17, no new migration |
| Backend, formatting, TypeScript, integration, production build and browser | PASSED | [Validate after report edit](https://github.com/macmann/Marketplace/actions/runs/53107389669). Local typecheck after gallery edit, mobile contracts validated 23 operations |
| Catalogue, eligibility, orders, stock, POS, exports, analytics and retention | PASSED on functional fixtures | [Marketplace checkout](https://github.com/macmann/Marketplace/actions/runs/53107389704) includes browser and business regressions, report parity and isolation |
| Customer Android | PASSED | [Customer](https://github.com/macmann/Marketplace/actions/runs/53013453526) native rendering, integration and lint |
| Merchant Android | PASSED | [Merchant](https://github.com/macmann/Marketplace/actions/runs/53013453543) and [rerun](https://github.com/macmann/Marketplace/actions/runs/53107389591), signed development outputs and emulator |
| Non-debug release engineering | PASSED | [Builder](https://github.com/macmann/Marketplace/actions/runs/53013453568) verified APK and AAB for both codes across three apps. Installed emulator log shows three INSTALL_FAILED_UPDATE_INCOMPATIBLE denials and three versionCode=15 results, min SDK 26 and target 35 |
| AI, notifications, storage and private exchange | SIMULATED PROVIDER | 12 intake submissions, four drafts, lease recovery, revoked membership, quota and invalid response tests. 40 simulated sends. Local Mailpit, S3-compatible service and substituted issuer. [Integration](integration.md) |
| Restore | PASSED | [Database and 68 objects](backup-restore.md). Restored application network intentionally disabled |
| Docker and restart | PASSED after scratch-space recovery | Web and tools built, migrations exited zero, FFmpeg and ffprobe 7.1.1. Restarted PostgreSQL, web and worker. Health, ready, apex and both stores returned 200 before and after. Unknown store returned 404. Isolated certificate-verified HTTPS loopback proxy to readiness returned 200. No public ACME test |
| Full platform report under contention | FAILED | [Timeout and profiling](performance.md). Functional parity passed. No capacity sign-off |
| Release connected sessions and real provider delivery | BLOCKED | No approved external endpoint or production signer |
| Phone hardware and system sharing | DEFERRED TO PHYSICAL DEVICE | See uat.csv |
| Owner and Burmese editorial | DEFERRED TO PRODUCT OWNER | No acceptance inferred |
| Live ingress, keys and delivery | DEFERRED TO PRODUCTION CONFIGURATION | See the external credentials register |
| Play submission, real merchant pilot and public rollout | NOT RUN | Outside this authorization |

The installed checks establish launch and package upgrade on an emulator. They do not prove authenticated release session or local draft restoration across an upgrade. Fixture commands and registers are separate from physical evidence.

Additional local negative controls used a separate empty test directory, the public Golden Rose binding and pin metadata only. The verifier rejected missing private signing files, a retired profile, an unexpected package, corrupt APK bytes, version 15 reuse and a changed direct certificate pin. The installed wrong-key test was independently confirmed in the hosted emulator logs for all three packages.
