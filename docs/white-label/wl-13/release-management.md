# Release review

Publish a configuration identity before requesting a protected preview. Once assigned, keep the same UUID, package and signing purpose. Publishing is explicit and may change storefront branding. Preview installation uses the .preview suffix. Do not migrate a disposable identity into a production channel by changing keys.

Runtime data includes price, stock, products and supported layout fields. Changing installed name, icon, splash, packaged resources, API origin or engine needs a new binary or identity review. Compare the Studio planner with the last successful build. Inspect duration, failed stage and verification report in Operations. The latest request can be cancelled or failed. Use history to locate an earlier verified artifact.

Only authorized administrators can download unexpired artifacts. Verify SHA-256 and actual signer before handing off via an access-controlled channel. For failed uploads inspect quota and credentials, confirm no visible artifacts, then retry. Cancellation cannot recall an already downloaded APK. For the universal staff app use the separate protected pilot procedure in the [master guide](../MASTER-PRODUCTION-SETUP.md).
