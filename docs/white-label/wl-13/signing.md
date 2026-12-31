# Certificate control

|Purpose|Use|
|---|---|
|EPHEMERAL_DEVELOPMENT|Disposable debug fixtures. No continuity promise.|
|PERSISTENT_DEVELOPMENT|Stable test keystore with local private file permission and fingerprint checks.|
|MERCHANT_PREVIEW|Protected per-application environment, preview suffix and debuggable build.|
|DIRECT_DISTRIBUTION_RELEASE|Reserved direct install fingerprint. Release production disabled.|
|PLAY_UPLOAD|Upload identity only. Cannot establish an installed association.|
|PLAY_APP_SIGNING_REFERENCE|Google-held installed signing identity, public reference only.|

Use the [provisioning sequence](../MASTER-PRODUCTION-SETUP.md). The registry validates app, package, purpose, unique fingerprint, expiry and ACTIVE status. Retire or revoke a compromised reference and disable its environment. Missing or duplicate entries fail closed. Keep registry expiry synchronized with the real certificate. The keystore is read only in the trusted signing context. The prior artifact certificate is checked across versions of the same application.

Loss of an installed signing key is an incident. Freeze builds and restore from custody into an isolated verification host. Compare the public fingerprint and test a higher version on a disposable device. Never generate an automatic replacement. Escalate Play upload resets through the authorized Play Console account. See [Android app signing](https://developer.android.com/studio/publish/app-signing).
