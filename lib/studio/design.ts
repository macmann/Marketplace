import { z } from "zod";
import { composition, layout, templateKeys } from "../mobile/contracts";
export const templates = templateKeys;
export const catalogues = [
  "Fashion",
  "Electronics",
  "Beauty",
  "Groceries",
] as const;
const colour = z
  .string()
  .regex(/^#[0-9a-f]{6}$/i)
  .transform((s) => s.toLowerCase());
export const roles = [
  "logo",
  "header",
  "launcher",
  "splash",
  "favicon",
] as const;
export type Role = (typeof roles)[number];
export const transform = z.strictObject({
  version: z.literal(1),
  zoom: z.number().min(0.5).max(5),
  x: z.number().min(-2.5).max(2.5),
  y: z.number().min(-2.5).max(2.5),
  rotation: z.int().min(0).max(3),
  padding: z.int().min(0).max(38),
  background: colour.nullable(),
});
export type Transform = z.infer<typeof transform>;
export const initialTransform: Transform = {
  version: 1,
  zoom: 1,
  x: 0,
  y: 0,
  rotation: 0,
  padding: 6,
  background: null,
};
export const design = z
  .strictObject({
    name: z
      .string()
      .trim()
      .min(1)
      .max(48)
      .regex(/^[\p{L}\p{M}\p{N} .&'_-]+$/u),
    locale: z.enum(["my", "en"]),
    primary: colour,
    secondary: colour,
    background: colour,
    template: z.enum(templateKeys),
    sections: composition,
    catalogue: z.enum(catalogues),
    master: z.uuid().nullable().optional(),
    edit: transform.optional(),
    overrides: z.array(z.enum(roles)).max(5).optional(),
    header: z.uuid().nullable().optional(),
    favicon: z.uuid().nullable().optional(),
    logo: z.uuid().nullable(),
    launcher: z.uuid().nullable(),
    splash: z.uuid().nullable(),
    versionName: z.string().regex(/^\d{1,5}\.\d{1,5}\.\d{1,5}$/),
  })
  .refine(
    (d) =>
      layout.safeParse({
        templateId: d.template.split(".")[0],
        templateVersion: 1,
        composition: d.sections,
      }).success,
  );
export type Design = z.infer<typeof design>;
export type Section = Design["sections"][number];
export function defaults(template: Design["template"]): Section[] {
  const list: Section["type"][] = [
    "Header",
    ...(template === "luxe.v1" ? [] : ["Search" as const]),
    "Feature",
    "Categories",
    "Products",
    "Information",
  ];
  return list.map((type) => ({
    id: type.toLowerCase(),
    type,
    ...(type === "Products"
      ? {
          variant:
            template === "catalog.v1" ? ("list" as const) : ("grid" as const),
          maxItems: 4,
          source: "new" as const,
        }
      : {}),
  }));
}
export function contrast(a: string, b: string) {
  const brightness = (hex: string) =>
    [1, 3, 5].reduce((sum, start, i) => {
      const value = parseInt(hex.slice(start, start + 2), 16) / 255;
      return (
        sum +
        [0.2126, 0.7152, 0.0722][i] *
          (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4)
      );
    }, 0);
  const x = brightness(a),
    y = brightness(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}
