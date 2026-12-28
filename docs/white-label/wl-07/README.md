# ZaySine App Studio · WL-07

Use **Administration → App Studio** at `/admin/app-studio` with an administrator account. The merchant portal also links to Studio for administrators. This branch supports disposable Android customer apps. Production writes, signing and deployment remain disabled.

- [Operator guide, design editor and sales demos](operator-guide.md)
- [Architecture, provider integration and WL-08 handoff](architecture.md)
- [Visual gallery](visual-gallery.md)
- [Validation, evidence and readiness](validation.md)
- [Cumulative setup](../production-setup.md) and [manual UAT](../final-uat.md)

The workspace uses hash routes. Open `#apps`, `#new`, `#templates`, `#edit/<project UUID>`, `#builds`, `#builds/<build UUID>`, `#releases`, `#demos` or `#settings`. Only a private snapshot uses the separate `/preview/studio` page. Treat the whole private URL as a credential.
