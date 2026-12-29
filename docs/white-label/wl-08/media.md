# Product assets

Upload a single multipart file per request. Gallery and camera inputs feed the same validation. The editor can reorder items, move a cover first, replace or remove, rotate, center crop and choose a movie frame. Retry a failed transfer from the editor. Saved media IDs survive form recovery. An untransferred local file can require reselection after reload. There is no byte-offset upload resume.

Sharp validates single-frame JPEG, PNG and WebP files, applies orientation and produces WebP bounds of 420, 960 and 1,800 pixels. The server checks MP4 identity and probes dimensions and duration before transcoding with FFmpeg. A poster uses the same rendition path, so a movie alone can supply a card. Chromium played the generated three-second fixture and HTTP checks covered video ranges. Native codec behavior on physical phones remains open.

The existing storage adapter holds UUID-scoped private source, card, detail, full and optional MP4 objects. Only derived assets have delivery routes. Every request checks the store and a visible product reference or eligible collection cover. A visible collection cover is public artwork. Never put confidential artwork there. A video range response currently reads the bounded object into memory.

Default limits are 24 MiB, 24 million image pixels, 8,294,400 video pixels and 60 seconds. Processing is synchronous with at most three active jobs per process. Install ffprobe and ffmpeg with H.264 and AAC support in the runtime and allow temporary working space. The stock slim image needs these tools provisioned before video rollout.

Run `node --import tsx scripts/catalogue-cleanup.ts` on development data for a dry run. The development-only --apply mode locks and rechecks up to 100 unreferenced uploads older than 30 days. References from current drafts, archived products and collections count. Historical event references alone do not retain objects. Reconcile interrupted object writes and failed deletes against storage before adopting a production retention policy.
