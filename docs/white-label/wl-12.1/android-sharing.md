# Sharesheet and notification links

The sender module has only a debug variant and its own UID. Its provider exposes a fixed allowlist of generated test files, read-only, with temporary grants. prepare-sender.sh copies two fictional WebP fixtures and generates an MP4 using ffmpeg. merchant-emulator.sh sends single, album, document, video, malformed, oversized and missing-grant cases and a URL reference. No direct media access or credentials are passed in links. This exercises package-targeted Android intents when the emulator runs. OEM chooser ordering remains a device check.

The receiver checks content URIs, copies before grants expire, preserves album order and validates bytes and media duration. A 96 MiB staging cap complements 24 MiB per file, 12 entries, 40 megapixels and 90 seconds of MP4. Digests are streamed. Start-up and subsequent copies remove expired files. A cancelled logged-out share clears pending content. The user selects a destination with fresh server permissions before upload. A social reference prompts for original media. AI processing requires affirmative consent. Reuse an upload only for the same service, since catalogue media and import attachments have different IDs. If Android kills the process before destination assignment, reshare the original.

Telegram delivery is simulated. The receiver permits HTTPS tenant links ending in /manage/orders/<UUID> and /manage/imports. The latter opens import history. Re-resolve membership before opening. Reject foreign domains, query tokens, fragments and malformed paths. The browser remains the fallback when the app is absent or unassociated. Never publish a debug fingerprint on production.

Use this template for /.well-known/assetlinks.json after obtaining the approved production **app signing** SHA-256 fingerprint. Replace the placeholder before publishing on the appropriate root and tenant hosts. Validate with adb shell pm verify-app-links --re-verify online.zaysine.merchant and adb shell pm get-app-links online.zaysine.merchant.

```json
[{
  "relation": ["delegate_permission/common.handle_all_urls"],
  "target": {
    "namespace": "android_app",
    "package_name": "online.zaysine.merchant",
    "sha256_cert_fingerprints": ["REPLACE_WITH_APPROVED_COLON_SEPARATED_SHA256"]
  }
}]
```
