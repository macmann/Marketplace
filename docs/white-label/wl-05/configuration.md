# Publication and compatibility

The v1 HTTP routes, store bindings and existing revision table are unchanged. No database migration or rewrite of stored schema 1 JSON is needed. Deploy compatible readers before publishing newer layouts. An older server that understands only schema 1 should be rolled back only after republishing legacy layouts. For the API see [OpenAPI](../../../contracts/commerce/openapi.json) and [the captured schema 2 example](../../../contracts/commerce/examples/luxe-v2.json).

| Client | Negotiation |
| --- | --- |
| Legacy or omitted hints | Engine 1 and schema 1 by default. Exact Boutique or Catalog strings in their established order |
| Current | Engine 2.0.0, schemas 1,2 and all four compiled keys |
| Unsupported | Try the most recent compatible superseded layout, then the supported Boutique schema 1 default. Fail safely if none qualify |

Schema 2 uses layout.composition. Supply 2–10 uniquely identified blocks with Header first and Information last, both visible. Search, Feature and Categories are optional singletons. Products may repeat. Omit optional sections or set visible to false. Unknown components, including hidden ones, are rejected. Unknown optional response metadata is ignored by Kotlin. There is no arbitrary native destination. Search leads to search, Feature, Categories and Products to browse and Information to info. Header has no link. Only Feature and Products can have plain bilingual heading or source (all, offers, new). Products accepts maxItems 1–12, grid or rail and Catalog also accepts list. Absent content is skipped. Code enforces cross-field conditions beyond the generated structural schema.

Use the authenticated [WL-03 operator](../wl-03/README.md#operator-workflow) on disposable fixtures. Supply the actual application UUID and the revision returned by each command. A simple draft for Luxe or Market selects its schema 2 default. A simple Boutique or Catalog draft keeps the legacy payload. Specifying composition opts into schema 2 for those designs too.

```jsonl
{"action":"history","id":"APP"}
{"action":"draft","id":"APP","template":"catalog.v1","composition":[{"id":"brand","type":"Header"},{"id":"find","type":"Search"},{"id":"offers","type":"Products","source":"offers","heading":{"en":"Special offers","my":"အထူးဈေးနှုန်း"},"variant":"list","maxItems":4,"destination":"browse"},{"id":"about","type":"Information"}]}
{"action":"publish","id":"APP","revision":2}
{"action":"recover","id":"APP","revision":1}
```

Publication rechecks the base and branding revision under lock, validates the layout and atomically supersedes the active row. Recover copies a superseded presentation into a new revision. Validator changes include negotiated hints and resolved response data. The active revision and selected presentation revision can differ. The layout is the only historical data reused. Current store eligibility, contact, logo and capability data are re-read. No archived contact is reinstated. Foreground refresh loads the negotiated layout without reinstalling. The live catalogue remains empty regardless of composition.
