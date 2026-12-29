# Extraction schema v1

The strict Zod contract is in lib/imports/schema.ts. The Responses request derives its JSON Schema from that contract. The server parses output again before storing it. The model cannot specify publication, inventory, credentials, tenant IDs, SQL, file paths or tools.

A response carries version 1, the relationship (single, views, variants, multiple or unclear), and one to eight items subject to the configured cap. Each item includes names, description, short text, integer price or null, comparison price, currency, category, brand, colour and size arrays, material, style, dimensions, pack, volume, weight, model, tags, attributes, variant labels and prices, proposed cover index, collection, language, missing fields, conflicts and evidence.

Evidence contains a field, short quote, origin and confidence. Origins distinguish caption, packaging, speech, visual appearance, generated description, unknown and conflict. The interface prompts merchants to review missing or conflicting fields. Confidence is internal. Price suggestions use the deterministic caption parser. A visual or speech-only price is evidence for manual confirmation. A photo alone cannot set a selling price or stock. Model-supplied brand, material, model and physical details without supporting evidence are cleared. Evidence itself remains untrusted.

Only selected fields become draft data. A suggested category or collection is a hint, never a new platform classification or a consent grant. Review generated copy for medical, authenticity, warranty, origin and delivery claims. No automated factual verification is claimed.
