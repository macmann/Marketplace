import { studio } from "../studio/service";
import { randomUUID } from "node:crypto";
import type { NextRequest } from "next/server";
import { currentUser, type User, rateLimit } from "../auth";
import { locale } from "../i18n";
import { query } from "../db";
import { administer } from "./stores";
import { config, classify } from "./host";
import { current, ensure, profile } from "./profile";
import {
  start,
  save,
  available,
  decide,
  publish,
  selfEnabled,
} from "./applications";
import { accept, invite, central } from "./invitations";
import {
  escape as h,
  translate,
  type T,
  button,
  field,
  form,
  hidden,
  page,
  preview,
  state,
  select,
  opt,
  sizes,
  appearance,
  settings,
  fields,
  readProfile,
  origin,
  json,
  failure,
} from "./view";

export const language = async (req: NextRequest, fallback?: string) =>
  translate(
    (req.nextUrl.searchParams.get("lang") || fallback || (await locale())) ===
      "my",
  );
export const storeLink = (host: string) => {
  const url = new URL(central());
  url.hostname = host;
  return url.origin;
};
export async function storesFor(actor: string, t: T) {
  const rows = await query(
    `SELECT display_name,hostname FROM stores s JOIN store_memberships m ON m.store_id=s.id JOIN store_domains d ON d.store_id=s.id WHERE m.user_id=$1 AND m.status='ACTIVE' AND s.status='ACTIVE' AND d.active AND d.is_primary AND d.verified_at IS NOT NULL ORDER BY display_name`,
    [actor],
  );
  return rows.length
    ? `<nav>${rows
        .filter((r) => classify(r.hostname).kind === "STOREFRONT")
        .map(
          (r) =>
            `<a href="${h(storeLink(r.hostname))}/manage">${t("Manage", "စီမံရန်")} · ${h(r.display_name)}<br><small>${h(r.hostname)}</small></a>`,
        )
        .join("")}</nav>`
    : "";
}
export async function invites(t: T, id: string, app: boolean) {
  const rows = await query(
    `SELECT id,recipient,role,kind,delivery,status='PENDING' actionable,CASE WHEN status='PENDING' AND expires_at<=now() THEN 'EXPIRED' ELSE status END status FROM merchant_invites WHERE ${app ? "application" : "store_id"}=$1 ORDER BY created_at DESC LIMIT 50`,
    [id],
  );
  return rows
    .map(
      (
        i,
      ) => `<div class=line>${h(i.recipient)} · ${state(t, i.kind === "STAFF" ? i.role : i.kind)} · ${state(t, i.status)} · ${t("Email", "အီးမေးလ်")} ${state(t, i.delivery)}
 ${i.actionable ? form(hidden("inviteId", i.id) + `<div class=row>${button("resend", t("Resend", "ပြန်ပို့ရန်"), true)}${button("revoke", t("Revoke", "ရုပ်သိမ်းရန်"), true)}</div>`) : ""}</div>`,
    )
    .join("");
}
async function wizard(t: T, a: Record<string, unknown>, admin: boolean) {
  const p = profile.parse(a.profile);
  if (!a.revision || a.revision === 1)
    p.locale = t("en", "my") === "my" ? "my" : "en";
  const label = String(a.hostname || "").split(".")[0];
  const steps = [
    t("Business", "လုပ်ငန်း"),
    t("Address", "လိပ်စာ"),
    t("Appearance", "အသွင်အပြင်"),
    t("Review", "ပြန်စစ်ရန်"),
  ];
  return `<form data-wizard data-async method=post novalidate>
 ${hidden("revision", a.revision)}${hidden("step", a.step)}
 <progress style="width:100%;accent-color:#136652" max=4 value="${a.step}"></progress>
 <div class=steps>${steps.map((s, i) => `<button type=button data-step="${i + 1}">${i + 1}. ${s}</button>`).join("")}</div>
 <section>
 <div data-panel=1><h2>${t("Tell us about your business", "လုပ်ငန်းအကြောင်း ဖြည့်ပါ")}</h2>
 ${admin ? field(t("Owner email · private", "ပိုင်ရှင်အီးမေးလ် · သီးသန့်"), "owner", a.owner_email, "email") : `<p>${t("We use your verified account privately to confirm ownership.", "ပိုင်ရှင်အတည်ပြုရန် သင့်အကောင့်ကိုသာ အသုံးပြုပါမည်။")}</p>`}
 ${await fields(t, p)}</div>
 <div data-panel=2 hidden><h2>${t("Choose your store address", "ဆိုင်ဝဘ်လိပ်စာ ရွေးပါ")}</h2>
 <p>${t("Customers will use this address to visit your store. Choose Latin letters, numbers or hyphens. Draft addresses are held for 72 hours after saving.", "ဝယ်သူများ ဤလိပ်စာဖြင့် ဆိုင်သို့လာမည်။ အင်္ဂလိပ်စာလုံး၊ ဂဏန်းနှင့် တုံးတို သုံးပါ။ သိမ်းပြီး ၇၂ နာရီအထိ လိပ်စာကို ထိန်းပေးမည်။")}</p>
 <div class=row>${field(t("Store address", "ဆိုင်ဝဘ်လိပ်စာ"), "label", label)}<strong data-suffix>.${config().root}</strong></div>
 <button type=button data-check>${t("Check availability", "သုံးနိုင်မနိုင် စစ်ရန်")}</button> <span data-result aria-live=polite></span></div>
 <div data-panel=3 hidden><h2>${steps[2]}</h2>${appearance(t, p)}</div>
 <div data-panel=4 hidden><p data-missing hidden class=alert></p><h2>${t("Ready for review?", "စိစစ်ရန် အသင့်ဖြစ်ပြီလား။")}</h2>
 ${settings(t, p)}<p>${t("Check the name, category and address below before submitting. Use the steps above to edit.", "အမည်၊ အမျိုးအစားနှင့် လိပ်စာကို စစ်ပြီး အပေါ်ရှိ အဆင့်များမှ ပြင်နိုင်သည်။")}</p></div>
 </section>
 <div data-preview hidden>${sizes(t)}${await preview(p, a.logo as Buffer, a.hostname as string, t)}</div>
 <div role=alert hidden class=alert></div><p role=status aria-live=polite></p>
 <div class=row><button type=button data-prev>${t("Back", "နောက်သို့")}</button>
 <button name=action value=save class=soft>${t("Save draft", "မူကြမ်းသိမ်းရန်")}</button>
 <button type=button class=primary data-next>${t("Save and continue", "သိမ်းပြီး ဆက်ရန်")}</button>
 ${button("submit", t("Submit for review", "စိစစ်ရန် တင်ပါ"), true)}</div></form>`;
}
async function detail(t: T, id: string, user: User, admin: boolean) {
  const [a] = await query(
    "SELECT * FROM merchant_applications WHERE id=$1 AND ($2 OR applicant=$3)",
    [id, admin, user.id],
  );
  ensure(a);
  const p = profile.parse(a.profile);
  const history = await query(
    `SELECT decision,feedback,r.created_at,revision${admin ? ",internal_note,u.name reviewer_name" : ""} FROM merchant_reviews r JOIN users u ON u.id=r.reviewer WHERE application=$1 ORDER BY r.id DESC`,
    [id],
  );
  const editable =
    ["DRAFT", "CHANGES_REQUESTED"].includes(a.status) &&
    (admin
      ? a.method === "ASSISTED" && !a.applicant
      : a.applicant === user.id && (a.method === "ASSISTED" || selfEnabled()));
  const rev = hidden("revision", a.revision);
  let body = `<span class=pill>${state(t, a.status)}</span><h1>${h(p.name || t("Open a store", "ဆိုင်ဖွင့်ရန်"))}</h1>
 ${history.map((r) => `<p>${state(t, r.decision)} · ${r.created_at.toISOString().slice(0, 10)} · v${r.revision} ${h(r.feedback)}${admin ? " · " + h(r.reviewer_name) + "<br>" + h(r.internal_note) : ""}</p>`).join("")}`;
  if (editable) body += await wizard(t, a, admin);
  else {
    body += `<section>${sizes(t)}${await preview(p, a.logo, a.hostname, t)}${t("Language", "ဘာသာစကား")} · ${p.locale} · ${t("Marketplace interest", "စျေးကွက်တွင် ပါဝင်လိုမှု")} · ${p.mall ? t("Yes", "ရှိ") : t("No", "မရှိ")}</section>`;
    if (!admin)
      body += `<p>${a.store_id ? `<a href="${h(storeLink(a.hostname))}/manage">${t("Manage store", "ဆိုင်စီမံရန်")}</a>` : ["SUBMITTED", "UNDER_REVIEW", "APPROVED"].includes(a.status) ? t("Saved. Check here for review and publication updates.", "သိမ်းပြီးပါပြီ။ စိစစ်မှုနှင့် ထုတ်ပြန်မှု အခြေအနေကို ဤနေရာတွင် ကြည့်ပါ။") : t("Return to your applications for next steps.", "လျှောက်လွှာများသို့ ပြန်သွားပါ။")}</p>`;
  }
  if (admin) {
    if (a.method === "ASSISTED" && a.status !== "DRAFT") {
      body += `<section><h2>${t("Ownership", "ပိုင်ဆိုင်မှု")}</h2>${h(a.owner_email)} · ${a.applicant ? state(t, "ACCEPTED") : state(t, "PENDING")}${await invites(t, id, true)}`;
      if (
        !a.applicant &&
        ["SUBMITTED", "UNDER_REVIEW"].includes(a.status) &&
        !(
          await query(
            "SELECT FROM merchant_invites WHERE application=$1 AND status='PENDING' AND expires_at>now()",
            [id],
          )
        ).length
      )
        body += form(
          button("invite", t("Invite owner", "ပိုင်ရှင်ကို ဖိတ်ရန်"), true),
        );
      body += "</section>";
    }
    if (a.store_id) {
      const [launch] = await query(
        "SELECT s.status,s.catalogue_opt_in IS NOT NULL consent, o.store_id IS NOT NULL configured FROM stores s LEFT JOIN order_settings o ON s.id=o.store_id WHERE s.id=$1",
        [a.store_id],
      );
      body += `<section><h2>${t("Launch checklist", "ဖွင့်ရန်စာရင်း")}</h2><p>${state(t, launch.status)} · ${t("Order settings", "အမှာစာ ဆက်တင်")} ${launch.configured ? "✓" : "—"} · ${t("Marketplace consent", "ဈေးကွက်ခွင့်ပြုချက်")} ${launch.consent ? "✓" : "—"}</p><a href="${h(storeLink(a.hostname))}/manage">${t("Owner settings", "ပိုင်ရှင် ဆက်တင်")}</a>${launch.status === "ACTIVE" ? form(hidden("store", a.store_id) + button("studio", t("Prepare Android preview", "Android အကြိုပြင်ရန်"))) : ""}</section>`;
    }
    if (a.store_id)
      body += `<nav><a href="?store=${a.store_id}">${t("Store details", "ဆိုင်အချက်အလက်")}</a></nav>`;
    if (a.status === "SUBMITTED")
      body += form(
        rev + button("UNDER_REVIEW", t("Begin review", "စတင်စိစစ်ရန်")),
      );
    if (a.status === "UNDER_REVIEW")
      body += form(
        rev +
          field(
            t("Feedback for merchant", "ဆိုင်အတွက် အကြံပြုချက်"),
            "feedback",
          ) +
          field(t("Internal notes · private", "အတွင်းရေးမှတ်ချက်"), "note") +
          `<div class=row>${button("CHANGES_REQUESTED", t("Request changes", "ပြင်ဆင်ခိုင်းရန်"), true)}${button("REJECTED", t("Reject", "ငြင်းပယ်ရန်"), true)}${a.applicant ? button("APPROVED", t("Approve", "အတည်ပြုရန်"), true) : t("Waiting for owner acceptance", "ပိုင်ရှင် လက်ခံရန် စောင့်နေသည်")}</div>`,
      );
    if (a.status === "APPROVED" && !a.store_id)
      body += form(
        rev + button("publish", t("Publish store", "ဆိုင်ဖွင့်ရန်"), true),
      );
  }
  if (
    (a.applicant ?? a.creator) === user.id &&
    ["DRAFT", "SUBMITTED", "UNDER_REVIEW", "CHANGES_REQUESTED"].includes(
      a.status,
    )
  )
    body += `<hr>${form(rev + button("WITHDRAWN", t("Withdraw application", "လျှောက်လွှာ ရုပ်သိမ်းရန်"), true))}`;
  return body;
}
async function directory(
  t: T,
  user: User,
  admin: boolean,
  params: URLSearchParams,
) {
  let body = "";
  const store = admin && params.get("store");
  if (store) {
    const [s] = await query(
      "SELECT s.*,d.hostname FROM stores s LEFT JOIN store_domains d ON d.store_id=s.id AND d.active AND d.is_primary WHERE s.id=$1",
      [store],
    );
    ensure(s);
    const events = await query(
      "SELECT e.action,e.created_at,u.name actor FROM store_events e JOIN users u ON u.id=e.actor_id WHERE store_id=$1 ORDER BY e.created_at DESC LIMIT 50",
      [store],
    );
    return `<h1>${h(s.display_name)}</h1>${state(t, s.status)}${await preview(current(s), s.logo, s.hostname, t)}
 ${["ACTIVE", "SUSPENDED"].includes(s.status) ? form(button(s.status === "ACTIVE" ? "SUSPENDED" : "ACTIVE", s.status === "ACTIVE" ? t("Suspend", "ဆိုင်းငံ့ရန်") : t("Reactivate", "ပြန်ဖွင့်ရန်"), true)) : ""}
 <h2>${t("History", "မှတ်တမ်း")}</h2>${events.map((e) => `<p>${h(e.actor)} · ${h(e.action)} · ${e.created_at.toISOString()}</p>`).join("")}`;
  }
  const list = admin && params.has("stores");
  const q = params.get("q") || "",
    status = params.get("status") || "",
    method = params.get("method") || "",
    offset = Math.max(0, Number(params.get("offset")) || 0);
  if (admin) {
    const [stats] =
      await query(`SELECT (SELECT count(*) FROM stores) total,(SELECT count(*) FROM stores WHERE status='ACTIVE') active,(SELECT count(*) FROM stores WHERE status='SUSPENDED') suspended,
 (SELECT count(*) FROM merchant_applications WHERE status IN ('SUBMITTED','UNDER_REVIEW','CHANGES_REQUESTED')) pending,
 (SELECT count(*) FROM merchant_applications WHERE status='SUBMITTED') review,
 (SELECT count(*) FROM merchant_invites WHERE kind='CLAIM' AND status='PENDING' AND expires_at>now()) invited`);
    const titles = [
      t("Stores", "ဆိုင်များ"),
      state(t, "ACTIVE"),
      state(t, "SUSPENDED"),
      t("Pending applications", "စောင့်ဆိုင်းနေသည်"),
      t("Needs review", "စိစစ်ရန်"),
      t("Owner invitations", "ပိုင်ရှင်ဖိတ်စာများ"),
    ];
    body = `<h1>${t("Merchants", "ဆိုင်များ")}</h1><div class=metrics>${Object.keys(
      stats,
    )
      .map((k, i) => `<div><strong>${stats[k]}</strong>${titles[i]}</div>`)
      .join("")}</div>
 <nav><a href="?">${t("Applications", "လျှောက်လွှာများ")}</a><a href="?stores=1">${t("Stores", "ဆိုင်များ")}</a></nav>`;
  } else
    body = `<h1>${t("My stores", "ကျွန်ုပ်၏ဆိုင်များ")}</h1>${!user.email_verified && !user.phone_verified ? t("Verify your email or phone in Account before submitting.", "မတင်မီ အကောင့်တွင် ဖုန်း သို့မဟုတ် အီးမေးလ် အတည်ပြုပါ။") : ""}${await storesFor(user.id, t)}<p>${t("Resume a draft or check your application here.", "မူကြမ်း ဆက်ဖြည့်ရန် သို့မဟုတ် လျှောက်လွှာ စစ်ရန်။")}</p>`;
  if (!list && (admin || selfEnabled()))
    body += form(
      hidden("key", randomUUID()) +
        button(
          "start",
          admin
            ? t("Prepare a store", "ဆိုင်ပြင်ဆင်ရန်")
            : t("Open a store", "ဆိုင်ဖွင့်ရန်"),
        ),
    );
  if (admin) {
    const filter = (label: string, k: string, keys: string[], v: string) =>
      select(
        label,
        k,
        opt("", t("All", "အားလုံး"), v) +
          keys.map((x) => opt(x, state(t, x), v)).join(""),
      );
    body += `<form class=row>${list ? hidden("stores", "1") : ""}${field(t("Search", "ရှာရန်"), "q", q)}${filter(t("Status", "အခြေအနေ"), "status", list ? ["ACTIVE", "DRAFT", "SUSPENDED", "ARCHIVED"] : ["DRAFT", "SUBMITTED", "UNDER_REVIEW", "CHANGES_REQUESTED", "APPROVED", "REJECTED", "WITHDRAWN"], status)}${list ? "" : filter(t("Method", "နည်းလမ်း"), "method", ["SELF", "ASSISTED"], method)}<button>${t("Filter", "စစ်ထုတ်ရန်")}</button></form>`;
  }
  const rows = list
    ? await query(
        `SELECT s.id,s.display_name name,s.status,d.hostname,s.created_at dt,EXISTS(SELECT FROM store_memberships m WHERE m.store_id=s.id AND m.role='OWNER' AND m.status='ACTIVE') owned FROM stores s LEFT JOIN store_domains d ON d.store_id=s.id AND d.active AND d.is_primary WHERE (s.display_name ILIKE $1 OR d.hostname ILIKE $1) AND ($2='' OR s.status=$2) ORDER BY s.created_at DESC,s.id LIMIT 21 OFFSET $3`,
        ["%" + q + "%", status, offset],
      )
    : await query(
        `SELECT id,profile->>'name' AS name,status,hostname,method,submitted_at dt FROM merchant_applications WHERE ($1 OR applicant=$2) AND (coalesce(profile->>'name','') ILIKE $3 OR id::text ILIKE $3 OR hostname ILIKE $3) AND ($4='' OR status=$4) AND ($5='' OR method=$5) ORDER BY updated_at DESC,id LIMIT 21 OFFSET $6`,
        [admin, user.id, "%" + q + "%", status, method, offset],
      );
  body +=
    "<br><section>" +
    rows
      .slice(0, 20)
      .map(
        (r) =>
          `<div class=line><a href="?${list ? "store" : "id"}=${r.id}">${h(r.name || t("Untitled store", "အမည်မပေးရသေး"))}</a> · ${state(t, r.status)}<br><small>${h(r.hostname)} · ${list ? (r.owned ? t("Owned", "ပိုင်ရှင်ရှိ") : t("No owner", "ပိုင်ရှင်မရှိ")) : state(t, r.method)} · ${r.dt?.toISOString().slice(0, 10) || "—"}</small></div>`,
      )
      .join("") +
    (rows.length ? "" : t("No records yet.", "မှတ်တမ်း မရှိသေးပါ။")) +
    "</section>";
  for (const n of [-20, 20])
    if (n < 0 ? offset > 0 : rows.length > 20) {
      params.set("offset", String(offset + n));
      body += `<a href="?${h(params)}">${n < 0 ? t("Previous", "နောက်သို့") : t("Next", "ရှေ့သို့")}</a> `;
    }
  return body;
}
export async function portal(req: NextRequest, admin: boolean) {
  const t = await language(req),
    params = req.nextUrl.searchParams,
    id = params.get("id"),
    home = admin ? "/admin/merchants" : "/open-store";
  if (
    !config().enabled ||
    classify(req.headers.get("host") || "").kind !== "MARKETPLACE"
  )
    return new Response(null, { status: 404 });
  const user = await currentUser();
  if (!user)
    return page(
      t,
      `<h1>${t("Sign in to continue", "အကောင့်ဝင်ပါ")}</h1><p>${t("Sign in or register in a new tab. Then return here and refresh.", "အခြားစာမျက်နှာတွင် အကောင့်ဝင်ပြီး ဤနေရာသို့ပြန်လာပါ။")}</p><nav><a target=_blank rel=noopener href="/login">${t("Sign in", "ဝင်ရန်")}</a><a target=_blank rel=noopener href="/register">${t("Register", "မှတ်ပုံတင်ရန်")}</a></nav>`,
    );
  if (admin && user.role !== "ADMIN")
    return new Response(null, { status: 403 });
  try {
    if (req.method === "POST") {
      origin(req);
      const f = await req.formData(),
        v = (k: string) => String(f.get(k) || ""),
        action = v("action"),
        revision = Number(v("revision"));
      if (admin && action === "studio") {
        const result = (await studio(user.id, {
          action: "start",
          store: v("store"),
        })) as { id: string };
        return json({ next: "/admin/app-studio#edit/" + result.id });
      }
      if (action === "start")
        return json({
          next: home + "?id=" + (await start(user.id, admin, v("key"))),
        });
      if (!admin && action === "accept") {
        await rateLimit("join:" + user.id, 30, 3600);
        const application = await accept(
          user.id,
          v("secret"),
          f.has("confirm"),
          params.get("join") || "missing",
        );
        return json({
          next: home + "?joined=1" + (application ? "&id=" + application : ""),
        });
      }
      if (
        admin &&
        params.has("store") &&
        ["ACTIVE", "SUSPENDED"].includes(action)
      ) {
        const [s] = await query("SELECT slug FROM stores WHERE id=$1", [
          params.get("store"),
        ]);
        await administer(user.id, {
          action: action as "ACTIVE" | "SUSPENDED",
          slug: s.slug,
        });
        return json({ next: home + "?store=" + params.get("store") });
      }
      ensure(id);
      ensure(/^[0-9a-f-]{36}$/.test(id));
      const next = home + "?id=" + id;
      if (action === "save" || action === "submit") {
        const updated = await save(user.id, id, {
          revision,
          step: Number(v("step")),
          label: v("label"),
          email: v("owner"),
          submit: action === "submit",
          ...(await readProfile(f)),
        });
        return json(action === "save" ? { revision: updated } : { next });
      }
      ensure(admin || action === "WITHDRAWN");
      if (action === "publish") await publish(user.id, id, revision);
      else if (
        action === "invite" ||
        action === "revoke" ||
        action === "resend"
      )
        await invite(
          user.id,
          { application: id },
          action === "invite"
            ? { action, email: "", role: "", transfer: false }
            : { action, id: v("inviteId") },
        );
      else
        await decide(user.id, id, revision, action, v("feedback"), v("note"));
      return json({ next });
    }
    if (id && params.has("check")) {
      ensure(
        (
          await query(
            "SELECT FROM merchant_applications WHERE id=$1 AND ($2 OR applicant=$3)",
            [id, admin, user.id],
          )
        ).length,
      );
      const label = params.get("check")!;
      const ok = await available(label, id).catch(() => false);
      const alt = label.slice(0, 51) + "-shop";
      return json({
        available: ok,
        suggestion:
          !ok && (await available(alt, id).catch(() => false)) ? alt : "",
      });
    }
    if (admin && req.nextUrl.pathname.endsWith("/new")) {
      const drafts = await query(
        "SELECT id,profile->>'name' AS name,step FROM merchant_applications WHERE creator=$1 AND method='ASSISTED' AND status='DRAFT' ORDER BY updated_at DESC LIMIT 10",
        [user.id],
      );
      return page(
        t,
        `<nav><a href="${home}">← ${t("Merchants", "ဆိုင်များ")}</a><a href="/admin/operations">${t("Operations", "လုပ်ငန်းများ")}</a></nav>
 <h1>${t("Launch a merchant", "ဆိုင်အသစ် ဖွင့်ရန်")}</h1>
 <section><h2>01 · ${t("Business & owner", "လုပ်ငန်းနှင့် ပိုင်ရှင်")}</h2><p>${t("Enter the owner’s verified email, reserve a store address and preview the logo and colours. Save each step to resume later.", "ပိုင်ရှင်အီးမေးလ်၊ ဆိုင်လိပ်စာ၊ လိုဂိုနှင့် အရောင်တို့ကို ဖြည့်ပြီး သိမ်းပါ။")}</p>
 ${form(hidden("key", randomUUID()) + button("start", t("Prepare a store", "ဆိုင်ပြင်ဆင်ရန်")))}</section>
 <section><h2>02 · ${t("Review & activate", "စစ်ဆေးပြီး ဖွင့်ရန်")}</h2><p>${t("Confirm ownership, review the storefront and activate it. The owner chooses payment, pickup, guest checkout, Telegram and marketplace participation in Manage.", "ဆိုင်ကို စစ်ဆေးဖွင့်ပြီး စီမံရန်တွင် ပိုင်ရှင်က ငွေပေးချေမှု၊ ပစ္စည်းယူရန်နှင့် ဈေးကွက်ပါဝင်မှု ရွေးပါ။")}</p></section>
 <section><h2>03 · Android</h2><p>${t("Open the activated store, select its template in App Studio, check the package and preview both formats. Give the owner ZaySine Merchant access through their membership.", "ဆိုင်ဖွင့်ပြီး App Studio တွင် ပုံစံရွေး၍ အက်ပ်စစ်ဆေးပါ။")}</p><a href="${home}?stores=1">${t("Continue with an existing store", "ရှိပြီးဆိုင်မှ ဆက်ရန်")}</a></section>
 ${drafts.map((d) => `<p><a href="${home}?id=${d.id}">${t("Resume", "ဆက်ရန်")} · ${h(d.name || "—")} · ${d.step}/4</a></p>`).join("")}`,
        home,
      );
    }
    const body =
      !admin && params.has("join")
        ? await invitationPage(t, user, params.get("join")!)
        : id
          ? await detail(t, id, user, admin)
          : await directory(t, user, admin, params);
    return page(
      t,
      `<nav>${admin ? `<a href="/admin/merchants/new">${t("Launch a merchant", "ဆိုင်အသစ် ဖွင့်ရန်")}</a><a href="/admin/app-studio">App Studio</a>` : ""}<a href="${admin ? "/admin" : "/account"}">← ${admin ? t("Administration", "စီမံခန့်ခွဲမှု") : t("Account", "အကောင့်")}</a><a href="${home}">${t("Overview", "ခြုံငုံကြည့်ရန်")}</a></nav>${params.has("joined") ? `<p class=success>${t("Invitation accepted", "ဖိတ်စာလက်ခံပြီး")}</p>` : ""}${body}`,
      home,
    );
  } catch (e) {
    return req.method === "POST"
      ? failure(e, t)
      : new Response(null, { status: 404 });
  }
}

async function invitationPage(t: T, user: User, id: string) {
  const [i] = await query(
    `SELECT i.kind,i.role,coalesce(s.display_name,a.profile->>'name') name,
 CASE WHEN i.status='PENDING' AND i.expires_at<=now() THEN 'EXPIRED' ELSE i.status END status
 FROM merchant_invites i LEFT JOIN stores s ON s.id=i.store_id LEFT JOIN merchant_applications a ON a.id=i.application
 WHERE i.id=$1 AND i.recipient=lower($2)`,
    [id, user.email],
  );
  if (!i || !user.email_verified)
    return `<section>${t("Sign in with the invited email and verify it in your account.", "ဖိတ်ထားသော အီးမေးလ်ဖြင့် ဝင်ပြီး အကောင့်တွင် အတည်ပြုပါ။")}</section>`;
  const title = `<h1>${h(i.name)}</h1><p>${state(t, i.kind)} · ${state(t, i.role)}</p>`;
  if (i.status !== "PENDING")
    return `<section>${title}${state(t, i.status)} · ${t("Contact the sender if you need another invitation.", "ဖိတ်စာအသစ်အတွက် ပေးပို့သူထံ ဆက်သွယ်ပါ။")}</section>`;
  return `<section>${title}<p>${t("Accept only if you recognize this business.", "သိရှိသော ဆိုင်ဖိတ်စာကိုသာ လက်ခံပါ။")}</p>${form(hidden("secret", "") + `<label><input type=checkbox name=confirm required> ${t("I accept this role", "ဤတာဝန်ကို လက်ခံပါသည်")}</label>` + button("accept", t("Accept invitation", "ဖိတ်စာ လက်ခံရန်"), true))}</section>`;
}
