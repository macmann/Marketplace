(() => {
  "use strict";
  const $ = (s) => document.querySelector(s),
    main = $("main"),
    dialog = $("dialog"),
    uid = () => crypto.randomUUID(),
    path = location.pathname.split("/").pop(),
    params = new URLSearchParams(location.search);
  const my =
      (localStorage.getItem("shop-language") ||
        document.documentElement.lang) === "my",
    t = (a, b) => (my ? b : a);
  document.documentElement.lang = my ? "my" : "en";
  const h = (x) =>
      String(x ?? "").replace(/[&<>"']/g, (c) => "&#" + c.charCodeAt(0) + ";"),
    num = (n) => Number(n || 0).toLocaleString("en-US"),
    money = (n) => (n == null ? "—" : num(n) + t(" MMK", " ကျပ်"));
  const b = (act, label, cl = "") =>
    `<button type="button" class="${cl}" data-a="${h(act)}">${h(label)}</button>`;
  const link = (page, label, cl = "btn") =>
    `<a class="${cl}" href="/manage/${h(page)}">${h(label)}</a>`;
  const input = (k, title, val = "", type = "text") =>
    `<label>${h(title)}<input name="${k}" type="${type}" value="${h(val)}" ${type === "number" ? 'min="0" inputmode="numeric"' : ""}></label>`;
  const tick = (k, title, on = false) =>
    `<label><input type=checkbox name="${k}" ${on ? "checked" : ""}>${h(title)}</label>`;
  const sel = (k, title, list, current) =>
    `<label>${h(title)}<select name="${k}">${list
      .map((v) => {
        let [id, name] = Array.isArray(v) ? v : [v, v];
        return `<option value="${h(id)}" ${id === current ? "selected" : ""}>${h(name)}</option>`;
      })
      .join("")}</select></label>`;
  const fields = (...a) => `<div class="pair">${a.join("")}</div>`,
    row = (left, right) =>
      `<div class="line"><span>${left}</span><strong>${right}</strong></div>`,
    box = (title, body) => `<section><h2>${h(title)}</h2>${body}</section>`;
  const el = (k) => $('[name="' + k + '"]'),
    value = (k) => el(k)?.value.trim() || "",
    n = (k) => Number(value(k)),
    on = (k) => !!el(k)?.checked;
  let ctx,
    notice,
    busy = false,
    handlers = {},
    searchTimer,
    period,
    activeKey;
  const can = (k) => ctx.capabilities.includes(k);
  const error = (code) =>
    ({
      stock: t("Check stock and quantity", "လက်ကျန် စစ်ပါ"),
      changed: t(
        "Price changed. Remove and add the item again.",
        "ဈေးပြောင်းထားသည်။ ပြန်ထည့်ပါ",
      ),
      denied: t(
        "Access changed. Sign in again.",
        "ခွင့်ပြုချက်ပြောင်းပါပြီ။ ပြန်ဝင်ပါ",
      ),
      conflict: t(
        "Updated elsewhere. Refresh before continuing.",
        "ပြန်တင်ပြီး စစ်ပါ",
      ),
      tender: t("Cash received is too low", "လက်ခံငွေ မလုံလောက်ပါ"),
      confirm: t("Confirm collection first", "ငွေရရှိမှု အတည်ပြုပါ"),
      address: t(
        "Enter phone, township and address",
        "ဖုန်း၊ မြို့နယ်နှင့် လိပ်စာ ဖြည့်ပါ",
      ),
      limit: t(
        "Check remaining units, refund or file size",
        "အရေအတွက်နှင့် ပြန်အမ်းငွေ စစ်ပါ",
      ),
      offline: t(
        "Offline · reconnect and retry",
        "အင်တာနက် ပြန်ချိတ်ပြီး ထပ်စမ်းပါ",
      ),
      reason: t("Add a reason for this change", "အကြောင်းပြချက် ထည့်ပါ"),
      phone: t("Check phone number", "ဖုန်းနံပါတ် စစ်ပါ"),
      missing: t("Record unavailable", "မှတ်တမ်းမရှိပါ"),
      unavailable: t(
        "Connection uncertain. Retry the same operation.",
        "ပြန်ချိတ်ပြီး လုပ်ဆောင်ချက်ကို ထပ်စမ်းပါ",
      ),
    })[code] || t("Check the entered details", "ထည့်ထားသောအချက်များ စစ်ပါ");
  function tell(msg) {
    clearTimeout(notice);
    const dest = dialog.open ? $("#warning") : $("#toast");
    dest.textContent = msg;
    notice = setTimeout(() => (dest.textContent = ""), 5600);
  }
  function modal(title, body) {
    dialog.innerHTML = `<div class=row><h2>${h(title)}</h2>${b("dismiss", t("Close", "ပိတ်"), "plain")}</div><div class=accent role=alert id=warning></div>${body}`;
    dialog.showModal();
  }
  const network = () =>
    ($("#network").textContent = navigator.onLine
      ? ""
      : t(
          "Offline · edits only. Reconnect before saving.",
          "လိုင်းမရှိပါ။ သိမ်းရန် ပြန်ချိတ်ပါ။",
        ));
  window.onoffline = window.ononline = network;
  network();
  async function api(action, data = {}, key = uid()) {
    if (!navigator.onLine) throw Error("offline");
    const r = await fetch("/api/v1/business", {
      method: "POST",
      headers: { "Content-Type": "application/json", "Idempotency-Key": key },
      body: JSON.stringify({ ...data, action }),
    });
    if (r.status === 403) {
      $("#network").innerHTML = `<a href="/manage">${error("denied")}</a>`;
    }
    if (data.export && r.ok) {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(await r.blob());
      a.download = "business.csv";
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      return;
    }
    const json = await r.json();
    if (!r.ok) throw Error(json.error.code);
    return json.data;
  }
  const labels = {
    business: t("Today", "ယနေ့"),
    sales: t("Quick Sale", "အမြန်ရောင်း"),
    "new-order": t("New Order", "အော်ဒါအသစ်"),
    orders: t("Orders", "အော်ဒါများ"),
    products: t("Products", "ပစ္စည်းများ"),
    inventory: t("Inventory", "လက်ကျန်"),
    customers: t("Customers", "ဖောက်သည်များ"),
    expenses: t("Expenses", "အသုံးစရိတ်"),
    cash: t("Cash book", "ငွေစာရင်း"),
    reports: t("Reports", "အစီရင်ခံစာ"),
    staff: t("Staff", "ဝန်ထမ်း"),
    receipt: t("Receipt", "ပြေစာ"),
  };
  const empty = `<p class=muted>${t("Nothing recorded yet", "မှတ်တမ်းမရှိသေးပါ")}</p>`;
  const date = (k) =>
    input(
      k,
      k === "from" ? t("From", "မှ") : t("To", "အထိ"),
      period[k],
      "date",
    );
  const amount = (k, title, v = "") => input(k, title, v, "number");
  const reason = () => input("reason", t("Reason", "အကြောင်းပြချက်"));
  const save = t("Save", "သိမ်းရန်"),
    confirmPay = t("I received the payment", "ငွေလက်ခံပြီးပါပြီ"),
    qty = t("Quantity", "အရေအတွက်");
  const method = (custom = true) =>
    sel(
      "method",
      t("Payment", "ငွေပေးချေမှု"),
      ctx.methods
        .filter((m) => custom || !m.id.startsWith("custom:"))
        .map((m) => [m.id, m.id === "cash" ? t("Cash", "ငွေသား") : m.name]),
    );
  function range() {
    return `<div class=flex>${sel(
      "range",
      t("Period", "ကာလ"),
      [
        ["today", labels.business],
        ["yesterday", t("Yesterday", "မနေ့က")],
        ["7", t("Last 7 days", "၇ ရက်")],
        ["30", t("Last 30 days", "၃၀ ရက်")],
        ["month", t("This month", "ယခုလ")],
        ["custom", t("Custom", "စိတ်ကြိုက်")],
      ],
      period.kind,
    )}${period.kind === "custom" ? date("from") + date("to") + b("range", t("Apply", "ကြည့်ရန်")) : ""}</div>`;
  }
  const shift = (days) =>
    new Date(Date.parse(ctx.today) - days * 86400000)
      .toISOString()
      .slice(0, 10);
  function dates(k) {
    period = {
      kind: k,
      from:
        k === "custom"
          ? value("from") || period.from
          : k === "month"
            ? ctx.today.slice(0, 8) + "01"
            : shift(k === "yesterday" ? 1 : Number(k) - 1 || 0),
      to:
        k === "custom"
          ? value("to") || period.to
          : k === "yesterday"
            ? shift(1)
            : ctx.today,
    };
    return render();
  }
  const span = () => ({ from: period.from, to: period.to });
  const tile = (label, value, href) =>
    `<a class=tile ${href ? 'href="/manage/' + href + '"' : ""}><small>${h(label)}</small><b>${h(value)}</b></a>`;
  const entries = (list, key, field, units = false) =>
    list
      .map((r) => row(h(r[key]), units ? num(r[field]) : money(r[field])))
      .join("") || empty;
  const recent = (list) =>
    list
      .map((r) =>
        row(
          h(r.ref) +
            `<small>${h(r.detail || r.source)} · ${h(r.state)}</small>`,
          r.owned === false && !can("return")
            ? money(r.total)
            : link("receipt?id=" + r.id, money(r.total), "plain"),
        ),
      )
      .join("") || empty;
  async function lookup() {
    const rs = await api("transactions", {
      page: searchPage,
      q: value("reference"),
    });
    $("#matches").innerHTML =
      recent(rs.slice(0, 20)) + pager(searchPage, rs.length);
  }
  async function dashboard() {
    const full = path === "reports";
    const actions = can("sale")
      ? `<section class="hero row"><div id="headline"><small>${h(ctx.seller)}</small><h1>${t("Ready to sell", "အရောင်းစတင်ပါ")}</h1></div><div class="flex">${link("sales", "＋ " + labels.sales, "btn warm")}${link("new-order", labels["new-order"])}</div></section>`
      : "";
    main.innerHTML = `<div class=row><h1>${full ? labels.reports : t("Your business", "သင့်လုပ်ငန်း")}</h1>${can("report") ? range() : ""}</div>${actions}<div class=flex>${can("products") ? link("products/new", t("＋ Add product", "ပစ္စည်းထည့်ရန်")) + link("inventory", labels.inventory) + link("imports", t("Assisted import", "ပစ္စည်းတင်ရန်")) : ""}${can("fulfil") ? link("orders", labels.orders) : ""}${full && can("export") ? b("csv", "↓ CSV", "primary") : ""}${full && can("cost") ? link("insights", t("Channel analytics", "အရောင်းလမ်းကြောင်း")) : ""}</div><br><div id="stats"></div>`;
    if (!full && ctx.stores.length > 1)
      main.insertAdjacentHTML(
        "beforeend",
        box(
          t("Switch store", "ဆိုင်ပြောင်းရန်"),
          ctx.stores
            .map(
              (s) =>
                `<a class=btn href="${location.protocol}//${h(s.hostname)}${location.port ? ":" + location.port : ""}/manage/business">${h(s.display_name)}</a>`,
            )
            .join(""),
        ),
      );
    if (can("transactions") && !full) {
      main.insertAdjacentHTML(
        "beforeend",
        box(
          t("Find receipt", "ပြေစာရှာရန်"),
          input("reference", t("Receipt reference", "ပြေစာနံပါတ်")) +
            b("lookup", t("Search", "ရှာရန်")) +
            "<div id=matches></div>",
        ),
      );
      if (!can("report")) await lookup();
    }
    if (!can("report")) return;
    const r = await api("report", span()),
      d = r.totals,
      e = r.estimate;
    if ($("#headline"))
      $("#headline").innerHTML =
        `<small>${t("Completed sales · MMK", "ပြီးစီးရောင်းအား · ကျပ်")}</small><strong class=big>${num(d.sales)}</strong>${num(d.completed)} ${t("completed", "ပြီးစီး")} · ${num(d.placed)} ${t("orders received", "အော်ဒါရရှိ")}`;
    const profit = e
      ? box(
          t("Estimated gross profit", "ခန့်မှန်း အကြမ်းအမြတ်"),
          `<b class=big>${money(e.profit)}</b><p class=note>${e.known} / ${e.sold} ${t("units have recorded costs. Unknown costs excluded.", "ခုအတွက် ကုန်ကျငွေရှိသည်။ မသိသောအရာများ မပါပါ။")}</p>` +
            row(t("Known costs", "သိရှိသော ကုန်ကျငွေ"), money(e.costs)) +
            row(
              t("Estimated after expenses", "အသုံးစရိတ်နုတ်ပြီး ခန့်မှန်း"),
              money(e.operating),
            ),
        )
      : "";
    const todo = can("fulfil")
      ? box(
          t("Needs attention · now", "ယခု စစ်ရန်"),
          [
            ["pending", t("Confirm orders", "အတည်ပြုရန်")],
            ["review", t("Verify payments", "ငွေစစ်ရန်"), "submitted"],
            ["dispatch", t("Awaiting dispatch", "ပို့ရန်"), "preparing"],
            ["low", t("Low stock", "လက်ကျန်နည်း")],
            ["sold", t("Sold out", "ကုန်ပြီ")],
          ]
            .map(([k, l, f]) =>
              row(
                link(
                  ["low", "sold"].includes(k)
                    ? "inventory?filter=" + k
                    : "orders?filter=" + (f || k),
                  l,
                  "plain",
                ),
                num(d[k]) + " →",
              ),
            )
            .join(""),
        )
      : "";
    $("#stats").innerHTML =
      `<div class=tiles>${tile(t("Cash & transfers received", "လက်ခံငွေ"), num(d.collected))}${tile(t("Outstanding now", "ရရန်ရှိ"), num(d.outstanding))}${tile(t("Open COD", "ပို့ပြီး ငွေယူရန်"), num(d.cod))}${tile(labels.expenses, num(d.expenses), can("expense") ? "expenses" : "")}</div><div class="pair wide"><div>${
        full
          ? box(
              t("Sales · MMK", "ရောင်းအား"),
              [
                ["placed", t("Orders", "အော်ဒါ")],
                ["completed", t("Completed", "ပြီးစီး")],
                ["sales", t("Completed value", "ပြီးစီးရောင်းအား")],
                ["net", t("Net merchandise", "အသားတင်ရောင်းအား")],
                ["delivery", t("Delivery", "ပို့ဆောင်ခ")],
                ["discounts", t("Discounts", "လျှော့ငွေ")],
                ["refunded", t("Money refunded", "ပြန်အမ်းငွေ")],
              ]
                .map(([k, l]) => row(l, num(d[k])))
                .join(""),
            )
          : todo
      }${profit}${full ? box(t("Best sellers · units", "ရောင်းရဆုံး"), r.products.map((p) => row(h(p.name) + " " + h(p.label) + " × " + p.units, money(p.net))).join("") || empty) + box(t("By category", "အမျိုးအစား"), entries(r.categories, "category", "net")) + box(labels.expenses, entries(r.expenses, "category", "amount")) : ""}</div><div>${full ? box(t("Placed value by channel", "အော်ဒါလမ်းကြောင်း"), entries(r.channels, "channel", "gross")) + box(t("Payments received", "ငွေလက်ခံမှု"), entries(r.payments, "method", "collected")) + box(t("Placed value by operator", "ဝန်ထမ်းအလိုက်"), entries(r.staff, "operator", "gross")) + box(t("Inventory movements · units", "လက်ကျန်ပြောင်းလဲမှု"), entries(r.movements, "kind", "units", true)) : ""}${can("receipt") ? box(t("Recent transactions", "လတ်တလော အရောင်း"), recent(r.recent)) : ""}</div></div>`;
  }

  let items = [],
    found = [],
    searchPage = 0,
    searchId = 0,
    customer,
    saveTimer,
    queue = Promise.resolve(),
    pending = false;
  const mode = path === "sales" ? "sale" : "order",
    pos = mode === "sale";
  const editor = () => $("#sale");
  const photo = async (k) => {
    const f = el(k)?.files[0];
    if (!f) return;
    const img = await createImageBitmap(f),
      canvas = document.createElement("canvas"),
      ratio = Math.min(1, 640 / Math.max(img.width, img.height));
    canvas.width = img.width * ratio;
    canvas.height = img.height * ratio;
    canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
    img.close();
    return canvas.toDataURL("image/webp", 0.66);
  };
  const formData = () =>
    Object.fromEntries(
      [...editor().querySelectorAll("[name]")].map((e) => [
        e.name,
        e.type === "checkbox" ? e.checked : e.value,
      ]),
    );
  function persist() {
    clearTimeout(saveTimer);
    if (!editor() || pending || !navigator.onLine) return queue;
    const body = JSON.stringify({
      items,
      customer,
      fields: formData(),
      key: activeKey,
    });
    queue = queue.catch(() => {}).then(() => api("draft", { mode, body }));
    return queue;
  }
  function schedule() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(
      () => persist().catch(() => tell(error("offline"))),
      350,
    );
  }
  function itemDiscount(i) {
    return i.discount
      ? i.discount.kind === "fixed"
        ? i.discount.value
        : Math.floor(
            ((i.override ?? i.price) * i.quantity * i.discount.value) / 100,
          )
      : 0;
  }
  const lineTotal = (i) =>
    (i.override ?? i.price) * i.quantity - itemDiscount(i);
  const discountFields = (d = {}) =>
    fields(
      sel(
        "kind",
        t("Discount", "လျှော့ဈေး"),
        [
          ["fixed", "MMK"],
          ["percent", "%"],
        ],
        d.kind,
      ),
      amount("off", t("Value", "တန်ဖိုး"), d.value),
    );
  const discount = () =>
    n("off") ? { kind: value("kind"), value: n("off") } : undefined;
  function totals() {
    const sub = items.reduce((a, i) => a + lineTotal(i), 0);
    const total =
      sub -
      (value("kind") === "percent"
        ? Math.floor((sub * n("off")) / 100)
        : n("off")) +
      (value("delivery") === "delivery" ? n("fee") : 0);
    const cash = value("method") === "cash" && on("paid");
    $("#cash").classList.toggle("hide", !cash);
    $("#total").textContent = money(total);
    $("#balance").textContent = cash
      ? money((value("tender") ? n("tender") : total) - total)
      : "";
    $("#commit").disabled =
      !items.length ||
      total <= 0 ||
      (pos && !on("paid")) ||
      (cash && value("tender") !== "" && n("tender") < total);
    $("#jump").textContent =
      t("Basket", "ခြင်း") + " · " + items.length + "   " + money(total);
    return total;
  }
  function basket() {
    $("#lines").innerHTML =
      items
        .map(
          (i, j) =>
            `<div class=line><div class=grow><b>${h(i.name)}</b><small>${h(i.label)} · ${money(i.override ?? i.price)}</small>${b("minus:" + j, "−")} ${i.quantity} ${b("plus:" + j, "+")} ${b("remove:" + j, "×", "danger")}</div><div>${money(lineTotal(i))}${can("discount") ? b("change:" + j, t("Edit", "ပြင်"), "plain") : ""}</div></div>`,
        )
        .join("") ||
      `<p class=muted>${t("Choose a product or add an unlisted item.", "ပစ္စည်းရွေးပါ သို့မဟုတ် အသစ်ထည့်ပါ။")}</p>`;
    totals();
  }
  async function search() {
    const seq = ++searchId,
      page = searchPage;
    const rs = await api("search", {
      q: value("q"),
      category: value("category"),
      sort: value("sort"),
      page,
    });
    if (seq !== searchId) return;
    found = rs.slice(0, 20);
    $("#results").innerHTML =
      `<div class=cards>${found.map((i, j) => `<button class=product data-a="add:${j}" ${!i.live ? "disabled" : ""}><img alt="" loading=lazy src="/api/v1/business?asset=${i.asset}"><span>${h(i.name)}<small>${h(i.label)} ${i.tracked ? "· " + i.available : ""}</small><b>${i.live ? money(i.price) : t("Sold out", "ကုန်ပြီ")}</b></span></button>`).join("") || empty}</div>${pager(page, rs.length)}`;
  }
  const pager = (page, count) =>
    `<div class=row>${page ? b("prev", "←") : ""}${count > 20 ? b("next", "→") : ""}</div>`;
  const customerFields = (r = {}) =>
    input("name", t("Customer name", "ဖောက်သည်အမည်"), r.name) +
    input("phone", t("Phone", "ဖုန်း"), r.phone, "tel") +
    input("town", t("Township", "မြို့နယ်"), r.town) +
    input("address", t("Address", "လိပ်စာ"), r.address) +
    input("memo", t("Private customer notes", "သီးသန့်မှတ်စု"), r.notes);
  const sources = [
    "Facebook",
    "Messenger",
    "TikTok",
    "Telegram",
    "Viber",
    "WhatsApp",
    "Telephone",
    "Walk-in",
    "Other",
  ];
  async function salePage() {
    const recovered = (await api("draft", { mode })).body;
    const cache = recovered ? JSON.parse(recovered) : null;
    items = cache?.items || [];
    activeKey = cache?.key || uid();
    customer = cache?.customer;
    main.innerHTML = `<div class=row><h1>${labels[path]}</h1>${b("clear", t("Start over", "အသစ်စရန်"), "plain")}</div>${cache ? "<p class=note>" + t("Draft restored · check details before confirming", "သိမ်းထားသော အရောင်းကို ပြန်စစ်ပါ") + "</p>" : ""}<div class=board><section id=picker><div class=row><h2>${labels.products}</h2>${b("manual", t("＋ Manual item", "＋ ကိုယ်တိုင်ထည့်ရန်"), "warm")}</div>${input("q", t("Search by name or SKU", "အမည် သို့ SKU ရှာရန်"))}${fields(
      sel("category", t("Category", "အမျိုးအစား"), [
        ["", t("All", "အားလုံး")],
        ...ctx.categories.map((c) => [c.id, my ? c.name_my : c.name_en]),
      ]),
      sel("sort", t("Show", "အစဉ်"), [
        ["name", t("By name", "အမည်")],
        ["frequent", t("Frequent", "ရောင်းရဆုံး")],
        ["recent", t("Recently sold", "လတ်တလော")],
      ]),
    )}<div id=results></div>${can("cost") ? b("costs", t("Edit private costs", "အရင်းဈေးပြင်ရန်"), "full") : ""}</section>
 <section class=sticky id=sale><h2>${t("Basket", "ဈေးခြင်း")}</h2><div class=basket id=lines></div>
 ${pos ? "" : sel("source", t("Order source", "အော်ဒါရင်းမြစ်"), sources)}
 <details ${pos ? "" : "open"}><summary>${t("Customer", "ဖောက်သည်")}</summary><div id=chosen></div>${b("choose", t("Find customer", "ဖောက်သည်ရှာရန်"))}<div id=person>${customerFields()}</div></details>
 ${
   pos
     ? ""
     : sel("delivery", t("Handover", "ပို့ဆောင်မှု"), [
         ["delivery", t("Delivery", "ပို့ပေးမည်")],
         ["pickup", t("Pickup", "လာယူမည်")],
       ]) + amount("fee", t("Delivery fee", "ပို့ခ"), 0)
 }
 <details><summary>${t("Notes & adjustments", "မှတ်စုနှင့် လျှော့ဈေး")}</summary>${can("discount") ? discountFields() + reason() : ""}${input("notes", t("Internal note", "သီးသန့်မှတ်စု"))}${input("message", t("Receipt note", "ပြေစာမှတ်စု"))}</details>
 <hr>${row(t("Total", "စုစုပေါင်း"), "<b class=big id=total></b>")}${method()}${pos || can("payment") ? tick("paid", confirmPay) : "<p>" + t("Awaiting payment", "ငွေမရသေးပါ") + "</p>"}<div id=cash>${amount("tender", t("Cash received · blank for exact", "လက်ခံငွေ · အတိအကျဆိုလျှင် ချန်ထားပါ"))}${row(t("Change", "ပြန်အမ်းရန်"), "<b id=balance></b>")}</div>
 <button id=commit data-a=commit class="primary full">${pos ? t("Complete sale", "ရောင်းရန်") : t("Create order", "အော်ဒါတင်ရန်")}</button>${b("keep", t("Save draft", "မူကြမ်းသိမ်းရန်"), "full plain")}</section></div><button id=jump class="primary jump" data-a=jump></button>`;
    for (const [k, v] of Object.entries(cache?.fields || {})) {
      const x = el(k);
      if (x) x.type === "checkbox" ? (x.checked = v) : (x.value = v);
    }
    selected();
    basket();
    new IntersectionObserver(([entry]) =>
      $("#jump")?.classList.toggle("hide", entry.isIntersecting),
    ).observe(editor());
    await search();
  }
  function selected() {
    $("#chosen").innerHTML = customer
      ? row(h(customer.name), b("unlink", "×"))
      : "";
    $("#person").classList.toggle("hide", !!customer);
  }
  function manual() {
    modal(
      t("Unlisted item", "စာရင်းမရှိပစ္စည်း"),
      input("item", t("Item name", "ပစ္စည်းအမည်")) +
        input("label", t("Variant", "အမျိုးအစားခွဲ")) +
        fields(
          amount("price", t("Unit price", "ဈေးနှုန်း")),
          amount("quantity", qty, 1),
        ) +
        (can("cost")
          ? amount("cost", t("Unit cost · private", "အရင်းဈေး"))
          : "") +
        input("private", t("Private note", "သီးသန့်မှတ်စု")) +
        input("photo", t("Photo · optional", "ပုံ"), "", "file") +
        b("manualSave", t("Add to basket", "ခြင်းထဲထည့်ရန်"), "primary full"),
    );
  }
  async function commit() {
    const paid = on("paid"),
      cash = value("method") === "cash",
      pickup = value("delivery") === "pickup";
    const data = {
      lines: items.map((i) =>
        i.variant
          ? {
              variant: i.variant,
              quantity: i.quantity,
              expected: i.price,
              override: i.override,
              discount: i.discount,
            }
          : i,
      ),
      method: value("method"),
      confirmed: paid,
      tender: paid && cash && value("tender") ? n("tender") : undefined,
      discount: discount(),
      reason: value("reason"),
      notes: value("notes"),
      message: value("message"),
      contact: customer?.id,
    };
    if (!customer && value("name")) data.customer = personData();
    if (!pos)
      Object.assign(data, {
        detail: value("source"),
        pickup,
        fee: pickup ? 0 : n("fee"),
      });
    await persist();
    pending = true;
    const k = "pending." + ctx.scope + "." + mode;
    sessionStorage.setItem(k, activeKey);
    try {
      const r = await api(mode, data, activeKey);
      sessionStorage.removeItem(k);
      location.replace("/manage/receipt?id=" + r.id);
    } catch (e) {
      if (
        !["unavailable", "offline", "Failed to fetch", "denied"].includes(
          e.message,
        )
      ) {
        sessionStorage.removeItem(k);
      }
      throw e;
    } finally {
      pending = false;
    }
  }
  const personData = () => ({
    name: value("name"),
    phone: value("phone"),
    address: value("address"),
    town: value("town"),
    notes: value("memo"),
  });

  let people = [],
    contactEdit,
    expenses = [],
    expense,
    book,
    team = [],
    receipt,
    choices = [],
    returnLine = 0;
  async function contacts(selecting = false) {
    const rs = await api("contacts", { q: value("who"), page: searchPage });
    people = rs.slice(0, 20);
    $("#people").innerHTML =
      people
        .map((p, i) =>
          row(
            `<b>${h(p.name)}</b><small>${h(p.phone)} · ${h(p.town)}</small>`,
            b(
              (selecting ? "pick" : "customer") + ":" + i,
              selecting ? t("Select", "ရွေးရန်") : t("History", "မှတ်တမ်း"),
            ),
          ),
        )
        .join("") + pager(searchPage, rs.length) || empty;
  }
  const finder = () =>
    input("who", t("Search name or phone", "အမည် သို့ ဖုန်း")) +
    "<div id=people></div>";
  function editContact(r = {}) {
    contactEdit = r;
    modal(
      labels.customers,
      customerFields(r) +
        b("saveContact", save, "primary full") +
        (r.id ? b("archive", t("Archive", "သိမ်းဆည်းရန်"), "danger full") : ""),
    );
  }
  async function customerHistory(i) {
    const p = await api("customer", { id: people[i].id });
    contactEdit = p;
    modal(
      p.name,
      `<p>${h(p.phone)}<br>${h(p.address)} · ${h(p.town)}</p><p class=note>${h(p.notes)}</p>` +
        row(t("Completed", "ပြီးစီး"), p.purchases) +
        row(t("Open orders", "အော်ဒါကျန်"), p.outstanding) +
        row(
          t("Last order", "နောက်ဆုံးအော်ဒါ"),
          p.last ? h(p.last.slice(0, 10)) : "—",
        ) +
        b("editContact", t("Edit customer", "ပြင်ရန်")) +
        box(t("Purchase history", "ဝယ်ယူမှတ်တမ်း"), recent(p.orders)),
    );
  }
  async function expenseList() {
    main.innerHTML = `<div class=row><h1>${labels.expenses}</h1>${b("addExpense", t("＋ Add expense", "စရိတ်ထည့်ရန်"), "primary")}</div>${range()}<div id=expenseList></div>`;
    const rs = await api("expenses", { ...span(), page: searchPage });
    expenses = rs.slice(0, 20);
    $("#expenseList").innerHTML =
      expenses
        .map((e, i) =>
          box(
            e.category,
            row(
              h(e.day) + " · " + h(e.method),
              e.void ? t("Voided", "ပယ်ဖျက်") : money(e.amount),
            ) +
              h(e.description) +
              b("expense:" + i, t("Details", "အသေးစိတ်"), "plain"),
          ),
        )
        .join("") + pager(searchPage, rs.length);
  }
  function expenseForm(e = {}) {
    expense = e;
    modal(
      t("Expense", "ကုန်ကျစရိတ်"),
      input("day", t("Date", "ရက်စွဲ"), e.day || ctx.today, "date") +
        fields(amount("amount", t("Amount", "ငွေ"), e.amount), method(false)) +
        input("category", t("Category", "အမျိုးအစား"), e.category) +
        `<div class=flex>${[t("Delivery", "ပို့ခ"), t("Packaging", "ထုပ်ပိုး"), t("Advertising", "ကြော်ငြာ"), t("Transport", "သယ်ယူ")].map((c) => b("category:" + c, c)).join("")}</div>` +
        input("description", t("Description", "အကြောင်းအရာ"), e.description) +
        input("proof", t("Private receipt", "သီးသန့်ပြေစာ"), "", "file") +
        (e.photo ? `<img width=120 alt="" src="${h(e.photo)}">` : "") +
        (e.id ? reason() + b("audit", t("Corrections", "ပြင်ဆင်မှု")) : "") +
        (e.void
          ? ""
          : b("saveExpense", save, "primary full") +
            (e.id
              ? b("void", t("Void expense", "ပယ်ဖျက်ရန်"), "danger full")
              : "")),
    );
    if (e.method) el("method").value = e.method;
  }
  function expected() {
    const exp = book.net + n("opening");
    $("#expected").textContent = money(exp);
    $("#difference").textContent = value("counted")
      ? money(n("counted") - exp)
      : "—";
    return exp;
  }
  async function cashPage(day = ctx.today) {
    book = await api("cash", { day });
    const last = book.history[0];
    main.innerHTML = `<div class=row><h1>${labels.cash}</h1>${input("day", t("Date", "ရက်စွဲ"), day, "date")}</div><div class="pair wide"><div>${box(
      t("Physical cash only", "ငွေသားသာ"),
      [
        ["sales", t("Counter sales", "လက်ငင်းရောင်း")],
        ["collections", t("Cash collections", "လက်ခံငွေ")],
        ["refunds", t("Refunds", "အမ်းငွေ")],
        ["expenses", labels.expenses],
        ["additions", t("Cash in", "ငွေထည့်")],
        ["withdrawals", t("Cash out", "ငွေထုတ်")],
      ]
        .map(([k, l]) => row(l, money(book[k])))
        .join("") +
        b("movement", t("Record cash in / out", "ငွေအဝင် အထွက်"), "full") +
        book.moves.map((m) => row(h(m.reason), money(m.amount))).join(""),
    )}</div><div>${box(t("Close the day", "နေ့ပိတ်စာရင်း"), amount("opening", t("Opening cash", "အစငွေ"), last?.figures.opening || 0) + row(t("Expected", "ရှိရမည့်ငွေ"), "<b class=big id=expected></b>") + amount("counted", t("Cash counted", "ရေတွက်ငွေ")) + row(t("Difference", "ကွာခြားငွေ"), "<b id=difference></b>") + input("notes", t("Notes / correction reason", "မှတ်ချက်")) + b("finalize", last ? t("Record correction", "ပြင်ဆင်ရန်") : t("Close day", "စာရင်းပိတ်ရန်"), "primary full"))}</div></div>${box(t("Closing history", "ပိတ်စာရင်းမှတ်တမ်း"), book.history.map((r) => row("#" + r.revision + " · " + h(r.name) + " · " + h(r.notes) + "<small>" + h(r.created) + "</small>", money(r.figures.counted) + " / " + money(r.figures.expected))).join("") || empty)}`;
    expected();
  }
  async function staffPage() {
    team = await api("staff");
    main.innerHTML = `<div class=row><h1>${labels.staff}</h1>${link("?tab=team", t("Manage team", "အဖွဲ့စီမံရန်"))}</div>${box(t("Store permissions", "ဆိုင်ခွင့်ပြုချက်"), `<p class=muted>${t("Grant sales access to staff or reports to viewers. Only owners can change access.", "ဝန်ထမ်းအား အရောင်းခွင့်၊ ကြည့်ရှုသူအား စာရင်းခွင့် ပေးနိုင်သည်။")}</p>` + team.map((r, j) => row(h(r.name) + `<small>${h(r.role)} · ${h(r.status)}</small>`, ["STAFF", "VIEWER"].includes(r.role) && r.status === "ACTIVE" ? b("grant:" + j, r.preset === "none" ? t("Grant access", "ခွင့်ပြုရန်") : r.preset) : h(r.role))).join(""))}`;
  }
  async function receiptPage(id) {
    const r = (receipt = await api("receipt", { id })),
      s = r.snapshot;
    main.innerHTML = `<section class=ticket>${brand()}<h1>${h(s.seller)}</h1><b>${h(r.ref)}</b><small>${h(new Date(r.created).toLocaleString("en-GB", { timeZone: ctx.zone }))} · ${h(s.detail || r.source)}</small>${s.items.map((i, j) => row(h(i.name) + "<small>" + h(i.label) + " · " + i.quantity + " × " + money(i.price) + "</small>" + (!i.product && can("products") ? link("products/new?item=" + encodeURIComponent(i.name) + "&price=" + i.price, t("Create catalogue product", "ပစ္စည်းစာရင်းသွင်းရန်"), "plain") : ""), money(i.total))).join("")}${row(t("Discount", "လျှော့ငွေ"), money(s.discount))}${row(t("Delivery", "ပို့ခ"), money(s.fee))}${row(t("Total", "စုစုပေါင်း"), "<b class=big>" + money(s.total) + "</b>")}${row(h(s.method), money(r.collected))}${r.tender != null ? row(t("Cash received", "လက်ခံငွေ"), money(r.tender)) + row(t("Change", "ပြန်အမ်းရန်"), money(r.change_due)) : ""}${row(t("Outstanding", "ရရန်ရှိ"), money(["pending", "confirmed"].includes(r.state) ? Math.max(0, s.total - r.collected) : 0))}${+r.refunded ? row(t("Refunded", "အမ်းပြီးငွေ"), money(r.refunded)) : ""}<p>${h(s.message)}</p><small>${h(r.state)} · ${h(r.payment)} · ${h(r.fulfilment)}</small>
 <div class=no-print>${b("print", t("Print / Save PDF", "ပြေစာထုတ်ရန်"), "full")}${b("share", t("Share receipt", "မျှဝေရန်"), "full")}${link("sales", t("Next sale", "နောက်တစ်ခု"), "btn primary full")}${can("fulfil") ? link("orders/" + id, t("Open order", "အော်ဒါဖွင့်"), "btn full") : ""}${can("return") && r.state === "completed" && ["paid", "refunded"].includes(r.payment) ? b("return", t("Return or exchange", "ပြန်အပ် သို့ လဲရန်"), "full") : ""}${can("history") ? b("privateLog", t("Private history", "သီးသန့်မှတ်တမ်း"), "full") : ""}${r.exchange ? link("receipt?id=" + r.exchange, t("Original receipt", "မူရင်းပြေစာ")) : ""}</div></section>`;
  }
  async function returnForm() {
    const r = receipt;
    modal(
      t("Return or exchange", "ပြန်အပ် သို့ လဲရန်"),
      sel(
        "line",
        t("Item", "ပစ္စည်း"),
        r.snapshot.items.map((i, j) => [j, i.name + " · " + i.label]),
      ) +
        "<p class=note id=remaining></p>" +
        fields(
          amount("quantity", qty, 1),
          amount("refund", t("Refund paid", "ပြန်အမ်းငွေ"), 0),
        ) +
        tick(
          "restock",
          t("Return to stock · undamaged", "လက်ကျန်ပြန်ထည့်မည်"),
        ) +
        method(false) +
        reason() +
        tick("exchange", t("Sell a replacement", "အစားထိုးရောင်းရန်")) +
        "<div id=replace class=hide>" +
        input("find", t("Find replacement", "ပစ္စည်းရှာရန်")) +
        "<div id=options></div>" +
        tick("replacementPaid", confirmPay) +
        "<p class=note id=delta></p></div>" +
        b("reverse", t("Confirm return", "အတည်ပြုပါ"), "primary full"),
    );
    remaining();
  }
  function remaining() {
    returnLine = n("line");
    const i = receipt.snapshot.items[returnLine],
      old = receipt.returned.find((x) => x.line === returnLine);
    $("#remaining").textContent =
      t("Remaining", "ကျန်ရှိ") +
      " · " +
      (i.quantity - Number(old?.quantity || 0)) +
      " · " +
      money(i.total - Number(old?.refund || 0));
  }
  async function replacements() {
    choices = (await api("search", { q: value("find") })).filter((v) => v.live);
    $("#options").innerHTML = sel(
      "replaceItem",
      t("Replacement", "အစားထိုး"),
      choices.map((v, j) => [
        j,
        v.name + " / " + v.label + " · " + money(v.price),
      ]),
    );
    delta();
  }
  function delta() {
    if ($("#delta"))
      $("#delta").textContent =
        t("Difference", "ကွာခြားငွေ") +
        " · " +
        money(Number(choices[n("replaceItem")]?.price || 0) - n("refund"));
  }

  let contactIndex = 0,
    editIndex = 0,
    operationKey = uid();
  async function write(action, input) {
    const result = await api(action, input, operationKey);
    operationKey = uid();
    dialog.close();
    return result;
  }
  async function render() {
    searchPage = 0;
    if (["business", "reports"].includes(path)) return dashboard();
    if (["sales", "new-order"].includes(path)) {
      const k = "pending." + ctx.scope + "." + mode;
      const operation = sessionStorage.getItem(k);
      if (operation) {
        try {
          const r = await api("recover", { operation });
          sessionStorage.removeItem(k);
          location.replace("/manage/receipt?id=" + r.id);
          return;
        } catch (e) {
          if (e.message !== "missing") throw e;
        }
      }
      return salePage();
    }
    if (path === "customers") {
      main.innerHTML = `<div class=row><h1>${labels.customers}</h1>${b("addContact", t("＋ New customer", "ဖောက်သည်အသစ်"), "primary")}</div>${box(t("Directory", "စာရင်း"), finder())}`;
      return contacts();
    }
    if (path === "receipt") return receiptPage(params.get("id"));
    if (path === "cash") return cashPage();
    if (path === "expenses") return expenseList();
    if (path === "staff") return staffPage();
  }
  async function action(key) {
    const [a, index] = key.split(":"),
      j = Number(index);
    if (a === "dismiss") {
      dialog.close();
      return;
    }
    if (a === "lang") {
      localStorage.setItem("shop-language", my ? "en" : "my");
      if (editor()) await persist();
      location.reload();
      return;
    }
    if (a === "range") return dates("custom");
    if (a === "lookup") {
      searchPage = 0;
      return lookup();
    }
    if (a === "csv") return api("report", { ...span(), export: true });
    if (["next", "prev"].includes(a)) {
      searchPage += a === "next" ? 1 : -1;
      if ($("#matches")) return lookup();
      return $("#people")
        ? contacts(!!editor())
        : editor()
          ? search()
          : expenseList();
    }
    if (a === "manual") {
      manual();
      return;
    }
    if (a === "manualSave") {
      const item = {
        name: value("item"),
        label: value("label"),
        price: n("price"),
        quantity: n("quantity"),
        notes: value("private"),
        photo: await photo("photo"),
      };
      if (value("cost")) item.cost = n("cost");
      if (!item.name || item.price <= 0 || item.quantity < 1)
        throw Error("invalid");
      items.push(item);
      dialog.close();
    } else if (a === "add") {
      const p = found[j],
        i = items.find((r) => r.variant === p.variant);
      if (i) i.quantity++;
      else
        items.push({
          variant: p.variant,
          name: p.name,
          label: p.label,
          price: Number(p.price),
          quantity: 1,
        });
    } else if (a === "remove") items.splice(j, 1);
    else if (a === "plus") items[j].quantity++;
    else if (a === "minus")
      items[j].quantity = Math.max(1, items[j].quantity - 1);
    else if (a === "change") {
      const i = items[j];
      editIndex = j;
      modal(
        i.name,
        amount("unit", t("Unit price", "ဈေးနှုန်း"), i.override ?? i.price) +
          amount("units", qty, i.quantity) +
          fields(
            sel(
              "lineKind",
              t("Discount", "လျှော့ငွေ"),
              [
                ["fixed", "MMK"],
                ["percent", "%"],
              ],
              i.discount?.kind,
            ),
            amount("lineOff", t("Value", "တန်ဖိုး"), i.discount?.value),
          ) +
          input("lineReason", t("Reason", "အကြောင်းပြချက်"), value("reason")) +
          b("edited", save, "primary full"),
      );
      return;
    } else if (a === "edited") {
      const i = items[editIndex];
      if (!n("units")) throw Error("invalid");
      if (i.variant) i.override = n("unit") === i.price ? undefined : n("unit");
      else i.price = n("unit");
      i.quantity = n("units");
      i.discount = n("lineOff")
        ? { kind: value("lineKind"), value: n("lineOff") }
        : undefined;
      el("reason").value = value("lineReason");
      dialog.close();
    } else if (a === "choose") {
      searchPage = 0;
      modal(labels.customers, finder());
      return contacts(true);
    } else if (a === "pick") {
      customer = people[j];
      dialog.close();
      selected();
    } else if (a === "unlink") {
      customer = null;
      selected();
    } else if (a === "commit") return commit();
    else if (a === "jump") {
      editor().scrollIntoView();
      return;
    } else if (a === "keep") {
      if (!navigator.onLine) throw Error("offline");
      await persist();
      tell(t("Draft saved", "သိမ်းပြီး"));
      return;
    } else if (a === "clear") {
      if (confirm(t("Discard draft?", "ဖျက်မလား။"))) {
        clearTimeout(saveTimer);
        await queue.catch(() => {});
        await api("draft", { mode, body: "" });
        location.reload();
      }
      return;
    } else if (a === "costs") {
      modal(
        t("Private costs", "အရင်းဈေး"),
        found
          .map((p, k) =>
            row(
              h(p.name) + " · " + h(p.label),
              b("price:" + k, money(p.cost ?? p.product_cost)),
            ),
          )
          .join("") || empty,
      );
      return;
    } else if (a === "price") {
      editIndex = j;
      const p = found[j];
      dialog.close();
      modal(
        p.name + " · " + p.label,
        sel("level", t("Apply to", "သတ်မှတ်ရန်"), [
          ["variant", t("This option", "ဤအမျိုးအစား")],
          ["product", t("Product default", "ပစ္စည်းအားလုံး")],
        ]) +
          amount(
            "unitCost",
            t("Unit cost · blank clears", "အရင်းဈေး"),
            p.cost,
          ) +
          b("costSave", save, "primary full"),
      );
      return;
    } else if (a === "costSave") {
      const p = found[editIndex],
        whole = value("level") === "product";
      await write("cost", {
        id: whole ? p.product : p.variant,
        revision: whole ? p.revision : p.cost_revision,
        cost: value("unitCost") ? n("unitCost") : null,
      });
      return search();
    } else if (a === "customer") return customerHistory(j);
    else if (a === "addContact") return editContact();
    else if (a === "editContact") {
      dialog.close();
      return editContact(contactEdit);
    } else if (a === "saveContact" || a === "archive") {
      await write("contact", {
        ...personData(),
        revision: contactEdit.revision || 0,
        id: contactEdit.id,
        archived: a === "archive",
      });
      return contacts();
    } else if (a === "addExpense") return expenseForm();
    else if (a === "expense") return expenseForm(expenses[j]);
    else if (a === "category") {
      el("category").value = index;
      return;
    } else if (a === "audit") {
      const changes = await api("history", { id: expense.id });
      dialog.close();
      modal(
        labels.expenses,
        changes
          .map((c) =>
            row(
              h(c.created) + " · " + h(c.reason),
              money(c.previous?.amount) + " → " + money(c.current_value.amount),
            ),
          )
          .join(""),
      );
      return;
    } else if (a === "saveExpense" || a === "void") {
      await write("expense", {
        id: expense.id,
        revision: expense.revision || 0,
        day: value("day"),
        category: value("category"),
        description: value("description"),
        method: value("method"),
        amount: n("amount"),
        photo: (await photo("proof")) || expense.photo || undefined,
        reason: value("reason"),
        void: a === "void",
      });
      return expenseList();
    } else if (a === "movement") {
      modal(
        labels.cash,
        sel("direction", t("Direction", "အဝင်အထွက်"), [
          ["in", t("Cash in", "ငွေဝင်")],
          ["out", t("Cash out", "ငွေထွက်")],
        ]) +
          amount("amount", t("Amount", "ငွေ")) +
          reason() +
          b("move", save, "primary full"),
      );
      return;
    } else if (a === "move") {
      const day = value("day");
      await write("move", {
        day,
        withdraw: value("direction") === "out",
        amount: n("amount"),
        reason: value("reason"),
      });
      return cashPage(day);
    } else if (a === "finalize") {
      const day = value("day");
      if (!value("counted")) throw Error("invalid");
      await write("close", {
        day,
        revision: book.history[0]?.revision || 0,
        expected: expected(),
        opening: n("opening"),
        counted: n("counted"),
        notes: value("notes"),
      });
      return cashPage(day);
    } else if (a === "grant") {
      editIndex = j;
      const r = team[j];
      modal(
        r.name,
        sel(
          "preset",
          labels.staff,
          [
            ["none", t("No sales access", "ခွင့်မပြု")],
            r.role === "STAFF"
              ? ["cashier", t("Cashier", "ငွေကိုင်")]
              : ["report", labels.reports],
          ],
          r.preset,
        ) +
          reason() +
          b("grantSave", save, "primary full"),
      );
      return;
    } else if (a === "grantSave") {
      const r = team[editIndex];
      await write("access", {
        id: r.id,
        revision: r.revision,
        preset: value("preset"),
        reason: value("reason"),
      });
      return staffPage();
    } else if (a === "print") return window.print();
    else if (a === "privateLog") {
      const rows = await api("history", { id: receipt.id });
      modal(
        t("Private history", "သီးသန့်မှတ်တမ်း"),
        rows
          .map((r) =>
            box(
              h(r.kind) + " · " + h(r.created.slice(0, 10)),
              h(r.notes || r.reason) +
                (r.line != null
                  ? row(
                      h(receipt.snapshot.items[r.line].name) +
                        " × " +
                        r.quantity,
                      money(r.refund),
                    )
                  : "") +
                (r.current_value.replacement
                  ? link(
                      "receipt?id=" + r.current_value.replacement.id,
                      h(r.current_value.replacement.ref),
                    )
                  : "") +
                (r.annotations || [])
                  .map((i) =>
                    row(
                      h(receipt.snapshot.items[i.line].name),
                      h(i.note) +
                        (i.photo
                          ? `<img width=96 alt="" src="${h(i.photo)}">`
                          : ""),
                    ),
                  )
                  .join(""),
            ),
          )
          .join("") || empty,
      );
      return;
    } else if (a === "share") {
      const copy = $(".ticket").cloneNode(true);
      copy.querySelectorAll(".no-print,a").forEach((e) => e.remove());
      copy.querySelectorAll(".line,small,b,h1").forEach((e) => e.append(" \n"));
      const text = copy.textContent;
      if (navigator.share) return navigator.share({ text });
      await navigator.clipboard.writeText(text);
      tell(t("Copied", "ကူးပြီး"));
      return;
    } else if (a === "return") return returnForm();
    else if (a === "reverse") {
      const v = choices[n("replaceItem")];
      const replacement = on("exchange")
        ? {
            method: value("method"),
            confirmed: on("replacementPaid"),
            lines: [
              { variant: v?.variant, quantity: 1, expected: Number(v?.price) },
            ],
          }
        : undefined;
      const r = await write("return", {
        id: receipt.id,
        revision: receipt.revision,
        line: returnLine,
        quantity: n("quantity"),
        restock: on("restock"),
        refund: n("refund"),
        method: value("method"),
        reason: value("reason"),
        replacement,
      });
      if (r.replacement)
        location.assign("/manage/receipt?id=" + r.replacement.id);
      else await receiptPage(receipt.id);
      return;
    } else return;
    basket();
    schedule();
  }
  function failed(e) {
    tell(error(e.message === "Failed to fetch" ? "unavailable" : e.message));
  }
  document.onclick = async (e) => {
    const target = e.target.closest("[data-a]");
    if (!target || busy) return;
    busy = true;
    try {
      await action(target.dataset.a);
    } catch (err) {
      failed(err);
    } finally {
      busy = false;
    }
  };
  document.oninput = (e) => {
    const k = e.target.name;
    if (["q", "who", "find"].includes(k)) {
      clearTimeout(searchTimer);
      searchPage = 0;
      searchTimer = setTimeout(() => {
        (k === "q"
          ? search()
          : k === "find"
            ? replacements()
            : contacts(!!editor())
        ).catch(failed);
      }, 180);
    }
    if (editor()?.contains(e.target)) {
      if (k === "delivery")
        el("fee").parentElement.classList.toggle("hide", value(k) === "pickup");
      totals();
      schedule();
    }
    if (["opening", "counted"].includes(k)) expected();
    if (k === "refund") delta();
  };
  document.onchange = (e) => {
    const k = e.target.name;
    if (k === "range") dates(value(k)).catch(failed);
    if (["sort", "category"].includes(k) && editor()) {
      searchPage = 0;
      search().catch(failed);
    }
    if (k === "day" && path === "cash") cashPage(value(k)).catch(failed);
    if (k === "line") remaining();
    if (k === "level")
      el("unitCost").value =
        (value(k) === "product"
          ? found[editIndex].product_cost
          : found[editIndex].cost) ?? "";
    if (k === "exchange") {
      $("#replace").classList.toggle("hide", !on(k));
      if (on(k)) replacements().catch(failed);
    }
    if (k === "replaceItem") delta();
  };
  window.addEventListener("pageshow", (e) => {
    if (e.persisted) location.reload();
  });
  window.addEventListener("online", () => {
    if (editor() && !pending) schedule();
  });
  const brand = () =>
    ctx.logo
      ? '<img src="/brand/logo?v=' + h(ctx.logo) + '" alt="">'
      : '<span class="monogram">' + h(ctx.seller.slice(0, 1)) + "</span>";
  async function start() {
    ctx = await api("context");
    period = { kind: "today", from: ctx.today, to: ctx.today };
    const nav = [
      ["business"],
      ["sales", "sale"],
      ["new-order", "order"],
      ["orders", "fulfil"],
      ["products", "products"],
      ["customers", "contacts"],
      ["expenses", "expense"],
      ["cash", "cash"],
      ["reports", "report"],
      ["staff", "staff"],
    ].filter(([, cap]) => !cap || can(cap));
    $("header").innerHTML =
      `<div class=flex>${brand()}<strong class=grow>${h(ctx.seller)}</strong>${b("lang", my ? "EN" : "မြန်မာ")}<a href="/manage?tab=home">${t("Settings", "ဆက်တင်")}</a></div><nav>${nav.map(([page]) => link(page, labels[page], page === path ? "current" : "")).join("")}</nav>`;
    $("nav .current")?.scrollIntoView({ block: "nearest", inline: "center" });
    await render();
    main.removeAttribute("aria-busy");
  }
  start().catch((e) => {
    main.innerHTML = `<section>${error(e.message)} <a href="/manage?tab=home">${t("Store settings", "ဆက်တင်")}</a>${b("reload", t("Retry", "ပြန်စမ်းပါ"))}</section>`;
    $('[data-a="reload"]').onclick = () => location.reload();
  });
})();
