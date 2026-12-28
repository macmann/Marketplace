import type { Design } from "@/lib/studio/design";
export type T = (en: string, my: string) => string;
export type Project = {
  library?: string[];
  id: string;
  app: string | null;
  store: string | null;
  slug: string;
  merchant: string;
  step: number;
  revision: number;
  design: Design;
  published: Design | null;
  base: number;
  history: {
    revision: number;
    created: string;
    template: string;
    design: Design;
  }[];
  share?: string;
  onboarding?: string;
  expires?: string;
};
export type Store = {
  id: string;
  slug: string;
  display_name: string;
  status: string;
  category?: string;
  address?: string;
  owned: boolean;
  app?: string;
  app_status?: string;
  project?: string;
  maintenance: boolean;
  app_name: string;
  draft_name: string;
  template: string;
  dirty: boolean;
  updated: string;
  icon: string;
  color: string;
  revision: number;
  hostname: string;
  latest_build: number;
};
export type Build = {
  id: string;
  app: string;
  status: string;
  name: string;
  version: number;
  provider: string;
  available: number;
  failure: string;
  actor: string;
  merchant: string;
  created: string;
  updated: string;
  outputs: string[];
  version_name: string;
};
export type Data = {
  stores: Store[];
  demos: (Project & { revoked: string; updated: string })[];
  builds: Build[];
  usage: { available: number; bytes: number; month: number; expiring: number };
  settings: {
    checkedAt: string;
    signing: string;
    source: boolean;
    storageReady: boolean;
    github: boolean;
    ready: boolean;
    provider: string;
    storage: string;
    limit: number;
    concurrency: number;
    cooldown: number;
    fixture: boolean;
    apkDays: number;
    aabDays: number;
  };
};
export const title = (s: string) =>
  s ? s.charAt(0).toUpperCase() + s.split(".")[0].slice(1) : "—";
export const date = (s: string) =>
  new Date(s).toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
export const size = (n: number) => (n / 1048576).toFixed(1) + " MB";
export const active = (s: string) =>
  ["QUEUED", "RUNNING", "VERIFYING", "UPLOADING", "CANCEL_REQUESTED"].includes(
    s,
  );
export function label(s: string, t: T) {
  const labels: Record<string, string> = {
    EPHEMERAL_DEVELOPMENT: t("Temporary development key", "ယာယီစမ်းသပ်လက်မှတ်"),
    PERSISTENT_DEVELOPMENT: t(
      "Stable development key",
      "တည်မြဲသော စမ်းသပ်လက်မှတ်",
    ),
    MERCHANT_PREVIEW: t("Merchant preview key", "ဆိုင်နမူနာလက်မှတ်"),
    UNAVAILABLE: t("Unavailable", "မရနိုင်ပါ"),
    ACTIVE: t("Active", "အသုံးပြုနေသည်"),
    DRAFT: t("Draft", "မူကြမ်း"),
    SUCCEEDED: t("Ready", "အဆင်သင့်"),
    FAILED: t("Failed", "မအောင်မြင်ပါ"),
    QUEUED: t("Queued", "စောင့်ဆိုင်းနေသည်"),
    RUNNING: t("Building", "တည်ဆောက်နေသည်"),
    CANCELLED: t("Cancelled", "ပယ်ဖျက်ပြီး"),
    CANCEL_REQUESTED: t("Cancelling", "ပယ်ဖျက်နေသည်"),
    VERIFYING: t("Verifying", "စစ်ဆေးနေသည်"),
    UPLOADING: t("Uploading", "တင်နေသည်"),
    SUSPENDED: t("Suspended", "ဆိုင်းငံ့ထားသည်"),
    ARCHIVED: t("Archived", "သိမ်းထားပြီး"),
  };
  return labels[s] || s;
}
export const palettes = [
  "#9d315f",
  "#125b88",
  "#725136",
  "#167458",
  "#553691",
  "#143c42",
];
export const tints = [
  "#fff5f5",
  "#e6f4ff",
  "#f9f2e7",
  "#edf9f1",
  "#f5efff",
  "#e3f6f5",
];
export const desc = (t: T) => [
  t("Fashion · Editorial cover, round categories", "ဖက်ရှင် · မျက်နှာဖုံးကြီး"),
  t("Electronics · Search and product lists", "အီလက်ထရွန်းနစ် · ရှာဖွေရန်"),
  t(
    "Beauty · Spacious, image-led collections",
    "အလှအပ · ပုံများဖြင့် စုစည်းထားမှု",
  ),
  t("Groceries · Offers and quick browsing", "ကုန်စုံ · အထူးဈေးနှုန်းများ"),
];
export async function call(body: object, android = false, file?: File) {
  let form;
  if (file) {
    form = new FormData();
    form.append("file", file);
    form.append("command", JSON.stringify(body));
  }
  const r = await fetch("/api/admin/" + (android ? "android" : "studio"), {
    method: "POST",
    headers: form ? {} : { "content-type": "application/json" },
    body: form ?? JSON.stringify(body),
  });
  if (!r.ok)
    throw Error(
      r.status === 403
        ? "denied"
        : ((await r.json().catch(() => ({}))).error ?? "invalid"),
    );
  if (r.headers.has("content-disposition")) {
    const url = URL.createObjectURL(await r.blob()),
      a = document.createElement("a");
    a.href = url;
    a.download = r.headers.get("content-disposition")!.split('"')[1];
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 20000);
    return;
  }
  if (r.headers.get("content-type")?.startsWith("image/"))
    return URL.createObjectURL(await r.blob());
  return r.json();
}
