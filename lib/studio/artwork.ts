import sharp from "sharp";
import { roles, transform, type Role, type Transform } from "./design";

const clear = "#00000000";
export async function inspectSource(input: Buffer) {
  const { data } = await sharp(input)
    .resize(48, 48, { fit: "inside" })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const bins = new Map<string, number>();
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 64) continue;
    const hex =
      "#" +
      [...data.subarray(i, i + 3)]
        .map((n) => (Math.round(n / 17) * 17).toString(16).padStart(2, "0"))
        .join("");
    bins.set(hex, (bins.get(hex) ?? 0) + 1);
  }
  if (!bins.size) throw Error("Invisible logo");
  return {
    swatches: [...bins]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([v]) => v),
  };
}
// Position is measured in inner-frame widths. Clip before padding so dragging
// never puts artwork inside the reserved margin.
export async function renderBrand(input: Buffer, settings: Transform) {
  const e = transform.parse(settings);
  const side = 768,
    pad = Math.round((side * e.padding) / 100),
    inner = side - 2 * pad;
  const span = Math.round(inner * e.zoom);
  const { data, info } = await sharp(input, { limitInputPixels: 16000000 })
    .rotate(e.rotation * 90)
    .resize(span, span, { fit: "inside" })
    .png()
    .toBuffer({ resolveWithObject: true });
  const x = Math.round((inner - info.width) / 2 + e.x * inner),
    y = Math.round((inner - info.height) / 2 + e.y * inner);
  const left = Math.max(0, -x),
    top = Math.max(0, -y);
  const width = Math.min(info.width - left, inner - Math.max(x, 0)),
    height = Math.min(info.height - top, inner - Math.max(y, 0));
  if (width <= 0 || height <= 0) throw Error("Outside frame");
  const clip = await sharp(data)
    .extract({ left, top, width, height })
    .png()
    .toBuffer();
  await inspectSource(clip);
  const square = await sharp({
    create: {
      width: side,
      height: side,
      channels: 4,
      background: e.background ?? clear,
    },
  })
    .composite([
      { input: clip, left: pad + Math.max(0, x), top: pad + Math.max(0, y) },
    ])
    .png()
    .toBuffer();
  const output = {} as Record<Role, Buffer>;
  const sizes = {
    logo: 512,
    header: 256,
    launcher: 432,
    splash: 512,
    favicon: 64,
  };
  for (const role of roles)
    output[role] = await sharp(square)
      .resize(sizes[role])
      .webp({ quality: 92, alphaQuality: 100 })
      .toBuffer();
  return output;
}
