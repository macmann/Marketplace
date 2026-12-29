# Provider adapters

The server-side Provider interface accepts a bounded caption, compressed images and optional audio. The OpenAI adapter uses the official openai SDK with a fixed API base, disabled automatic retries, request timeout, Responses structured text output, inline low-detail JPEGs and optional Audio Transcriptions. Requests use store false and have no tools. The provider may suggest descriptions and optionally translate them to Burmese. Vision performs visual text reading. There is no separate OCR engine.

The defaults are gpt-4o-mini for extraction and vision and gpt-4o-mini-transcribe for audio. Select currently available compatible models for the account before enabling. The model connection test checks the configured extraction model. It does not certify every capability. The sample action exercises a controlled caption and consumes a usage reservation. Test vision and speech separately. A failed transcription allows remaining content to proceed. Invalid structured output enters recovery.

Official references checked during development include [Structured Outputs](https://developers.openai.com/api/docs/guides/structured-outputs), [images and vision](https://developers.openai.com/api/docs/guides/images-vision) and [speech to text](https://developers.openai.com/api/docs/guides/speech-to-text).

Simulation requires IMPORT_SIMULATION=true and a localhost platform root. It runs the local parser, emits illustrative media placeholders and labels the experience. It does not inspect photo semantics or transcribe sound. The separate SDK test supplies simulated HTTP responses. Neither path establishes model quality.

For a bounded live staging check, use a project with an external spending cap. Configure a restricted key, one small quote, low quotas and compatible models. Verify connection, run the sample once, then use an authorized labelled photo and a short spoken product clip. Compare evidence, token reporting, frame counts, unconfirmed monetary fields and private draft visibility before increasing limits. Live inference remains NOT RUN.
