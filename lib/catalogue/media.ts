import sharp from "sharp";
import { randomUUID } from "node:crypto";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { mkdtemp, readFile, rm, writeFile, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { z } from "zod";
import { putObject, removeObject, readObject } from "../storage";
import { transaction, type Store } from "../commerce/stores";
import { query } from "../db";
import { access } from "./service";
import { limit, requireValue as check } from "./model";
import { audience, type Channel } from "./read";
export const maxBytes = () => limit("UPLOAD_MB", 24, 64) * 1048576;
const exec = promisify(execFile);
const key = (id: string, type: string) => "shop-" + id + "." + type;
export async function purge(id: string) {
  for (const suffix of [
    "source",
    "card.webp",
    "detail.webp",
    "full.webp",
    "mp4",
  ])
    await removeObject(key(id, suffix));
}
async function transcode(bytes: Buffer, second: number) {
  const dir = await mkdtemp(join(tmpdir(), "product-"));
  const src = join(dir, "in.mp4"),
    out = join(dir, "out.mp4"),
    poster = join(dir, "poster.jpg");
  const options = { timeout: 60000, maxBuffer: 16000 };
  const input = [
    "-v",
    "error",
    "-protocol_whitelist",
    "file",
    "-f",
    "mov",
    "-i",
    src,
  ];
  try {
    await writeFile(src, bytes, { mode: 0o600 });
    const meta = JSON.parse(
      (
        await exec(
          "ffprobe",
          [
            "-show_entries",
            "format=duration:stream=codec_type,width,height",
            "-of",
            "json",
            ...input,
          ],
          options,
        )
      ).stdout,
    );
    const streams = meta.streams.filter(
      (a: { codec_type: string }) => a.codec_type === "video",
    );
    const duration = Number(meta.format.duration);
    check(
      streams.length === 1 &&
        streams[0].width * streams[0].height <=
          limit("VIDEO_PIXELS", 8294400, 16777216) &&
        duration > 0 &&
        duration <= limit("VIDEO_SECONDS", 60, 180) &&
        second < duration,
    );
    await exec(
      "ffmpeg",
      [
        ...input,
        "-map",
        "0:v:0",
        "-map",
        "0:a:0?",
        "-map_metadata",
        "-1",
        "-map_chapters",
        "-1",
        "-t",
        String(duration),
        "-vf",
        "scale=1280:1280:force_original_aspect_ratio=decrease:force_divisible_by=2,fps=24",
        "-pix_fmt",
        "yuv420p",
        "-c:v",
        "libx264",
        "-threads",
        "2",
        "-preset",
        "veryfast",
        "-crf",
        "25",
        "-c:a",
        "aac",
        "-movflags",
        "+faststart",
        out,
      ],
      options,
    );
    check((await stat(out)).size <= maxBytes());
    await exec(
      "ffmpeg",
      [
        "-v",
        "error",
        "-ss",
        String(second),
        "-i",
        out,
        "-frames:v",
        "1",
        poster,
      ],
      options,
    );
    return { movie: await readFile(out), image: await readFile(poster) };
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
let active = 0;
export async function upload(
  store: Store,
  actor: string,
  file: File,
  settings: unknown,
) {
  await transaction(actor, (db) => access(db, store, actor, false));
  const { rotation, crop, poster } = z
    .object({
      rotation: z.int().min(0).max(3).default(0),
      crop: z.boolean().default(false),
      poster: z.number().min(0).max(180).default(0),
    })
    .parse(settings);
  check(file.size > 0 && file.size <= maxBytes() && active < 3, "media");
  active++;
  const id = randomUUID();
  try {
    const raw = Buffer.from(await file.arrayBuffer()),
      video = file.type === "video/mp4";
    if (video) check(raw.toString("ascii", 4, 8) === "ftyp");
    const { image, movie } = video
      ? await transcode(raw, poster)
      : { image: raw, movie: null };
    const imagePipe = sharp(image, {
      limitInputPixels: limit("IMAGE_PIXELS", 24000000, 40000000),
      failOn: "warning",
    });
    const meta = await imagePipe.metadata();
    check(
      ["jpeg", "webp", "png"].includes(meta.format || "") &&
        (video || file.type === "image/" + meta.format) &&
        (meta.pages ?? 1) === 1 &&
        Math.min(meta.width, meta.height) >= 24,
    );
    const base = await imagePipe
      .autoOrient()
      .rotate(rotation * 90)
      .resize(1800, 1800, {
        fit: crop ? "cover" : "inside",
        withoutEnlargement: !crop,
      })
      .webp({ quality: 86 })
      .toBuffer();
    await putObject(key(id, "source"), raw);
    if (movie) await putObject(key(id, "mp4"), movie);
    for (const [suffix, side] of [
      ["card", 420],
      ["detail", 960],
      ["full", 1800],
    ] as const)
      await putObject(
        key(id, suffix + ".webp"),
        await sharp(base)
          .resize(side, side, { fit: "inside", withoutEnlargement: true })
          .webp({ quality: 80 })
          .toBuffer(),
      );
    await transaction(actor, async (db, audit) => {
      await access(db, store, actor, true);
      await db.query(
        "INSERT INTO shop_media(id,store_id,actor,video) VALUES($1,$2,$3,$4)",
        [id, store.id, actor, video],
      );
      await audit(store.id, "catalogue.media", id);
    });
    return { id, video };
  } catch {
    await purge(id).catch(() => {});
    throw Error("media");
  } finally {
    active--;
  }
}
export async function media(
  store: string,
  id: string,
  channel: Channel,
  type: string,
) {
  z.uuid().parse(id);
  z.enum(["card", "detail", "full", "video"]).parse(type);
  const [r] = await query(
    `SELECT m.video FROM shop_media m WHERE m.store_id=$1 AND m.id=$2 AND (${channel === "manage" ? "true" : `EXISTS(SELECT FROM shop_products p WHERE p.store_id=$1 AND p.media @> ARRAY[m.id] AND ${audience(channel)}) OR (${channel === "market" ? "FALSE" : "TRUE"} AND NOT $3 AND EXISTS(SELECT FROM shop_collections c JOIN stores s ON s.id=c.store_id WHERE c.store_id=$1 AND c.cover=m.id AND visible AND s.status='ACTIVE' AND ${channel === "web" ? "s.catalogue_web" : "s.catalogue_app"}))`})`,
    channel === "manage" ? [store, id] : [store, id, type === "video"],
  );
  check(r && (type !== "video" || r.video), "missing");
  return readObject(key(id, type === "video" ? "mp4" : type + ".webp"));
}
