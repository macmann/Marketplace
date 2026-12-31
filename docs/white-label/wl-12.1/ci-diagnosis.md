# GitHub Actions investigation

All requested historical runs completed. Nine succeeded. Both merchant jobs failed after the Android build during verification, before emulator launch. Their job logs (163572216845 and 163577712511) report that jarsigner could not open /home/runner/.android/debug.keystore. A successful APK build did not guarantee a keystore at that path. The workflow now generates one runner-temporary development key. MERCHANT_DEBUG_KEYSTORE is shared by Gradle, bundle signing and both merchant versions. The verifier compares certificate digests.

| Run | Workflow | Branch | Result |
| --- | --- | --- | --- |
| [52818148847](https://github.com/macmann/Marketplace/actions/runs/52818148847) | Validate | wl-11 | PASSED |
| [52818148835](https://github.com/macmann/Marketplace/actions/runs/52818148835) | Marketplace checkout | wl-11 | PASSED |
| [52817434318](https://github.com/macmann/Marketplace/actions/runs/52817434318) | Android customer | wl-11 | PASSED |
| [52840376562](https://github.com/macmann/Marketplace/actions/runs/52840376562) | Android merchant | wl-12 | FAILED |
| [52840376463](https://github.com/macmann/Marketplace/actions/runs/52840376463) | Validate | wl-12 | PASSED |
| [52840376579](https://github.com/macmann/Marketplace/actions/runs/52840376579) | Android customer | wl-12 | PASSED |
| [52841992537](https://github.com/macmann/Marketplace/actions/runs/52841992537) | Validate | main | PASSED |
| [52841992574](https://github.com/macmann/Marketplace/actions/runs/52841992574) | Android merchant | main | FAILED |
| [52841992651](https://github.com/macmann/Marketplace/actions/runs/52841992651) | Marketplace checkout | main | PASSED |
| [52841992534](https://github.com/macmann/Marketplace/actions/runs/52841992534) | Publish images | main | PASSED |
| [52841992464](https://github.com/macmann/Marketplace/actions/runs/52841992464) | Android customer | main | PASSED |

WL-12 was created at 21:08:53 UTC and the hosted merchant job began at 23:20:15 UTC. The main push at 21:18:33 also waited about two hours. Both used ubuntu-latest without environment approvals or upstream job dependencies. The branch-specific concurrency group does not serialize different branches. Multiple workflows started late. These observations cannot distinguish hosted capacity, account concurrency or other service constraints. The Actions permissions endpoint returned 403. Billing, usage and organization limits could not be confirmed. No billing, protection or access settings were changed.

Validation now cancels superseded branch runs while retaining main verification. Merchant path filters include shared services, Android, contract and fixture inputs. Documentation changes alone do not request the emulator. Customer validation retains its own app tests. Push and PR checks may both run for open PRs because they validate different refs. No repeat manual dispatch is needed. See [current branch runs](https://github.com/macmann/Marketplace/actions?query=branch%3Awl-12.1).

## First WL-12.1 run

[Merchant 52929040413](https://github.com/macmann/Marketplace/actions/runs/52929040413) started on a hosted runner eight seconds after creation. All five packages verified and artifact upload succeeded. Four installs including the development sender succeeded. Both customer accounts signed in, the private marker isolation check passed and the sender cold-launched Merchant. The emulator then timed out waiting for goldenrose.localhost after the sign-in tap. The initial script did not record the current screen, so the precise cause was not observable. The follow-up aligns debug localhost DNS and socket lifetime with the working IPv4 customer transport, makes the sign-in target unambiguous and logs allowlisted status labels. No credential screens are uploaded.

Further UI Automator diagnostics showed identical tap coordinates for email and password. The field selector returned a suffix and picked its last element. Limiting the match to one index fixed credential entry. [The next run](https://github.com/macmann/Marketplace/actions/runs/52932830798) verified login, real content review and an installed upgrade before identifying the reused URI in the permission-negative fixture. The app retained no permanent provider permission. See [installed evidence](installed-validation.md).
