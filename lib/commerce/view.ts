import { enabled as commercial } from "../catalogue/model";
import { NextResponse, type NextRequest } from "next/server";
import { config } from "./host";
import { ensure, logo, profile, type Profile } from "./profile";
import { query } from "../db";

export const escape = (s: unknown) =>
  String(s ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
export const translate = (my: boolean) => (en: string, burmese: string) =>
  my ? burmese : en;
export type T = ReturnType<typeof translate>;
export function state(t: T, key: string) {
  const labels: Record<string, string> = {
    DRAFT: "မူကြမ်း",
    SUBMITTED: "တင်ပြီး",
    UNDER_REVIEW: "စိစစ်နေသည်",
    CHANGES_REQUESTED: "ပြင်ဆင်ရန်",
    WITHDRAWN: "ရုပ်သိမ်းပြီး",
    REJECTED: "ငြင်းပယ်ပြီး",
    APPROVED: "အတည်ပြုပြီး",
    ACTIVE: "အသုံးပြုနိုင်",
    SUSPENDED: "ဆိုင်းငံ့",
    ARCHIVED: "သိမ်းထားပြီး",
    OWNER: "ပိုင်ရှင်",
    MANAGER: "မန်နေဂျာ",
    STAFF: "ဝန်ထမ်း",
    VIEWER: "ကြည့်ရှုသူ",
    FULFILMENT: "ပို့ဆောင်ရေး",
    ACCEPTED: "လက်ခံပြီး",
    EXPIRED: "သက်တမ်းကုန်",
    REVOKED: "ရုပ်သိမ်းပြီး",
    PENDING: "စောင့်ဆိုင်းနေသည်",
    FAILED: "မပို့နိုင်ပါ",
    SENT: "ပို့ပြီး",
    SELF: "ကိုယ်တိုင်",
    ASSISTED: "အကူအညီဖြင့်",
    TRANSFER: "ပိုင်ဆိုင်မှုလွှဲရန်",
    CLAIM: "ပိုင်ရှင်လက်ခံရန်",
  };
  return escape(t(key.replaceAll("_", " "), labels[key] || key));
}
const styles = `
*{box-sizing:border-box;min-width:0}body{margin:0;background:#f4f6f4;color:#172e29;font:16px/1.65 system-ui,sans-serif;overflow-wrap:anywhere}
:lang(my){line-height:1.95}main{max-width:1080px;margin:auto;padding:20px clamp(14px,4vw,48px) 72px}
h1,h2,h3,p{margin:0 0 16px}h1{font-size:clamp(28px,4vw,42px);line-height:1.35;letter-spacing:-.03em}h2{font-size:22px}
header,nav,.row{display:flex;align-items:center;gap:12px;flex-wrap:wrap}header{justify-content:space-between;margin-bottom:32px;border-bottom:1px solid #d6dfdb;padding-bottom:16px}
header strong{font-size:21px}header strong a{text-decoration:none}a small{font-weight:400}.line strong{font-weight:650}nav{margin:16px 0}a{color:#145944;text-underline-offset:4px}nav a{padding:10px 12px;border-radius:12px;background:white;text-decoration:none}
button,.cta{border:none;cursor:pointer;background:#115742;color:white;display:inline-block;font:inherit;font-weight:600;text-decoration:none;padding:11px 18px;border-radius:12px;min-height:44px}
button:disabled{opacity:.55}.soft,button[type=button]{color:#1b5446;background:#e6f1eb}nav a[aria-current=true]{background:#153f35;color:white}button.primary[type=button]{color:white;background:#115742}button:hover,.cta:hover{filter:brightness(.92)}
section,.sheet{padding:clamp(16px,3vw,32px);border:1px solid #dbe5df;border-radius:22px;background:white;margin-bottom:18px}
.cols,.fields{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:18px;align-items:start}
label{display:block;font-weight:600;margin:0 0 15px}input,textarea,select{display:block;font:inherit;font-weight:400;border-radius:10px;padding:10px;border:1px solid #9aada6;background:white;color:#142c26;width:100%;margin-top:5px}
input[type=checkbox]{display:inline;width:20px;height:20px;vertical-align:middle}input[type=color]{height:58px;cursor:pointer}
small,.hint{color:#536962}small{font-size:14px}.pill{display:inline-block;background:#e3f2ea;color:#184d3e;border-radius:24px;padding:5px 12px;font-size:14px;font-weight:650;margin-bottom:10px}
.line{border-top:1px solid #e0e6e2;padding:16px 0}.line a{font-weight:bold;font-size:18px}.metrics{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-bottom:22px}.metrics div{background:#153f35;color:#e0f3ea;border-radius:16px;padding:18px}.metrics strong{display:block;font-size:28px}
.brand{background:white;border-radius:22px;overflow:hidden;border:1px solid #d8e1de;margin:12px auto 24px;max-width:850px}
.banner{height:clamp(110px,16vw,190px);background:radial-gradient(circle at 85% 130%,transparent 23%,#ffffff26 23% 29%,transparent 29% 35%,#ffffff2c 35% 41%,transparent 41%),var(--primary)}
.bio{padding:0 clamp(16px,4vw,42px) 28px}.mark{width:96px;height:96px;display:grid;place-items:center;margin:-52px 0 18px;background:var(--secondary);border:5px solid white;box-shadow:0 3px 12px #16292218;border-radius:24px;overflow:hidden;font-size:36px;font-weight:700;color:var(--ink,#102a24)}.mark img{width:100%;height:100%;object-fit:contain}
.empty{padding:20px;border-radius:14px;background:#f5f7f6;margin-top:24px}.narrow{max-width:380px}.compact{max-width:570px;margin:auto}
.steps{display:flex;gap:5px;flex-wrap:wrap;margin-bottom:20px}.steps button{font-size:14px;flex:1;padding:10px 6px}.steps button[aria-current=true]{background:#145841;color:white}
[hidden]{display:none!important}.alert{background:#ffeadf;color:#832d10;padding:14px;border-radius:12px;margin:12px 0}.success{background:#dbf4e3;padding:14px;border-radius:12px;margin-bottom:16px}
:focus-visible{outline:3px solid #c47c26;outline-offset:3px}summary{cursor:pointer;padding:12px 0}
@media(max-width:680px){.cols,.fields{grid-template-columns:1fr;gap:0}.metrics{grid-template-columns:1fr 1fr}.steps button{flex:1 1 36%}nav{gap:6px}header{margin-bottom:20px}.row{gap:9px}.row button{max-width:100%}}
`;
export const headers = {
  "Cache-Control": "private, no-store",
  "X-Robots-Tag": "noindex",
  "Referrer-Policy": "no-referrer",
};
export function page(
  t: T,
  body: string,
  home = "/",
  name = "ZaySine",
  status = 200,
  faviconRevision?: number,
) {
  return new NextResponse(
    `<!doctype html><html lang="${t("en", "my")}"><meta charset=utf-8><meta name=viewport content="width=device-width, initial-scale=1"><title>${escape(name)}</title>${faviconRevision !== undefined ? '<link rel="icon" href="/brand/favicon?v=' + faviconRevision + '">' : ""}<style>${styles}</style><script defer src="/merchant.js"></script><main><header><strong><a href="${home}">${escape(name)}</a></strong><a id="language" href="?lang=${t("my", "en")}">${t("မြန်မာ", "English")}</a></header>${body}</main></html>`,
    {
      status,
      headers: { ...headers, "Content-Type": "text/html; charset=utf-8" },
    },
  );
}
export const hidden = (key: string, value: unknown) =>
  `<input type=hidden name="${key}" value="${escape(value)}">`;
export const button = (action: string, text: string, confirm = false) =>
  `<button class="${["WITHDRAWN", "REJECTED", "SUSPENDED", "revoke"].includes(action) ? "soft" : ""}" name="action" value="${action}" ${confirm ? 'data-confirm=""' : ""}>${text}</button>`;
export const field = (
  label: string,
  key: string,
  value: unknown = "",
  type = "text",
) =>
  `<label>${label}<input type="${type}" name="${key}" value="${escape(value)}" maxlength="${["name", "category"].includes(key) ? 100 : key === "label" ? 63 : key === "address" ? 250 : 254}"></label>`;
export const opt = (key: string, text: string, value: unknown) =>
  `<option value="${escape(key)}" ${key === value ? "selected" : ""}>${escape(text)}</option>`;
export const select = (label: string, key: string, options: string) =>
  `<label>${label}<select name="${key}">${options}</select></label>`;
export const form = (body: string) =>
  `<form method=post data-async>${body}<div role=alert hidden class=alert></div></form>`;
export async function preview(
  p: Profile,
  image: Buffer | null,
  host: string,
  t: T,
  live = false,
  revision?: number,
) {
  if (p.township || p.region) {
    const places = await query(
      "SELECT id,name_en,name_my FROM locations WHERE id=ANY($1::text[])",
      [[p.township, p.region]],
    );
    const name = (key: string) => {
      const place = places.find((x) => x.id === key);
      return place ? t(place.name_en, place.name_my) : "";
    };
    p = { ...p, township: name(p.township), region: name(p.region) };
  }
  const rgb = p.secondary.match(/[a-f0-9]{2}/g)!.map((x) => parseInt(x, 16));
  return `<article class=brand style="--primary:${p.primary};--secondary:${p.secondary};--ink:${rgb[0] * 0.299 + rgb[1] * 0.587 + rgb[2] * 0.114 > 145 ? "#122922" : "white"}">
 <div class=banner></div><div class=bio><div class=mark>${image ? `<img alt="" src="${revision !== undefined ? "/brand/logo?v=" + revision : "data:image/webp;base64," + image.toString("base64")}">` : escape(Array.from(p.name)[0] || "✦")}</div>
 <span class=pill>${live ? t("Store open", "ဆိုင်ဖွင့်ထားသည်") : t("Private preview", "သီးသန့် အစမ်းကြည့်ရန်")}</span>
 <h1 data-bind=name>${escape(p.name || t("Your store", "သင့်ဆိုင်"))}</h1><p data-bind=category>${escape(p.category)}</p><p data-bind=description>${escape(p.description)}</p>
 <small data-host>${escape(host)}</small>
 <div class=line>${(["phone", "email", "address", "township", "region"] as const).map((k) => `<div data-bind=${k}>${escape(p[k])}</div>`).join("")}</div>
 ${live && commercial() ? "" : `<div class=empty>${t("No products to show yet.", "လက်ရှိတွင် ပြသရန် ကုန်ပစ္စည်း မရှိသေးပါ။")}</div>`}</div></article>`;
}
export async function fields(t: T, p: Profile) {
  const loc = await query(
    `SELECT l.id,l.kind,l.name_en,l.name_my,d.parent_id region FROM locations l LEFT JOIN locations d ON d.id=l.parent_id WHERE l.kind IN ('REGION','TOWNSHIP') ORDER BY l.name_en`,
  );
  const options = (kind: string, v: string) =>
    opt("", t("Choose", "ရွေးရန်"), v) +
    loc
      .filter((l) => l.kind === kind)
      .map((l) =>
        opt(l.id, t(l.name_en, l.name_my), v).replace(
          "<option ",
          `<option data-region="${escape(l.region)}" `,
        ),
      )
      .join("");
  return `<p class=hint>${t("Customers will see these details. Leave private contacts blank.", "ဤအချက်အလက်များကို ဝယ်သူများ မြင်ရမည်။ ကိုယ်ရေးအချက်အလက်များ မထည့်ပါနှင့်။")}</p>
 <div class=fields>${field(t("Your store name", "ဆိုင်အမည်") + " *", "name", p.name)}${field(t("Business category", "လုပ်ငန်းအမျိုးအစား") + " *", "category", p.category)}</div>
 <label>${t("About your store", "ဆိုင်အကြောင်း")}<textarea maxlength=500 name=description>${escape(p.description)}</textarea></label>
 <div class=fields>${field(t("Public phone", "ဖုန်းနံပါတ်"), "phone", p.phone, "tel")}${field(t("Public email", "ဆိုင်အီးမေးလ်"), "email", p.email, "email")}
 ${select(t("Region", "တိုင်းဒေသကြီး"), "region", options("REGION", p.region))}${select(t("Township", "မြို့နယ်"), "township", options("TOWNSHIP", p.township))}</div>
 ${field(t("Public address", "ဆိုင်လိပ်စာ"), "address", p.address)}`;
}
export function appearance(t: T, p: Profile) {
  return `<label>${t("Store logo · optional", "ဆိုင်လိုဂို · မရှိလည်းရသည်")}<input type=file name=logo accept="image/png,image/jpeg,image/webp"></label>
 <small>PNG, JPEG, WebP · 5 MB</small>
 <label><input type=checkbox name=remove> ${t("Remove logo", "လိုဂို ဖယ်ရန်")}</label>
 <div class=fields>${field(t("Primary colour", "အဓိကအရောင်"), "primary", p.primary, "color")}${field(t("Secondary colour", "ဒုတိယအရောင်"), "secondary", p.secondary, "color")}</div>
 <p class=hint>${t("Choose a dark banner and a light logo background for contrast.", "နောက်ခံအရောင်ရင့်နှင့် လိုဂိုနောက်ခံအရောင်ဖျော့ ရွေးပါ။")}</p>
 <button type=button data-reset>${t("Reset colours", "မူလအရောင်သို့ ပြန်ပြောင်းရန်")}</button>`;
}
export function settings(t: T, p: Profile) {
  return (
    select(
      t("Store language", "ဆိုင်ဘာသာစကား"),
      "locale",
      opt("en", "English", p.locale) + opt("my", "မြန်မာ", p.locale),
    ) +
    `<label><input type=checkbox name=mall ${p.mall ? "checked" : ""}> ${t("I’m interested in showing products on ZaySine too.", "ZaySine တွင်လည်း ကုန်ပစ္စည်းများ ပြသလိုပါသည်။")}</label><p class=hint>${t("Your store has its own website. This preference does not publish products. Native apps will come later.", "သင့်ဆိုင်တွင် ကိုယ်ပိုင်ဝဘ်ဆိုက် ရရှိမည်။ ဤရွေးချယ်မှုဖြင့် ကုန်ပစ္စည်းများ အလိုအလျောက် မတင်ပါ။ အက်ပ်များ နောက်မှရရှိမည်။")}</p>`
  );
}
export function sizes(t: T) {
  return `<div class=row><button type=button data-size=phone>${t("Mobile", "ဖုန်း")}</button><button type=button data-size=wide>${t("Desktop", "ကွန်ပျူတာ")}</button></div>`;
}
export async function readProfile(f: FormData) {
  const file = f.get("logo");
  return {
    input: profile.parse({ ...Object.fromEntries(f), mall: f.has("mall") }),
    image: f.has("remove")
      ? null
      : file instanceof File && file.size
        ? await logo(file)
        : undefined,
  };
}
export function origin(req: NextRequest) {
  ensure(
    Number(req.headers.get("content-length") || 0) <= 6 * 1024 * 1024,
    "logo",
  );
  ensure(
    config().enabled &&
      req.headers.get("origin") ===
        (process.env.COOKIE_SECURE === "false" ? "http://" : "https://") +
          req.headers.get("host"),
  );
}
export const json = (data: object, status = 200) =>
  NextResponse.json(data, { headers, status });
export function failure(e: unknown, t: T) {
  const msg = e instanceof Error ? e.message : "";
  const errors: Record<string, string> = {
    "Address reserved": t(
      "Address taken. Try another ending.",
      "ဤလိပ်စာကို အသုံးပြုပြီးပါပြီ။ အခြားအမည်ရွေးပါ။",
    ),
    address: t(
      "Choose an available address using Latin letters, numbers and hyphens.",
      "အင်္ဂလိပ်အက္ခရာ၊ ဂဏန်းနှင့် တုံးတိုသုံးပြီး လိပ်စာရွေးပါ။",
    ),
    required: t(
      "Enter a store name and category.",
      "ဆိုင်အမည်နှင့် အမျိုးအစား ထည့်ပါ။",
    ),
    verify: t("Verify your account first.", "အကောင့် အတည်ပြုပါ။"),
    phone: t("Check the public phone number.", "ဖုန်းနံပါတ် စစ်ပါ။"),
    email: t("Check the email address.", "အီးမေးလ်လိပ်စာ စစ်ပါ။"),
    region: t(
      "Choose a matching region and township.",
      "သက်ဆိုင်ရာ တိုင်းနှင့်မြို့နယ် ရွေးပါ။",
    ),
    stale: t(
      "This record changed. Reload before continuing.",
      "အချက်အလက် ပြောင်းထားသည်။ စာမျက်နှာ ပြန်ဖွင့်ပါ။",
    ),
    claim: t(
      "Wait for the owner to accept.",
      "ပိုင်ရှင် လက်ခံသည်အထိ စောင့်ပါ။",
    ),
    reason: t(
      "Explain your decision to the merchant.",
      "ဆုံးဖြတ်ချက်အကြောင်း ရေးပါ။",
    ),
    logo: t(
      "Choose a valid PNG, JPEG or WebP up to 5 MB and 16 MP.",
      "၅ MB၊ ၁၆ MP အောက် ပုံရွေးပါ။",
    ),
    expired: t(
      "Invitation expired. Ask for a new one.",
      "ဖိတ်စာသက်တမ်းကုန်ပြီ။ အသစ်တောင်းပါ။",
    ),
    revoked: t("Invitation revoked.", "ဖိတ်စာ ရုပ်သိမ်းပြီးပါပြီ။"),
    recipient: t(
      "Sign in with the invited email.",
      "ဖိတ်ကြားထားသော အီးမေးလ်ဖြင့် ဝင်ပါ။",
    ),
    invalid: t(
      "Invalid or already used invitation.",
      "ဖိတ်စာ မှားနေသည် သို့မဟုတ် သုံးပြီးပါပြီ။",
    ),
    member: t(
      "Already a member. Check the team list.",
      "အဖွဲ့ဝင်ဖြစ်ပြီးပါပြီ။ အဖွဲ့စာရင်း စစ်ပါ။",
    ),
    limit: t("Too many invitations. Try later.", "ခဏနောက် ပြန်ကြိုးစားပါ။"),
    denied: t("Access denied.", "ခွင့်ပြုချက် မရှိပါ။"),
  };
  if ((e as { code?: string })?.code === "23505")
    return json(
      {
        error: t(
          "Already registered or invited. Refresh and check the list.",
          "စာရင်းသွင်းပြီးပါပြီ။ ပြန်စစ်ပါ။",
        ),
      },
      409,
    );
  return json(
    {
      error:
        errors[msg] ||
        t(
          "Could not save. Check the fields and retry.",
          "မသိမ်းနိုင်ပါ။ အချက်အလက် စစ်ပြီး ပြန်ကြိုးစားပါ။",
        ),
    },
    400,
  );
}
