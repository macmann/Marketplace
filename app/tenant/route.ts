import { flag } from "@/lib/orders/model";
import { enabled as catalogue } from "@/lib/catalogue/model";
import { panel } from "@/lib/catalogue/page";
import { NextResponse, type NextRequest } from "next/server";

import {
  passwordUser,
  authRateLimit,
  createSession,
  currentUser,
  digest,
} from "../../lib/auth";
import { cookies } from "next/headers";
import { query } from "../../lib/db";
import { manage, resolve } from "../../lib/commerce/stores";
import { config } from "../../lib/commerce/host";
import {
  current,
  updateProfile,
  editMember,
  ensure,
} from "../../lib/commerce/profile";
import { central, invite } from "../../lib/commerce/invitations";
import {
  storesFor,
  language,
  invites,
  storeLink,
} from "../../lib/commerce/portal";
import {
  headers,
  escape as h,
  page,
  preview,
  state,
  select,
  opt,
  sizes,
  appearance,
  settings,
  fields,
  field,
  form,
  hidden,
  button,
  readProfile,
  origin,
  json,
  failure,
  type T,
} from "../../lib/commerce/view";
const deny = (status = 404) =>
  new NextResponse("Unavailable · ဝင်ရောက်၍ မရပါ", { status, headers });
async function team(t: T, id: string, owner: boolean) {
  const roles = ["MANAGER", "STAFF", "FULFILMENT", "VIEWER"];
  const picker = (role: string) =>
    select(
      t("Role", "တာဝန်"),
      "role",
      roles.map((k) => opt(k, state(t, k), role)).join(""),
    );
  const rows = await query(
    "SELECT m.id,u.name,m.role,m.status FROM store_memberships m JOIN users u ON u.id=m.user_id WHERE m.store_id=$1 ORDER BY m.created_at",
    [id],
  );
  let body = `<section><h2>${t("Store team", "ဆိုင်အဖွဲ့")}</h2><p>${t("Owners manage the team. Managers edit the store. Others can view store details.", "ပိုင်ရှင်က အဖွဲ့ကို စီမံနိုင်သည်။ မန်နေဂျာက ဆိုင်ကို ပြင်နိုင်သည်။ ကျန်သူများ ကြည့်နိုင်သည်။")}</p>`;
  for (const r of rows) {
    body += `<div class=line><strong>${h(r.name)}</strong> · ${state(t, r.role)} · ${state(t, r.status)}`;
    if (owner && r.role !== "OWNER" && r.status !== "REVOKED")
      body += form(
        hidden("member", r.id) +
          `<div class=row>${picker(r.role)}${select(t("Status", "အခြေအနေ"), "status", ["ACTIVE", "SUSPENDED", "REVOKED"].map((k) => opt(k, state(t, k), r.status)).join(""))}${button("member", t("Update member", "ပြင်ဆင်ရန်"), true)}</div>`,
      );
    body += "</div>";
  }
  body += "</section>";
  if (owner) {
    const email = field(
      t("Verified account email", "အတည်ပြုပြီး အီးမေးလ်"),
      "email",
      "",
      "email",
    );
    body += `<section><h2>${t("Invite team member", "အဖွဲ့ဝင် ဖိတ်ရန်")}</h2>${form(email + picker("STAFF") + button("invite", t("Send invitation", "ဖိတ်စာ ပို့ရန်")))}${await invites(t, id, false)}</section>
 <section><details><summary>${t("Transfer ownership", "ပိုင်ဆိုင်မှု လွှဲရန်")}</summary><p>${t("When they accept, you become a manager. Other owners keep their roles.", "လက်ခံပြီးလျှင် သင် မန်နေဂျာဖြစ်မည်။ အခြားပိုင်ရှင်များ မပြောင်းလဲပါ။")}</p>
 ${form(email + `<label><input type=checkbox name=confirm required> ${t("I agree to transfer ownership", "ပိုင်ဆိုင်မှု လွှဲရန် သဘောတူပါသည်")}</label>` + button("transfer", t("Invite new owner", "ပိုင်ရှင်အသစ် ဖိတ်ရန်"), true))}</details></section>`;
  }
  return body;
}
export async function GET(req: NextRequest) {
  const store = await resolve(req.headers.get("host") || "");
  if (!store) return deny();
  const t = await language(req, store.locale);
  const [r] = await query(
    "SELECT display_name,description,locale,accent,public_info,brand_revision,logo FROM stores WHERE id=$1 AND status='ACTIVE'",
    [store.id],
  );
  if (!r) return deny();
  const p = current(r);
  if (req.headers.get("x-store-view") !== "/manage")
    return page(
      t,
      (await preview(p, r.logo, store.hostname, t, true, r.brand_revision)) +
        (catalogue() ? panel(store, "/", t("en", "my")) : "") +
        `<a href="/manage">${t("Manage store", "ဆိုင်စီမံရန်")}</a>`,
      "/",
      p.name,
      200,
      r.brand_revision,
    );
  const user = await currentUser();
  if (!user)
    return page(
      t,
      `<section class=compact><h1>${t("Merchant sign in", "ဆိုင်အကောင့်ဝင်ရန်")}</h1>
 ${req.nextUrl.searchParams.has("failed") ? `<p role=alert class=alert>${t("Check your account and store access.", "အကောင့်နှင့် ဆိုင်ဝင်ခွင့် စစ်ပါ။")}</p>` : ""}
 <form method=post action="/manage">${field(t("Email", "အီးမေးလ်"), "email", "", "email")}${field(t("Password", "စကားဝှက်"), "password", "", "password")}<button>${t("Sign in", "ဝင်ရန်")}</button></form></section>`,
      "/",
      p.name,
    );
  const logout = `<form method=post action="/manage"><button name=logout value=1>${t("Sign out", "ထွက်ရန်")}</button></form>`;
  const result = await manage(store, user.id).catch(() => null);
  if (!result)
    return page(
      t,
      t("Access denied", "ဝင်ခွင့်မရှိပါ") + logout,
      "/",
      p.name,
      403,
    );
  const { auth } = result,
    edit = auth.permissions.includes("store.settings.update"),
    members = auth.permissions.includes("store.members.read");
  if (
    flag("POS_LITE") &&
    flag("ORDER_MANAGEMENT") &&
    !req.nextUrl.searchParams.size &&
    ["OWNER", "MANAGER"].includes(auth.role)
  )
    return new Response(null, {
      status: 303,
      headers: { ...headers, Location: "/manage/business" },
    });
  const tab = req.nextUrl.searchParams.get("tab") || "home";
  const labels: Record<string, string> = {
    home: t("Home", "ပင်မ"),
    profile: t("My store", "ကျွန်ုပ်၏ဆိုင်"),
    appearance: t("Appearance", "အသွင်အပြင်"),
    address: t("Store address", "ဆိုင်လိပ်စာ"),
    team: t("Team", "အဖွဲ့"),
    settings: t("Settings", "ဆက်တင်များ"),
  };
  const link = storeLink(store.hostname);
  let body = `<span class=pill>${state(t, auth.role)} · ${state(t, store.status)}</span> ${h(user.name)}
 <h1>${Object.hasOwn(labels, tab) ? labels[tab] : labels.home}</h1><nav>${Object.keys(
   labels,
 )
   .filter(
     (k) =>
       (k !== "team" || members) &&
       (edit || !["appearance", "profile", "settings"].includes(k)),
   )
   .map(
     (k) =>
       `<a aria-current="${tab === k}" href="/manage?tab=${k}">${labels[k]}</a>`,
   )
   .join("")}</nav>
 ${req.nextUrl.searchParams.has("saved") ? `<p role=status class=success>${t("Saved", "သိမ်းပြီးပါပြီ")}</p>` : ""}`;
  if (tab === "team" && members)
    body += await team(t, store.id, auth.role === "OWNER");
  else if (tab === "address")
    body += `<section><a href="/">${h(link)}</a><p>${t("Contact the platform to change a published address. Old addresses remain protected.", "လိပ်စာပြောင်းရန် ပလက်ဖောင်းသို့ ဆက်သွယ်ပါ။ လိပ်စာဟောင်းကို ထိန်းသိမ်းထားပါမည်။")}</p><button data-copy="${h(link)}">${t("Copy link", "ကူးရန်")}</button></section>`;
  else if (["profile", "settings", "appearance"].includes(tab) && edit) {
    const part =
      tab === "appearance"
        ? appearance(t, p)
        : tab === "settings"
          ? settings(t, p)
          : await fields(t, p);
    body += `<form data-async data-editor method=post>${hidden("revision", r.brand_revision)}<section>${part}<div role=alert class=alert hidden></div><p role=status></p>${button("update", t("Save changes", "ပြင်ဆင်ချက် သိမ်းရန်"))} · v${r.brand_revision}</section>${sizes(t)}${await preview(p, r.logo, store.hostname, t)}</form>`;
  } else {
    const missing = [
      !p.category && t("Add a category", "အမျိုးအစား ထည့်ရန်"),
      !r.logo && t("Add a logo", "လိုဂို ထည့်ရန်"),
      !p.description && t("Describe your store", "ဆိုင်အကြောင်း ရေးရန်"),
    ].filter(Boolean);
    body += `<section><h2>${t("Store setup", "ဆိုင်ပြင်ဆင်မှု")} · ${3 - missing.length}/3</h2><p>${missing.join(" · ") || t("Complete", "ပြည့်စုံပါပြီ")}</p>
 <div class=row><a href="/">${t("View store", "ဆိုင်ကြည့်ရန်")}</a><button type=button data-copy="${h(link)}">${t("Copy link", "ကူးရန်")}</button></div><p>${p.locale} · MMK · Asia/Yangon</p></section>${await preview(p, r.logo, store.hostname, t)}`;
  }
  return page(
    t,
    (flag("POS_LITE") && flag("ORDER_MANAGEMENT")
      ? `<section><a href="/manage/business">${t("Sales workspace", "အရောင်းစီမံရန်")}</a></section>`
      : "") +
      (flag("ORDER_MANAGEMENT") &&
      ["OWNER", "MANAGER", "FULFILMENT"].includes(auth.role)
        ? `<section><a href="/manage/orders">${t("Orders", "အော်ဒါများ")}</a></section>`
        : "") +
      (catalogue() && ["OWNER", "MANAGER"].includes(auth.role)
        ? `<section><a href="/manage/products">${t("Products & inventory", "ကုန်ပစ္စည်းများ")}</a></section>`
        : "") +
      body +
      `<footer><a href="${h(central())}/account">${t("Account", "အကောင့်")}</a>${await storesFor(user.id, t)}${logout}</footer>`,
    "/manage",
    p.name,
  );
}
export async function POST(req: NextRequest) {
  if (req.headers.get("x-store-view") !== "/manage" || !config().enabled)
    return deny();
  try {
    origin(req);
  } catch {
    return deny(403);
  }
  const store = await resolve(req.headers.get("host") || "");
  if (!store) return deny();
  const t = await language(req, store.locale);
  const form = await req.formData();
  const v = (key: string) => String(form.get(key) || "");
  const action = v("action");
  if (action) {
    try {
      const user = await currentUser();
      ensure(user);
      const tab = req.nextUrl.searchParams.get("tab") || "";
      if (action === "update") {
        const { auth } = await manage(store, user.id);
        ensure(
          auth.permissions.includes("store.settings.update") &&
            ["profile", "appearance", "settings"].includes(tab),
        );
        const [row] = await query("SELECT * FROM stores WHERE id=$1", [
          store.id,
        ]);
        const p = current(row);
        const data = await readProfile(form);
        const updated =
          tab === "appearance"
            ? {
                ...p,
                primary: data.input.primary,
                secondary: data.input.secondary,
              }
            : tab === "settings"
              ? { ...p, locale: data.input.locale, mall: data.input.mall }
              : {
                  ...data.input,
                  locale: p.locale,
                  primary: p.primary,
                  secondary: p.secondary,
                  mall: p.mall,
                };
        await updateProfile(
          user.id,
          store,
          Number(v("revision")),
          updated,
          tab === "appearance" ? data.image : undefined,
        );
      } else if (action === "member")
        await editMember(user.id, store, v("member"), v("role"), v("status"));
      else if (action === "resend" || action === "revoke")
        await invite(user.id, { store }, { action, id: v("inviteId") });
      else {
        ensure(
          action === "invite" || (action === "transfer" && form.has("confirm")),
        );
        await invite(
          user.id,
          { store },
          {
            action: "invite",
            email: v("email"),
            role: v("role"),
            transfer: action === "transfer",
          },
        );
      }
      return json({ next: "/manage?saved=1&tab=" + encodeURIComponent(tab) });
    } catch (e) {
      return failure(e, t);
    }
  }
  const redirect = new NextResponse(null, {
    status: 303,
    headers: { ...headers, Location: "/manage" },
  });
  if (form.has("logout")) {
    const jar = await cookies(),
      token = jar.get("market_session")?.value;
    if (token)
      await query("DELETE FROM sessions WHERE token_hash=$1", [digest(token)]);
    jar.delete("market_session");
    return redirect;
  }
  const email = String(form.get("email") ?? "")
    .trim()
    .toLowerCase();
  try {
    await authRateLimit(email);
  } catch {
    return deny(429);
  }
  const user = await passwordUser(email, String(form.get("password") ?? ""));
  if (!user || !(await manage(store, user.id).catch(() => null)))
    return page(
      t,
      `<section class=compact><h1>${t("Cannot sign in", "ဝင်၍မရပါ")}</h1><p>${t("Check your account and store access.", "အကောင့်နှင့် ဆိုင်ဝင်ခွင့် စစ်ပါ။")}</p><a href="/manage">${t("Try again", "ပြန်ကြိုးစားပါ")}</a></section>`,
      "/",
      store.display_name,
      403,
    );
  await createSession(user.id);
  return redirect;
}
