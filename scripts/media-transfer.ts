import { readdir, readFile, writeFile, lstat } from "node:fs/promises";
import { join, isAbsolute } from "node:path";
import { z } from "zod";
import { sha } from "../lib/builds/manifest";
import { stored, putObject, readObject } from "../lib/storage";
const [mode, file] = process.argv.slice(2),
  root = process.env.UPLOAD_DIR!;
if (
  !["plan", "copy", "verify"].includes(mode) ||
  !file ||
  !root ||
  !isAbsolute(root) ||
  !process.env.S3_BUCKET
)
  throw Error("Expected plan|copy|verify MANIFEST, UPLOAD_DIR and S3_BUCKET");
async function source(key: string) {
  const path = join(root, key);
  if (!stored(key) || !(await lstat(path)).isFile())
    throw Error("Unsafe source");
  return readFile(path);
}
if (mode === "plan") {
  const objects = [];
  for (const key of (await readdir(root)).filter(stored).sort()) {
    const b = await source(key);
    objects.push({ key, bytes: b.length, digest: sha(b) });
  }
  await writeFile(
    file,
    JSON.stringify({ bucket: process.env.S3_BUCKET, objects }),
    { flag: "wx", mode: 0o600 },
  );
  console.log("Planned", objects.length);
} else {
  const { objects } = z
    .object({
      bucket: z.literal(process.env.S3_BUCKET),
      objects: z.array(
        z.object({
          key: z.string().refine(stored),
          bytes: z.int().nonnegative(),
          digest: z.string().regex(/^[a-f0-9]{64}$/),
        }),
      ),
    })
    .parse(JSON.parse(await readFile(file, "utf8")));
  for (const item of objects) {
    const check = (b: Buffer) => {
      if (b.length !== item.bytes || sha(b) !== item.digest)
        throw Error("Digest mismatch " + item.key);
    };
    try {
      check(await readObject(item.key));
    } catch (error) {
      if (
        mode !== "copy" ||
        !(error instanceof Error) ||
        error.name !== "NoSuchKey"
      )
        throw error;
      const b = await source(item.key);
      check(b);
      await putObject(item.key, b, true);
      check(await readObject(item.key));
    }
  }
  console.log("Verified", objects.length);
}
