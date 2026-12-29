import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { mkdtemp, readFile, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createHash } from "node:crypto";
import sharp from "sharp";
import { media } from "../catalogue/media";
import type { Config } from "./schema";
export type Input = {
  images: Buffer[];
  audio?: Buffer;
  seconds: number;
  frames: number;
  partial: boolean;
};
export async function analyse(
  store: string,
  assets: { id: string; video: boolean }[],
  c: Config,
) {
  const input: Input = {
    images: [],
    seconds: 0,
    frames: 0,
    partial: assets.length > c.photos,
  };
  const hashes = new Set<string>();
  async function add(raw: Buffer) {
    const b = await sharp(raw)
      .resize(c.resolution, c.resolution, {
        fit: "inside",
        withoutEnlargement: true,
      })
      .jpeg({ quality: 76 })
      .toBuffer();
    const hash = createHash("sha256").update(b).digest("hex");
    if (hashes.has(hash)) return false;
    hashes.add(hash);
    input.images.push(b);
    return true;
  }
  const deadline = Date.now() + c.timeout * 1000;
  for (const a of assets.slice(0, c.photos)) {
    if (!a.video) {
      if (c.images) await add(await media(store, a.id, "manage", "detail"));
      continue;
    }
    if (!c.audio && !c.images) continue;
    const dir = await mkdtemp(join(tmpdir(), "zay-"));
    try {
      const src = join(dir, "input.mp4"),
        run = (bin: string, args: string[]) =>
          promisify(execFile)(
            bin,
            ["-v", "error", "-protocol_whitelist", "file", ...args],
            { timeout: Math.max(1, deadline - Date.now()), maxBuffer: 65536 },
          );
      await writeFile(src, await media(store, a.id, "manage", "video"), {
        mode: 0o600,
      });
      const meta = JSON.parse(
        (
          await run("ffprobe", [
            "-show_entries",
            "format=duration:stream=codec_type,width,height",
            "-of",
            "json",
            src,
          ])
        ).stdout,
      );
      const duration = Math.min(c.seconds, +meta.format.duration);
      if (c.images)
        for (let i = 0; i < c.frames && input.frames < c.frames; i++) {
          const path = join(dir, i + ".jpg");
          await run("ffmpeg", [
            "-ss",
            String(((i + 0.35) * duration) / c.frames),
            "-i",
            src,
            "-frames:v",
            "1",
            "-vf",
            "scale=" +
              c.resolution +
              ":" +
              c.resolution +
              ":force_original_aspect_ratio=decrease",
            path,
          ]);
          if (await add(await readFile(path))) input.frames++;
        }
      if (
        c.audio &&
        !input.audio &&
        meta.streams.some(
          (s: { codec_type: string }) => s.codec_type === "audio",
        )
      ) {
        const seconds = Math.min(Math.ceil(duration), c.audioSeconds);
        if (seconds * c.secondCost > c.audioBudget) {
          input.partial = true;
          continue;
        }
        const path = join(dir, "sound.wav");
        await run("ffmpeg", [
          "-i",
          src,
          "-t",
          String(seconds),
          "-vn",
          "-ac",
          "1",
          "-ar",
          "16000",
          path,
        ]);
        input.audio = await readFile(path);
        input.seconds = seconds;
      }
    } catch {
      input.partial = true;
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  }
  return input;
}
