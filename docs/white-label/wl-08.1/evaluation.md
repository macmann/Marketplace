# Extraction evaluation

The [caption fixtures](../../../tests/fixtures/imports/captions.json) and [independent expected fields](../../../tests/fixtures/imports/expected.json) contain 170 synthetic examples. Ten product names are crossed with seventeen price, fee, model, promotion and storage patterns. Some names include emoji, hashtags, Burmese and mixed text. These repeated patterns provide regression coverage. They are not a representative merchant sample.

Run `node --import tsx --test tests/imports.test.ts`. Vector order is selling price, comparison price, currency, category, explicit variant prices, conflict, missing price and unsupported attribute emptiness.

| Deterministic field agreement | Cases |
|---|---:|
| Selling price including null | 170 / 170 |
| Original price including null | 170 / 170 |
| Currency | 168 / 170 |
| Coarse category | 170 / 170 |
| Explicit option price arrays including empty | 170 / 170 |
| Conflict flag | 170 / 170 |
| Missing price flag | 170 / 170 |
| Unsupported brand, model, material, volume, weight, pack and style left empty | 170 / 170 |

The two currency differences arise from a fee-only currency marker alongside a model number. No product price was filled in those cases. A separate fashion test checks twelve proposed combinations. Integration tests add photo-only, silent and voiced clips, three products, duplicate imports and a simulated Telegram price correction. These are behavioral assertions outside the 170 caption denominator.

A simulated HTTP adapter test exercises the real OpenAI SDK request shapes, strips a phone number, handles a transcription failure and rejects ungrounded monetary and brand values. The simulation cannot establish live visual recognition, transcription accuracy, translation quality, hallucination rate or invoice cost. Those remain NOT RUN. Human semantic assessment and native-language review are DEFERRED TO UAT.
