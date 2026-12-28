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
