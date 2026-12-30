# Merchant identity

Use the registered Android MERCHANT application and a verified account with an active membership. Email and password go to the WL-03 login endpoint. The recovery button opens the public login page with its recovery link. Existing verification, throttling, account checks, application state and minimum build checks apply. No password is persisted.

The access token stays in memory. An Android Keystore AES-GCM key protects the rotating refresh credential in an atomic no-backup file with application-specific authenticated data. Startup rotates the credential, checks /auth/me and reloads stores. SESSION_EXPIRED gets one refresh and retry. A reused refresh credential revokes its family. An unavailable account, retired application or required upgrade locks the desk. A lost refresh response may require another sign-in.

Logout and logout-all call the mobile endpoints and clear local secrets even on transport failure. A disconnected logout cannot guarantee remote revocation. Sign in online and revoke sessions if a device was lost. Screen capture is disabled on the activity. Test renders use synthetic states outside that activity.
