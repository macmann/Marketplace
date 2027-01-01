# Android 16 baseline

Both customer and Merchant modules compile and target 36, minimum 26. [Google Play phone policy](https://support.google.com/googleplay/android-developer/answer/11926878) requires API 36 for the reviewed submission baseline. Recheck Console rules, privacy declarations, native library page sizes and signing at submission.

Use JDK 17, Gradle wrapper 8.11.1, Android Gradle Plugin 8.9.2, Kotlin and Compose plugin 2.1.20, Compose BOM 2025.04.01, Activity 1.10.1, platform android-36, build-tools 35.0.0, bundletool 1.18.1. Retain Robolectric API 35 coverage and installed API 36 emulator checks. CI installs platform-tools including adb.

Run the Android customer, Android merchant and Android development builder workflows on changes. Preserve debug development, non-routable isolated release tests and the staging-only release path. Before pilot, check real devices for system bars and gestures, large Burmese fonts, permission denial, camera and picker, Sharesheet URI expiry, interrupted background work, reauthentication and secure storage, links, upgrade with retained data, checkout, POS and tenant switching. Emulator coverage cannot certify vendor devices.
