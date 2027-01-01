import { z } from "zod";
import { currentUser } from "../auth";
import { escape as h } from "../commerce/view";
import { report, tracking } from "./analytics";
import type { NextRequest } from "next/server";
type Data = Awaited<ReturnType<typeof report>>;
const fmt = (n: unknown) =>
  Number(n || 0).toLocaleString("en-US", { maximumFractionDigits: 1 });
const pct = (n: number, total: number) =>
  total ? fmt((n * 100) / total) + "%" : "—";
export function csvCell(v: unknown) {
  const text = String(v ?? "").replace(/[\r\n\t]/g, " ");
  return (
    '"' +
    (/^\s*[=@+\-]/.test(text) ? "'" : "") +
    text.replaceAll('"', '""') +
    '"'
  );
}
export function csv(d: Data) {
  const fields = [
    "source",
    "orders",
    "gross",
    "paid",
    "fulfilled",
    "cancelled",
    "cancelled_value",
    "refunded",
    "completed",
    "identified",
    "guest",
    "first_purchase",
  ];
  return [
    ["from", "to", "timezone", ...fields],
    ...d.channels.map((c) => [d.from, d.to, d.tz, ...fields.map((k) => c[k])]),
  ]
    .map((r) => r.map(csvCell).join(","))
    .join("\r\n");
}
const css = `*{box-sizing:border-box}body{margin:0;color:#153f42;background:#f6f5ee;font:15px/1.6 system-ui,sans-serif}main{max-width:1220px;margin:auto;padding:28px 4vw}a{color:inherit;text-decoration:none;font-weight:650}nav,form,.row{display:flex;align-items:center;gap:12px;flex-wrap:wrap}nav{justify-content:space-between}h1{font-size:clamp(28px,4vw,48px);letter-spacing:-.03em;margin:20px 0 8px}h2{font-size:19px;margin:0 0 14px}small,aside{color:#536766}aside{margin-block:14px}button,input,select,.button{font:inherit;background:white;color:inherit;padding:9px 13px;border:1px solid #d5dad6;border-radius:12px}button,.button{background:#ffcb69;cursor:pointer;border:none}form{margin:20px 0}article,section{background:white;border:1px solid #e3e5db;border-radius:20px;padding:22px;min-width:0;margin-bottom:16px}.pair{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px}.summary{display:grid;grid-template-columns:repeat(4,1fr);background:#14494b;color:white;gap:16px}.summary b{display:block;color:#ffcf74;font-size:clamp(20px,2.4vw,32px);overflow-wrap:anywhere}.row{justify-content:space-between;border-bottom:1px solid #edf1ed;padding:6px 0}.track{background:#eff3ef;height:9px;border-radius:8px;overflow:hidden;margin:5px 0 14px}.track i{display:block;background:#238378;height:100%}.track:nth-child(4n) i{background:#db843d}.scroll{overflow:auto}table{border-collapse:collapse;width:100%;text-align:left}th,td{padding:9px 13px 9px 0;border-bottom:1px solid #e9ece8;white-space:nowrap}th{color:#526d68;font-size:13px}.series{height:104px;display:flex;gap:2px;align-items:end;border-bottom:1px solid #c8d6d1}.series i{background:#287b72;flex:1;min-width:1px;border-radius:4px 4px 0 0}.series i:hover{background:#df963e}.jump{margin:15px 0;color:#216b65}.warning{background:#fff0d6;padding:12px;border-radius:12px}html[lang=my] body{line-height:1.9} @media(max-width:720px){.pair{display:block}.summary{grid-template-columns:1fr 1fr}section,article{padding:16px}form label{width:100%}input{width:100%}main{padding:16px}}`;
export function render(d: Data, my: boolean, url: URL) {
  const t = (en: string, mm: string) => (my ? mm : en);
  const shop = !!d.store;
  const sum = (key: string, rows = d.channels) =>
    rows.reduce((n, r) => n + Number(r[key] || 0), 0);
  const count = (key: string) => d.shops.filter((s) => s[key]).length;
  const n = sum("orders"),
    market = d.channels.find((r) => r.source === "market");
  const metric = (label: string, v: unknown) =>
    `<div class="row"><span>${h(label)}</span><b>${h(v)}</b></div>`;
  const metrics = (rows: Record<string, unknown>) =>
    Object.entries(rows)
      .map(([k, v]) => metric(k, fmt(v)))
      .join("");
  const bars = (pairs: [string, number][]) => {
    const max = Math.max(1, ...pairs.map((r) => r[1]));
    return pairs
      .map(
        ([label, value]) =>
          metric(label, fmt(value)) +
          `<div class="track"><i style="width:${(100 * value) / max}%"></i></div>`,
      )
      .join("");
  };
  const trend = (field: string) => {
    const rows = d.trend,
      max = Math.max(1, ...rows.map((r) => Number(r[field])));
    if (!rows.some((r) => r[field] != null))
      return t("No snapshots yet", "မှတ်တမ်းမရှိသေးပါ");
    return (
      '<div class="series">' +
      rows
        .map(
          (r) =>
            `<i title="${h(r.day)} · ${h(r[field] ?? "—")}" style="height:${r[field] == null ? 0 : Math.max(1, (100 * Number(r[field])) / max)}%"></i>`,
        )
        .join("") +
      '</div><div class="row"><small>' +
      d.from +
      "</small><small>" +
      d.to +
      "</small></div>"
    );
  };
  const table = (head: string[], rows: unknown[][]) =>
    '<div class="scroll"><table><thead><tr>' +
    head.map((c) => "<th>" + h(c) + "</th>").join("") +
    "</tr></thead><tbody>" +
    rows
      .map(
        (r) =>
          "<tr>" + r.map((v) => "<td>" + h(v) + "</td>").join("") + "</tr>",
      )
      .join("") +
    "</tbody></table></div>";
  const link = (key: string, value: string) => {
    const u = new URL(url);
    u.searchParams.set(key, value);
    return h(u.pathname + u.search);
  };
  const kinds: Record<string, string> = {
    market: t("Marketplace", "ဈေးကွက်"),
    web: t("Website", "ဝဘ်ဆိုက်"),
    app: "Android",
    ios: "iOS",
    ...Object.fromEntries(
      d.channels
        .filter((c) => c.source.startsWith("social/"))
        .map((c) => [
          c.source,
          t("Staff · ", "ဝန်ထမ်း · ") + c.source.slice(7),
        ]),
    ),
    pos: "POS Lite",
  };
  const labels: Record<string, string> = {
    product: t("Product views", "ပစ္စည်းကြည့်မှု"),
    profile: t("Shop visits", "ဆိုင်ကြည့်မှု"),
    search: t("Searches", "ရှာဖွေမှု"),
    add: t("Added to cart", "ဈေးခြင်းသို့ထည့်မှု"),
    review: t("Checkout reviews", "အော်ဒါစစ်မှု"),
    shop_review: t("Shop reviews at checkout", "ဆိုင်အလိုက် အော်ဒါစစ်မှု"),
    empty_mm: t("Burmese / mixed", "မြန်မာစာ"),
    empty_price: t("Numeric", "ဂဏန်း"),
    empty_other: t("Other searches", "အခြား"),
  };
  const traffic = (kind: string) =>
    Number(d.traffic.find((r) => r.kind === kind)?.n || 0);
  const attention = d.shops.filter(
    (r) => !+r.published || !r.updated || !r.active30 || +r.waiting,
  );
  const cohorts = [...new Set(d.shops.map((r) => r.cohort as string))]
    .sort()
    .reverse()
    .map((c) => {
      const a = d.shops.filter((s) => s.cohort === c);
      return [
        c,
        a.length,
        a.filter((s) => +s.published).length,
        a.filter((s) => s.first_market).length,
        pct(a.filter((s) => s.active30).length, a.length),
      ];
    });
  const available = sum("available", d.shops),
    published = sum("published", d.shops);
  const started = d.since
    ? new Date(d.since).toLocaleDateString("en-CA", { timeZone: d.tz })
    : null;
  const header = t("Business overview", "လုပ်ငန်းအခြေအနေ");
  return `<!doctype html><html lang="${my ? "my" : "en"}"><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>ZaySine · ${header}</title><style>${css}</style><main>
 <nav><a href="${shop ? "/manage/orders" : "/admin/market"}">← ZaySine / ${h(d.store || "Marketplace")}</a><a href="${link("lang", my ? "en" : "my")}">${my ? "English" : "မြန်မာ"}</a></nav>
 <h1>${header}</h1><small>${d.from} — ${d.to} · ${h(d.tz)} · MMK</small>
 <form><input type=hidden name=lang value="${my ? "my" : "en"}"><select aria-label="Range" name=range>${[["today", t("Today", "ယနေ့")], ["yesterday", t("Yesterday", "မနေ့က")], ...["7", "30", "90"].map((n) => [n, t("Last " + n + " days", n + " ရက်")]), ["custom", t("Custom dates", "ရက်ရွေးရန်")]].map(([k, v]) => `<option value="${k}" ${k === d.range ? "selected" : ""}>${v}</option>`).join("")}</select><label>${t("From", "မှ")} <input type=date name=from value="${d.from}"></label><label>${t("To", "အထိ")} <input type=date name=to value="${d.to}"></label><button>${t("Apply", "ပြရန်")}</button><a href="${link("format", "csv")}">↓ CSV</a></form>
 <div class="row jump"><a href="#sources">${t("Channels", "လမ်းကြောင်း")}</a><a href="#demand">${t("Demand", "ဝယ်လိုအား")}</a><a href="#supply">${t("Catalogue", "ကုန်ပစ္စည်း")}</a>${shop ? "" : '<a href="#activation">' + t("Activation", "ဆိုင်တိုးတက်မှု") + '</a><a href="#attention">' + t("Follow up", "ဆက်သွယ်ရန်") + "</a>"}</div>
 <section class="summary">${[
   [t("Merchant orders", "အော်ဒါများ"), fmt(n)],
   [t("Placed value", "အော်ဒါတန်ဖိုး"), fmt(sum("gross"))],
   [t("Payments confirmed", "ငွေလက်ခံပြီး"), fmt(sum("paid"))],
   [t("Marketplace share", "ဈေးကွက်အချိုး"), pct(+market?.orders || 0, n)],
 ]
   .map(([label, v]) => "<div>" + label + "<b>" + v + "</b></div>")
   .join("")}</section>
 <aside>${t("Orders placed in range, measured at current status. Gross value is merchant order value, not platform revenue. Source indicates attribution only.", "ရွေးထားသောရက်အတွင်း အော်ဒါများ၏ လက်ရှိအခြေအနေ။ စုစုပေါင်းတန်ဖိုးမှာ ဆိုင်၏အော်ဒါတန်ဖိုး ဖြစ်သည်။")}</aside>
 ${!n ? '<p class="warning">' + t("No orders in this range", "အော်ဒါမရှိပါ") + "</p>" : ""}
 <div class="pair"><article><h2>${t("Orders over time", "နေ့အလိုက်အော်ဒါ")}</h2>${trend("orders")}</article><article><h2>${t("Confirmed payments by channel", "ငွေလက်ခံရရှိမှု")}</h2>${bars(d.channels.map((c) => [kinds[c.source] || c.source, Number(c.paid)]))}</article></div>
 <section id="sources"><h2>${t("Channel comparison", "လမ်းကြောင်းအလိုက်")}</h2>
 ${table(
   my
     ? [
         "လမ်းကြောင်း",
         "အော်ဒါ",
         "တန်ဖိုး",
         "ငွေရ",
         "ပို့ပြီး",
         "ပယ်ဖျက်",
         "ပြန်အမ်း",
         "အကောင့်",
         "ဧည့်သည်",
         "ပထမဆုံး",
       ]
     : [
         "Channel",
         "Orders",
         "Placed",
         "Confirmed",
         "Fulfilled",
         "Cancelled %",
         "Refunded",
         "Account",
         "Guest",
         "First purchase",
       ],
   Object.entries(kinds).map(([k, label]) => {
     const r = d.channels.find((row) => row.source === k);
     return r
       ? [
           label,
           fmt(r.orders),
           fmt(r.gross),
           fmt(r.paid),
           fmt(r.fulfilled),
           pct(+r.cancelled, +r.orders),
           fmt(r.refunded),
           r.identified,
           r.guest,
           r.first_purchase,
         ]
       : [label, ["ios"].includes(k) ? t("Future", "နောက်ပိုင်း") : 0];
   }),
 )}
 <small>${t("First purchases count authenticated order records only. Guests are orders, not unique people.", "ပထမဆုံးဝယ်ယူမှုမှာ အကောင့်ဖြင့် မှာယူမှုများသာ ဖြစ်ပါသည်။")}</small></section>
 <div class="pair"><article><h2>${t("Order reconciliation", "အော်ဒါစာရင်း")}</h2>${metrics({ [t("Fulfilled value", "ပို့ပြီးတန်ဖိုး")]: sum("fulfilled"), [t("Cancelled orders", "ပယ်ဖျက်အော်ဒါ")]: sum("cancelled"), [t("Cancelled value", "ပယ်ဖျက်တန်ဖိုး")]: sum("cancelled_value"), [t("Refunded value", "ပြန်အမ်းငွေ")]: sum("refunded"), [t("Completed orders", "ပြီးစီးသောအော်ဒါ")]: sum("completed"), [t("Average order", "ပျမ်းမျှအော်ဒါ")]: n ? sum("gross") / n : 0 })}</article>
 <article><h2>${t("Marketplace contribution", "ဈေးကွက်ရလဒ်")}</h2>${metrics({ [t("Marketplace orders", "ဈေးကွက်အော်ဒါ")]: market?.orders, [t("Checkouts with orders", "ဝယ်ယူမှု")]: d.parents, [t("Average placed per checkout", "ပျမ်းမျှဝယ်ယူမှု")]: d.mean, ...(shop ? {} : { [t("All shops placed", "အပြည့်အဝအောင်မြင်မှု")]: d.successful, [t("Shops receiving orders", "အော်ဒါရဆိုင်")]: market?.merchants }) })}${shop ? "" : metric(t("Orders per participating shop", "ဆိုင်အလိုက်အော်ဒါ"), count("participating") ? fmt(Number(market?.orders || 0) / count("participating")) : "—")}</article></div>
 <section id="demand"><h2>${t("Discovery and checkout", "ရှာဖွေမှုနှင့် ဝယ်ယူမှု")}</h2>
 <aside>${!tracking() ? t("Tracking disabled", "မှတ်တမ်းပိတ်ထားသည်") : !started ? t("No recorded events yet", "မှတ်တမ်းမရှိသေးပါ") : t("Events measured since ", "စတင်မှတ်တမ်းတင်သည့်နေ့ ") + started + (d.from < started ? t(" · partial history", " · မှတ်တမ်းမပြည့်စုံပါ") : "")}</aside>
 ${started ? bars([...(shop ? ["profile", "product", "add", "shop_review"] : ["search", "profile", "product", "add", "review"]).map((k) => [labels[k], traffic(k)] as [string, number]), [t("Marketplace orders placed", "ဈေးကွက်အော်ဒါ"), Number(market?.orders || 0)]]) : ""}
 <small>${t("Event counts, not a unique-visitor conversion rate.", "ဖြစ်ရပ်အရေအတွက်")}</small>
 ${!shop && started ? "<h3>" + t("No exact results", "ရလဒ်မရှိသော ရှာဖွေမှု") + "</h3>" + metrics(Object.fromEntries(["empty_mm", "empty_price", "empty_other"].map((k) => [labels[k], traffic(k)]))) : ""}</section>
 <div id="supply" class="pair"><article><h2>${t("Catalogue now", "လက်ရှိပစ္စည်းများ")}</h2>
 ${metrics({ [t("All products", "စုစုပေါင်း")]: sum("products", d.shops), [t("Eligible", "ဈေးကွက်တင်နိုင်")]: sum("eligible", d.shops), [t("Available", "ရရှိနိုင်")]: available, [t("Sold out", "ကုန်ပြီ")]: published - available, [t("Added in range", "အသစ်")]: d.additions, [t("Published in range", "ထုတ်ပြန်")]: d.published, [t("Withdrawals observed", "ရုပ်သိမ်း")]: d.withdrawn, [t("Variants moved", "လက်ကျန်ပြောင်းလဲ")]: d.changed })}
 ${metric(
   t("Products per active shop", "ဆိုင်အလိုက်ပစ္စည်း"),
   count("enabled")
     ? fmt(
         sum(
           "products",
           d.shops.filter((r) => r.enabled),
         ) / count("enabled"),
       )
     : "—",
 )}</article>
 <article><h2>${t("Available products by day", "ရနိုင်သည့်ပစ္စည်း")}</h2>${trend("available")}<h3>${t("Top eligible categories", "အမျိုးအစားများ")}</h3>${bars(d.categories.map((c) => [my ? c.name_my : c.name_en, +c.n]))}</article></div>
 <aside>${t("Observations begin", "မှတ်တမ်းအစ")} ${new Date(d.installed).toLocaleDateString("en-CA", { timeZone: d.tz })} · ${t("Gaps indicate missing snapshots.", "ကွက်လပ်များမှာ မှတ်တမ်းမရှိပါ။")}</aside>
 ${
   shop
     ? ""
     : `<div class="pair" id="activation"><article><h2>${t("Merchant acquisition", "ဆိုင်အသစ်များ")}</h2>${trend("merchants")}${metrics({ [t("Total shops", "ဆိုင်အားလုံး")]: d.shops.length, [t("Onboarded in range", "အသစ်")]: count("onboarded"), [t("Participating", "ဈေးကွက်ပါဝင်")]: count("participating"), [t("First order", "ပထမအော်ဒါ")]: count("new_buyer"), [t("First marketplace order", "ဈေးကွက်ပထမအော်ဒါ")]: count("new_market"), [t("Catalogue activity · 30d", "ပစ္စည်းပြင်ဆင်မှု")]: count("updated") })}</article>
 <article><h2>${t("Activation milestones", "ဆိုင်တိုးတက်မှု")}</h2>${bars([
   [t("Storefront enabled", "ဆိုင်ဖွင့်"), count("storefront")],
   [t("First publication", "ပထမအကြိမ် တင်ပြီး"), count("first_publish")],
   [t("Published", "တင်ပြီး"), d.shops.filter((r) => +r.published > 0).length],
   [
     t("Five published", "ငါးခုတင်ပြီး"),
     d.shops.filter((r) => r.five || +r.published >= 5).length,
   ],
   [
     t("Available now", "ရနိုင်သည်"),
     d.shops.filter((r) => +r.available > 0).length,
   ],
   [t("Ever available · observed", "ရနိုင်ခဲ့"), count("stocked")],
   [t("Participation observed", "ပါဝင်ခဲ့"), count("joined")],
   [t("Direct order", "တိုက်ရိုက်အော်ဒါ"), count("first_direct")],
   [t("Marketplace order", "ဈေးကွက်အော်ဒါ"), count("first_market")],
   [t("Completed order", "ပြီးစီးအော်ဒါ"), count("first_complete")],
 ])}</article></div>
 <section><h2>${t("Cohorts by onboarding month", "ဆိုင်ဖွင့်လအလိုက်")}</h2>${table(my ? ["လ", "ဆိုင်", "တင်ပြီး", "ဈေးကွက်အော်ဒါ", "ရက် ၃၀"] : ["Month", "Shops", "Published now", "Marketplace orders received", "Active 30d"], cohorts)}</section>
 <section id="attention"><h2>${t("Shops to follow up", "ဆက်သွယ်ရန်ဆိုင်များ")}</h2>${metrics({ [t("Active 7d", "၇ ရက်")]: count("active7"), [t("Active 30d", "၃၀ ရက်")]: count("active30"), [t("Inactive 30d", "မလှုပ်ရှားသည့်ဆိုင်")]: d.shops.length - count("active30") })}
 ${table(
   my
     ? [
         "ဆိုင်",
         "ထုတ်ပြန်",
         "ရက် ၃၀ ပြင်ဆင်",
         "ရက် ၃၀ အသုံးပြု",
         "စောင့်ဆိုင်း",
       ]
     : ["Shop", "Published", "Edited 30d", "Active 30d", "Needs action"],
   attention
     .slice(0, 50)
     .map((r) => [
       r.name,
       +r.published,
       r.updated ? "✓" : "—",
       r.active30 ? "✓" : "—",
       +r.waiting,
     ]),
 )}</section>
 <section><h2>${t("Top shops by placed value", "ဆိုင်အလိုက်တန်ဖိုး")}</h2>${bars(
   d.shops
     .filter((r) => Number(r.gross) > 0)
     .slice(0, 10)
     .map((r) => [r.name, +r.gross]),
 )}</section>`
 }
 </main></html>`;
}
export async function dashboard(req: NextRequest, platform: boolean) {
  const headers = {
    "Cache-Control": "private, no-store",
    "X-Robots-Tag": "noindex, nofollow",
    "X-Content-Type-Options": "nosniff",
  };
  const user = await currentUser();
  if (!user) return new Response("Sign in required", { status: 403, headers });
  const params = req.nextUrl.searchParams;
  try {
    const data = await report(
      user.id,
      req.headers.get("host") || "",
      platform,
      params,
    );
    if (params.get("format") === "csv" && data.channels.length > 5000)
      return new Response("Select a smaller export range", {
        status: 422,
        headers,
      });
    if (params.get("format") === "csv")
      return new Response(csv(data), {
        headers: {
          ...headers,
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": "attachment; filename=channels.csv",
        },
      });
    return new Response(
      render(data, params.get("lang") === "my", req.nextUrl),
      { headers: { ...headers, "Content-Type": "text/html; charset=utf-8" } },
    );
  } catch (e) {
    const denied = e instanceof Error && e.message === "denied",
      bad =
        e instanceof z.ZodError ||
        (e instanceof Error && e.message === "dates");
    return new Response(
      denied
        ? "Access denied"
        : bad
          ? "Invalid reporting range"
          : "Report unavailable. Retry after 10 seconds or choose a shorter range.",
      {
        status: denied ? 403 : bad ? 400 : 503,
        headers: denied || bad ? headers : { ...headers, "Retry-After": "10" },
      },
    );
  }
}
