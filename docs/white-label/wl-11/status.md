# WL-11 delivery status

Branch **wl-11** starts at WL-10.1 main 7b11bdca2ec05500195c9705b6ba62b632d0eb3a. The implementation through b6e0ad2 includes the revised order detail contract. The following test commit adds same-operator store switching. See [validation](validation.md) and [branch workflow results](https://github.com/macmann/Marketplace/actions?query=branch%3Awl-11) for evidence.

## Operational boundaries

- Sales, stock, payments and refunds require an online response or recovery of an existing commit. Offline work after the last saved draft is volatile. Drafts are last-write-wins per actor, store and editor. Avoid opening the same draft on two devices.
- Manual transfers require independent verification. Counter payments use one method per sale. The exchange form selects one replacement variant at a time. Full delivery-inclusive refunds use the ordinary order path before line reversals.
- The reporting window groups orders by creation and current state. Cost coverage depends on recorded snapshots. Stock write-offs, formal accounts and tax certification are outside the estimates.
- Product rankings are capped at 100. Receipt and directory lookup use incremental pages. The local profile does not establish production throughput.
- Merchant browser sessions are supported. Native merchant credentials, action-specific native response models, disconnected inventory commitment and physical printer integration remain future work.

No main merge, production rollout or live customer communication is part of this delivery. Follow the [setup checklist](../production-setup.md) for a future rollout.
