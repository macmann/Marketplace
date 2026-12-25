import { z } from "zod";
import { accountSchema } from "../validation";

export const id = z.uuid();
export const build = z.int().min(1).max(2100000000);
export const platform = z.enum(["ANDROID", "IOS"]);
export const audience = z.enum(["CUSTOMER", "MERCHANT"]);
export const channel = z.enum(["PRODUCTION", "PREVIEW"]);
export const locale = z.enum(["en", "my"]);
export const templateKeys = ["boutique.v1", "catalog.v1"] as const;
const sections = z.enum(["StoreHeader", "StoreInformation", "EmptyState"]);
export const layout = z.strictObject({
  templateId: z.enum(["boutique", "catalog"]),
  templateVersion: z.literal(1),
  sections: z.array(sections).min(2).max(3),
});
export const registry = {
  "boutique.v1": {
    schema: 1,
    engine: 1,
    enabled: true,
    fallback: "boutique.v1",
    layout: {
      templateId: "boutique",
      templateVersion: 1,
      sections: ["StoreHeader", "StoreInformation", "EmptyState"],
    },
  },
  "catalog.v1": {
    schema: 1,
    engine: 1,
    enabled: true,
    fallback: "boutique.v1",
    layout: {
      templateId: "catalog",
      templateVersion: 1,
      sections: ["StoreHeader", "EmptyState", "StoreInformation"],
    },
  },
} as const;
export type Template = keyof typeof registry;
export const hints = z.strictObject({
  build: z
    .string()
    .regex(/^[1-9][0-9]{0,9}$/)
    .transform(Number)
    .pipe(build),
  platform: platform.optional(),
  engine: z
    .string()
    .regex(/^\d{1,6}\.\d{1,6}\.\d{1,6}$/)
    .optional(),
  schemas: z
    .string()
    .regex(/^\d{1,4}(,\d{1,4}){0,15}$/)
    .optional(),
  templates: z
    .string()
    .regex(
      /^[a-z][a-z0-9-]{0,31}\.v[0-9]{1,4}(,[a-z][a-z0-9-]{0,31}\.v[0-9]{1,4}){0,19}$/,
    )
    .optional(),
  locale: locale.optional(),
});
export type Hints = z.output<typeof hints>;
const color = z.string().regex(/^#[0-9a-f]{6}$/);
const branding = z.strictObject({
  primaryColor: color,
  secondaryColor: color,
  brandingRevision: z.int().positive(),
  logoUrl: z.url().nullable(),
});
export const publicStore = z.strictObject({
  id,
  name: z.string().min(1).max(100),
  domain: z.string().max(253),
  currency: z.literal("MMK"),
  timezone: z.literal("Asia/Yangon"),
  description: z.string().max(500),
  category: z.string().max(100),
  region: z.string().max(100),
  township: z.string().max(100),
  address: z.string().max(250),
  phone: z.string().max(100),
  email: z.string().max(254),
  defaultLocale: locale,
  branding,
});
export const bootstrap = z.strictObject({
  state: z.enum(["READY", "UPDATE_RECOMMENDED"]),
  schemaVersion: z.literal(1),
  configurationRevision: z.int().positive(),
  presentationRevision: z.int().positive().nullable(),
  selection: z.enum(["CURRENT", "PREVIOUS", "DEFAULT"]),
  application: z.strictObject({
    id,
    type: audience,
    platform,
    channel,
    name: z.string().min(1).max(48),
    identifier: z.string().max(180),
  }),
  store: publicStore.omit({ branding: true }).nullable(),
  branding,
  layout,
  localization: z.strictObject({
    defaultLocale: locale,
    selectedLocale: locale,
    supportedLocales: z.array(locale),
  }),
  capabilities: z.strictObject({
    customerAccounts: z.boolean(),
    merchantStores: z.boolean(),
    commercialCatalogue: z.literal(false),
    shoppingCart: z.literal(false),
    checkout: z.literal(false),
    customerChat: z.literal(false),
    pushNotifications: z.literal(false),
  }),
  compatibility: z.strictObject({
    minimumBuild: build,
    latestBuild: build,
    updateRequired: z.literal(false),
    updateRecommended: z.boolean(),
  }),
});
export const login = z.strictObject({
  email: z.email().max(254),
  password: z.string().min(1).max(72),
});
export const registration = accountSchema.strict();
const token = z.string().regex(/^[A-Za-z0-9_-]{43}$/);
export const refresh = z.strictObject({ refreshToken: token });
const date = z.iso.datetime();
export const schemas = {
  Bootstrap: bootstrap,
  Store: publicStore,
  Registered: z.strictObject({ state: z.literal("VERIFICATION_REQUIRED") }),
  Tokens: z.strictObject({
    sessionId: id,
    accessToken: token,
    refreshToken: token,
    tokenType: z.literal("Bearer"),
    accessExpiresAt: date,
    refreshExpiresAt: date,
  }),
  Account: z.strictObject({
    id,
    name: z.string(),
    applicationId: id,
    audience,
    storeId: id.nullable(),
  }),
  Sessions: z.array(
    z.strictObject({
      id,
      current: z.boolean(),
      issuedAt: date,
      rotatedAt: date,
      expiresAt: date,
    }),
  ),
  Stores: z.array(
    z.strictObject({
      id,
      name: z.string(),
      domain: z.string(),
      role: z.string(),
    }),
  ),
  Permissions: z.strictObject({
    storeId: id,
    role: z.string(),
    permissions: z.array(z.string()),
  }),
  Revoked: z.strictObject({ revoked: z.literal(true) }),
  Health: z.strictObject({ available: z.literal(true) }),
};
export const bodies = {
  Login: login,
  Registration: registration,
  Refresh: refresh,
};
export const codes = {
  INVALID_REQUEST: 400,
  INVALID_CREDENTIALS: 401,
  AUTHENTICATION_REQUIRED: 401,
  SESSION_EXPIRED: 401,
  SESSION_REVOKED: 401,
  ACCOUNT_UNAVAILABLE: 403,
  VERIFICATION_REQUIRED: 403,
  MEMBERSHIP_REQUIRED: 403,
  PERMISSION_DENIED: 403,
  NOT_FOUND: 404,
  STORE_UNAVAILABLE: 404,
  APPLICATION_UNAVAILABLE: 404,
  API_DISABLED: 404,
  UPDATE_REQUIRED: 409,
  REGISTRATION_UNAVAILABLE: 409,
  APPLICATION_RETIRED: 410,
  VALIDATION_ERROR: 422,
  CONFIGURATION_UNAVAILABLE: 422,
  RATE_LIMITED: 429,
  INTERNAL_ERROR: 500,
  SERVICE_UNAVAILABLE: 503,
  MAINTENANCE: 503,
} as const;
export type Code = keyof typeof codes;
export const meta = z.strictObject({
  requestId: id,
  apiVersion: z.literal("v1"),
});
export const errorSchema = z.strictObject({
  error: z.strictObject({
    code: z.enum(Object.keys(codes) as [Code, ...Code[]]),
    message: z.string(),
    retryable: z.boolean(),
    fields: z.array(z.string()).optional(),
    minimumBuild: build.optional(),
    latestBuild: build.optional(),
  }),
  meta,
});
export const envelope = (data: z.ZodType) => z.strictObject({ data, meta });
export class ApiError extends Error {
  constructor(
    public code: Code,
    public details: {
      fields?: string[];
      minimumBuild?: number;
      latestBuild?: number;
    } = {},
  ) {
    super(code);
  }
}
export function check(value: unknown, code: Code): asserts value {
  if (!value) throw new ApiError(code);
}
export function parse<S extends z.ZodType>(
  schema: S,
  value: unknown,
): z.output<S> {
  const result = schema.safeParse(value);
  if (!result.success)
    throw new ApiError("VALIDATION_ERROR", {
      fields: result.error.issues.map((i) => i.path.join(".") || "request"),
    });
  return result.data;
}
