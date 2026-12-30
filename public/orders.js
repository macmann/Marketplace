(() => {
  const root = document.querySelector("#catalogue"),
    merchant = root.dataset.view.startsWith("/manage"),
    my = (localStorage.getItem("shop-language") || root.lang) === "my",
    t = (a, b) => (my ? b : a),
    h = (x) =>
      String(x ?? "").replace(/[<>"'&]/g, (k) => "&#" + k.charCodeAt(0) + ";"),
    money = (n) => Number(n).toLocaleString("en-US") + t(" MMK", " ကျပ်"),
    uid = () => crypto.randomUUID(),
    button = (a, name, primary = false) =>
      `<button type=button data-act="${h(a)}" class="${primary ? "primary" : "soft"}">${h(name)}</button>`,
    field = (k, l, v = "", type = "text") =>
      `<label>${h(l)}<input name="${k}" type="${type}" value="${h(v)}"></label>`,
    tick = (k, l, v) =>
      `<label class="inline"><input name="${k}" type=checkbox ${v ? "checked" : ""}> ${h(l)}</label>`,
    select = (k, l, list, v) =>
      `<label>${l}<select name="${k}">${list.map((i) => `<option value="${h(i.id)}" ${i.id === v ? "selected" : ""}>${h(i.name)}</option>`).join("")}</select></label>`,
    el = (k) => root.querySelector('[name="' + k + '"]'),
    value = (k) => el(k)?.value.trim() || "",
    box = (s) => `<section class="stack box">${s}</section>`,
    row = (s) => `<div class=line>${s}</div>`,
    line = (a, b) =>
      row(`<span class=grow>${h(a)}</span><strong>${h(b)}</strong>`),
    cartLabel = t("Cart", "ဈေးခြင်း"),
    orderLabel = t("Orders", "အော်ဒါများ"),
    send = t("Place order", "အော်ဒါတင်ရန်"),
    pending = "pending-order",
    back = t("Back", "နောက်သို့");
  let cart,
    buy,
    quote,
    draft,
    order,
    settings,
    locked = false,
    page = 0,
    filters = {filter:new URLSearchParams(location.search).get("filter")||""};
  const actionNames = {
    accept: "Accept order",
    approve: "Confirm funds received",
    decline: "Reject evidence",
    submitEvidence: "Upload payment evidence",
    prepare: "Start preparing",
    ready: "Ready for pickup",
    dispatch: "Dispatch",
    deliver: "Mark delivered",
    collect: "Mark collected",
    cash: "Record cash collection",
    complete: "Complete order",
    fail: "Delivery failed",
    note: "Internal note",
    request: "Request cancellation",
    return: "Record return",
    refund: "Record refund completed",
    reject: "Reject order",
    cancel: "Cancel order",
  };
  if (my)
    Object.assign(actionNames, {
      accept: "အော်ဒါလက်ခံရန်",
      approve: "ငွေရရှိကြောင်း အတည်ပြုရန်",
      decline: "အထောက်အထား ငြင်းပယ်ရန်",
      submitEvidence: "ငွေလွှဲပုံတင်ရန်",
      prepare: "ပြင်ဆင်ရန်",
      ready: "ယူရန်အသင့်",
      dispatch: "ပို့ရန်",
      deliver: "ပို့ပြီး",
      collect: "ယူပြီး",
      cash: "ငွေလက်ခံပြီး",
      complete: "ပြီးစီးရန်",
      fail: "ပို့မရပါ",
      note: "ကိုယ်ပိုင်မှတ်ချက်",
      request: "ပယ်ရန်တောင်းဆိုပါ",
      return: "ပြန်လက်ခံရန်",
      refund: "ငွေပြန်အမ်းပြီး",
      reject: "အော်ဒါငြင်းရန်",
      cancel: "အော်ဒါပယ်ရန်",
    });
  const labels = {
    pending: t("Pending", "စောင့်ဆိုင်းဆဲ"),
    confirmed: t("Confirmed", "အတည်ပြုပြီး"),
    completed: t("Completed", "ပြီးစီးပြီ"),
    cancelled: t("Cancelled", "ပယ်ဖျက်ပြီး"),
    rejected: t("Rejected", "ငြင်းပယ်ပြီး"),
    expired: t("Expired", "သက်တမ်းကုန်"),
    unpaid: t("Unpaid", "မပေးရသေး"),
    awaiting: t("Awaiting transfer", "ငွေလွှဲရန်"),
    paid: t("Paid", "ငွေရပြီး"),
    submitted: t("Evidence submitted", "ငွေလွှဲပုံတင်ပြီး"),
    declined: t("Evidence declined", "ငွေလွှဲပုံငြင်းပယ်ပြီး"),
    refundPending: t("Refund due", "ငွေပြန်အမ်းရန်"),
    refunded: t("Refunded", "ငွေပြန်အမ်းပြီး"),
    unfulfilled: t("Not started", "မစသေး"),
    preparing: t("Preparing", "ပြင်ဆင်ဆဲ"),
    dispatched: t("Dispatched", "ပို့ပြီး"),
    delivered: t("Delivered", "ရောက်ရှိပြီး"),
    ready: t("Ready for pickup", "ယူရန်အသင့်"),
    collected: t("Collected", "ယူပြီး"),
    failed: t("Failed delivery", "ပို့မရပါ"),
    returned: t("Returned", "ပြန်ရောက်ပြီး"),
    web: t("Website", "ဝဘ်ဆိုက်"),
    app: "Android",
    market: t("Marketplace","ဈေးကွက်"),
    submit: t("Order placed", "အော်ဒါတင်ပြီး"),
    submitEvidence: t("Evidence uploaded", "ငွေလွှဲပုံတင်ပြီး"),
    approve: t("Payment verified", "ငွေရပြီး"),
    request: t("Cancellation requested", "ပယ်ဖျက်ရန် တောင်းထားသည်"),
  };
  const label = (k) => labels[k] || actionNames[k] || k;
  async function api(command, key = uid(), image) {
    const r = await fetch("/api/v1/orders", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Idempotency-Key": key,
        "X-Order-Management":
          merchant && command.action !== "login" ? "1" : "0",
      },
      body: JSON.stringify({ command, image }),
    });
    const x = await r.json();
    if (!r.ok) throw Error(x.error.code);
    return x.data;
  }
  function draw(title, body) {
    root.style.maxWidth = "780px";
    root.innerHTML = `<style>@media print{#catalogue button,#catalogue nav,#controls,#private{display:none!important}}#catalogue section{margin-bottom:14px}#catalogue input{max-width:100%}#catalogue .line{flex-wrap:wrap}</style><nav class=line><a class=grow href="${merchant ? "/manage" : "/products"}">← ${h(root.dataset.shop)}</a>${merchant ? button("settings", t("Settings", "ဆက်တင်")) : button("cart", cartLabel)}${merchant && root.dataset.market==="true" ? '<a href="/manage/insights">'+t("Analytics","စာရင်း")+'</a>':""}${button("list", orderLabel)}${button("lang", my ? "EN" : "မြန်မာ")}</nav><div role=status></div><h1>${h(title)}</h1>${body}`;
    scrollTo(0, 0);
  }
  const login = () =>
    `<details class=box ${merchant ? "open" : ""}><summary>${t("Sign in", "ဝင်ရန်")}</summary>${field("emailLogin", "Email", "", "email") + field("password", "Password", "", "password") + button("login", t("Sign in", "ဝင်ရန်"), true)}</details>`;
  const items = (s, edit = false) =>
    s.items
      .map((i, n) =>
        box(
          line(
            i.name,
            i.available
              ? money(i.total)
              : t("Unavailable · update quantity", "လက်ကျန်စစ်ပါ"),
          ) +
            (i.priceChanged
              ? line(t("Price updated from", "ယခင်ဈေး"), money(i.addedPrice))
              : "") +
            line(i.label || "", money(i.price) + " × " + i.quantity) +
            (edit
              ? row(
                  button("minus:" + n, "−") +
                    h(i.quantity) +
                    button("plus:" + n, "+") +
                    button("remove:" + n, t("Remove", "ဖယ်ရန်")),
                )
              : ""),
        ),
      )
      .join("");
  async function showCart() {
    buy = null;
    cart = await api({ action: "cart" });
    draw(
      cartLabel,
      (cart.mergeDeferred
        ? "Guest items kept separately. Reduce quantities or clear this cart to merge them."
        : "") +
        items(cart, true) +
        box(
          line(t("Subtotal", "စုစုပေါင်း"), money(cart.subtotal)) +
            row(
              `<a href="/products">${t("Continue shopping", "ဆက်ဝယ်ရန်")}</a>` +
                (cart.items.length
                  ? button("clear", t("Clear", "ရှင်းရန်")) +
                    button("checkout", t("Checkout", "ငွေရှင်းရန်"), true)
                  : ""),
            ),
        ) +
        (cart.guest
          ? login() +
            button(
              "forget",
              t("Revoke guest access", "ဧည့်သည်အဖြစ် ဝင်ခွင့်ဖျက်ရန်"),
            )
          : box(
              h(cart.account.name) +
                (cart.address
                  ? button("forgetAddress", "Remove saved address")
                  : "") +
                `<form method=post action="/manage"><button name=logout value=1>Sign out</button></form>`,
            )),
    );
  }
  const keys = [
    "name",
    "phone",
    "region",
    "town",
    "address",
    "alternative",
    "landmark",
    "email",
    "preferred",
    "notes",
  ];
  function checkout(u = cart.address || cart.account || {}) {
    const cfg = cart.config;
    draw(
      t("Checkout", "ငွေရှင်းရန်"),
      box(
        `<h2>${cart.guest ? t("Guest checkout", "ဧည့်သည်") : h(cart.account.name)}</h2>` +
          field("name", t("Name", "အမည်"), u.name) +
          field("phone", t("Phone", "ဖုန်း"), u.phone, "tel") +
          select(
            "delivery",
            t("Delivery or pickup", "ပို့ဆောင်ရန် သို့ လာယူရန်"),
            cfg.delivery,
            draft?.delivery,
          ) +
          `<div id=address class=stack>${field("region", t("Region / state", "တိုင်း / ပြည်နယ်"), u.region) + field("town", t("Township", "မြို့နယ်"), u.town) + field("address", t("Delivery address", "လိပ်စာ"), u.address)}</div><details><summary>${t("Optional details", "အခြားအချက်များ")}</summary>${keys
            .slice(5, 9)
            .map((k) => field(k, k, u[k]))
            .join("")}</details>` +
          field("notes", t("Order notes", "မှတ်ချက်"), u.notes) +
          (cart.guest
            ? ""
            : tick(
                "save",
                t("Save address", "လိပ်စာမှတ်ထားရန်"),
                draft?.save,
              )) +
          `<div id=pay></div>` +
          button("review", t("Review total", "စုစုပေါင်းစစ်ရန်"), true),
      ),
    );
    el("delivery").onchange = () => {
      const d = cfg.delivery.find((i) => i.id === value("delivery"));
      root.querySelector("#address").style.display = d?.pickup
        ? "none"
        : "grid";
      const options = cfg.payments.filter(
        (p) =>
          (!p.methods.length || p.methods.includes(d?.id)) &&
          (p.type !== "pickup" || d?.pickup) &&
          (p.type !== "cod" || !d?.pickup),
      );
      root.querySelector("#pay").innerHTML = options.length
        ? select(
            "payment",
            t("Payment", "ငွေပေးချေမှု"),
            options,
            draft?.payment,
          )
        : t("No compatible payment options", "ငွေပေးချေနည်း မရှိပါ");
    };
    el("delivery").onchange();
  }
  function summary(s) {
    const u = s.customer;
    return (
      items(s) +
      box(
        line(t("Subtotal", "တန်ဖိုး"), money(s.subtotal)) +
          line(s.delivery.name, money(s.fee)) +
          line(t("Total", "စုစုပေါင်း"), money(s.total)) +
          line(t("Payment", "ငွေပေးချေမှု"), s.payment.name) +
          h(s.delivery.instructions) +
          `<small>${h(s.terms)} · ${h(s.contact)}</small>`,
      ) +
      box(
        h(
          [
            u.name,
            u.phone,
            u.alternative,
            u.email,
            u.region,
            u.town,
            u.address,
            u.landmark,
            u.preferred,
            u.notes,
          ]
            .filter(Boolean)
            .join(" · "),
        ),
      )
    );
  }
  async function list() {
    const data = await api({
      action: merchant ? "inbox" : "history",
      page,
      ...filters,
    });
    draw(
      orderLabel,
      box(
        row(
          field(
            "search",
            t("Reference, name or phone", "အော်ဒါ၊ အမည်၊ ဖုန်း"),
            filters.search,
          ) +
            select(
              "filter",
              t("Filter", "စစ်ရန်"),
              [
                "",
                "pending",
                "confirmed",
                "submitted",
                "awaiting",
                "unpaid",
                "paid",
                "refundPending",
                "preparing",
                "dispatched",
                "ready",
                "delivered",
                "completed",
                "cancelled",
                "expired",
                "rejected",
                "returned",
                "web",
                "app",
                "market",
                "pos","social","Facebook","Messenger","TikTok","Telegram","Viber","WhatsApp","Telephone","Walk-in","Other",
                "KBZPay",
                "cod",
                "pickup",
              ].map((id) => ({ id, name: label(id) || t("All", "အားလုံး") })),
              filters.filter,
            ) +
            button("search", t("Find", "ရှာရန်")),
        ) +
          `<details><summary>${t("Dates, methods and sorting", "ရက်စွဲနှင့် နည်းလမ်း")}</summary>${select(
            "sort",
            "Sort",
            [
              { id: "new", name: "Newest" },
              { id: "old", name: "Oldest" },
            ],
            filters.sort,
          )}${merchant ? select("delivery", "Delivery", [{ id: "", name: "All" }, ...data.delivery], filters.delivery) + select("payment", "Payment", [{ id: "", name: "All" }, ...data.payments], filters.payment) : ""}${row(field("from", "From", filters.from, "date") + field("to", "To", filters.to, "date"))}</details>`,
      ) +
        data.orders
          .map((o) =>
            box(
              row(button("detail:" + o.id, o.ref, true) + h(o.name)) +
                line(
                  [o.state, o.payment, o.fulfilment].map(label).join(" · "),
                  money(o.total),
                ) +
                `<small>${h(new Date(o.created).toLocaleString())} · ${h(o.detail || o.source)}</small>`,
            ),
          )
          .join("") +
        row(
          (page ? button("prev", "←") : "") +
            (data.more ? button("next", "→") : ""),
        ) +
        (!data.orders.length ? t("No orders", "အော်ဒါ မရှိပါ") : ""),
    );
  }
  const upload = (k) =>
    `<label>${t("PNG, JPG or WebP · up to 4 MB", "ပုံရွေးရန်")}<input name="${k}" type=file accept="image/png,image/jpeg,image/webp"></label>`;
  async function encoded(k) {
    const f = el(k).files[0];
    if (!f || f.size > 4000000) throw Error("image");
    return new Promise((ok, no) => {
      const reader = new FileReader();
      reader.onload = () => ok(reader.result.split(",")[1]);
      reader.onerror = no;
      reader.readAsDataURL(f);
    });
  }
  async function detail(id) {
    order = await api({ action: merchant ? "inspect" : "detail", id });
    const o = order,
      s = o.snapshot,
      p = s.payment;
    draw(
      o.ref,
      box(
        line(label(o.state), label(o.payment) + " · " + label(o.fulfilment)) +
          line(o.snapshot.detail || label(o.source), new Date(o.created).toLocaleString()) +
          (o.deadline
            ? h(
                t("Due ", "နောက်ဆုံးရက် ") +
                  new Date(o.deadline).toLocaleString(),
              )
            : ""),
      ) +
        summary(s) +
        (merchant&&root.dataset.business==="true"? `<a href="/manage/receipt?id=${h(id)}">${t("Receipt · Return","ပြေစာ · ပြန်အပ်")}</a>`:"") +
        box(
          `<h2>${h(p.name)}</h2>${h([p.bank, p.holder, p.account, p.instructions].filter(Boolean).join(" · "))}` +
            (p.qr ? `<img width=205 data-img="${p.qr}" alt="Payment QR">` : ""),
        ) +
        `<div id=private>${box("<h2>" + t("Timeline", "မှတ်တမ်း") + "</h2>" + o.timeline.map((e) => line(label(e.action), new Date(e.created).toLocaleString()) + h(e.note) + (e.asset ? `<img style="max-width:100%" data-img="${e.asset}" alt="Evidence">` : "")).join(""))}</div><div id=controls>${box((o.actions.includes("submitEvidence") ? upload("proof") : "") + (o.actions.length ? field("note", merchant ? t("Reason, tracking or note", "အကြောင်းပြချက် သို့ မှတ်ချက်") : o.actions.includes("submitEvidence") ? t("Transfer reference, time or note", "ငွေလွှဲမှတ်ချက်") : t("Cancellation reason", "ပယ်ဖျက်ရန် အကြောင်းပြချက်")) : "") + row(o.actions.map((a) => button("op:" + a, actionNames[a], !["reject", "cancel", "decline", "note", "return"].includes(a))).join("")) + row(button("detail:" + id, t("Refresh", "ပြန်ယူရန်")) + (merchant ? button("print", "Packing slip") : button("reorder", t("Order again", "ထပ်ဝယ်ရန်")))))}</div>`,
    );
    for (const img of root.querySelectorAll("[data-img]"))
      img.src =
        "data:image/webp;base64," +
        (
          await api({
            action: merchant ? "proof" : "image",
            id: img.dataset.img,
          })
        ).image;
  }
  function configure() {
    const { config: c, alerts: a, deliveries } = settings;
    const section = (k, l, fields) =>
      `<details class=box open><summary>${l}</summary>${c[k]
        .map((p, i) => {
          const prefix = k + i,
            render = (key) =>
              field(
                prefix + key,
                {
                  name: "Display name",
                  holder: "Account holder",
                  account: "Account ID",
                  bank: "Bank",
                  instructions: "Customer instructions",
                  minutes: "Payment deadline in minutes",
                  methods: "Delivery IDs, separated by commas · blank for all",
                  fee: "Flat fee · MMK",
                  free: "Free from · MMK (0 disables)",
                  regions: "Regions, separated by commas",
                  towns: "Townships, separated by commas",
                  rates: 'Township fees · e.g. {"Hlaing":2000}',
                }[key] || key,
                Array.isArray(p[key])
                  ? p[key].join(",")
                  : key === "rates"
                    ? JSON.stringify(p[key])
                    : p[key],
                typeof p[key] === "number" ? "number" : "text",
              );
          return `<details><summary>${h(p.name)} · ${h(p.id)}</summary>${tick(prefix + "enabled", "Enabled", p.enabled)}${
            k === "payments"
              ? select(
                  prefix + "type",
                  "Type",
                  [
                    "cod",
                    "pickup",
                    "KBZPay",
                    "Wave",
                    "AYA",
                    "bank",
                    "manual",
                  ].map((id) => ({ id, name: id })),
                  p.type,
                ) +
                tick(prefix + "evidence", "Request evidence", p.evidence) +
                "<strong>Payment QR</strong>" +
                upload(prefix + "qr")
              : tick(prefix + "pickup", "Pickup", p.pickup)
          }${fields.map(render).join("")}${i ? button("up:" + prefix, "↑ Move up") : ""}</details>`;
        })
        .join("")}${button("new:" + k, "+ " + l)}</details>`;
    draw(
      t("Order settings", "အော်ဒါဆက်တင်"),
      (settings.owner
        ? box(
            tick("guest", "Guest checkout", c.guest) +
              tick("cancel", "Allow pending cancellation", c.cancel) +
              field(
                "minutes",
                "Pending deadline · minutes",
                c.minutes,
                "number",
              ) +
              field("contact", "Contact", c.contact) +
              field("terms", "Terms", c.terms) +
              section("delivery", "Delivery & pickup", [
                "name",
                "fee",
                "free",
                "regions",
                "towns",
                "rates",
                "instructions",
              ]) +
              section("payments", "Payment methods", [
                "name",
                "holder",
                "account",
                "bank",
                "instructions",
                "minutes",
                "methods",
              ]) +
              button("save", "Save settings", true),
          )
        : "") +
        box(
          "<h2>Telegram</h2>Personal alerts · Pair your private chat first" +
            ["new", "payment", "cancel"]
              .map((e) => tick(e, e, a?.events.includes(e)))
              .join("") +
            select(
              "lang",
              "Language",
              [
                { id: "en", name: "English" },
                { id: "my", name: "မြန်မာ" },
              ],
              a?.lang,
            ) +
            row(
              button("alerts", "Save consent", true) +
                button("test", "Test alert"),
            ) +
            deliveries
              .map((d) => line(d.event, d.status + " · " + d.tries))
              .join(""),
        ),
    );
  }
  async function readSettings() {
    const c = settings.config;
    for (const k of ["minutes", "contact", "terms", "guest", "cancel"])
      c[k] =
        k === "minutes"
          ? +value(k)
          : typeof c[k] === "boolean"
            ? el(k).checked
            : value(k);
    for (const k of ["delivery", "payments"])
      for (const [i, p] of c[k].entries())
        for (const [field, v] of Object.entries(p)) {
          const key = k + i + field;
          if (field === "id") continue;
          if (field === "qr") {
            if (el(key).files.length)
              p.qr = (
                await api({ action: "qr" }, uid(), await encoded(key))
              ).asset;
            continue;
          }
          p[field] =
            field === "rates"
              ? JSON.parse(value(key) || "{}")
              : Array.isArray(v)
                ? value(key)
                    .split(",")
                    .map((x) => x.trim())
                    .filter(Boolean)
                : typeof v === "number"
                  ? +value(key)
                  : typeof v === "boolean"
                    ? el(key).checked
                    : value(key);
        }
  }
  async function action(cmd) {
    const [a, k] = cmd.split(":");
    if (a === "lang") {
      localStorage.setItem("shop-language", my ? "en" : "my");
      return location.reload();
    }
    if (a === "login") {
      await api({
        action: "login",
        email: value("emailLogin"),
        password: value("password"),
      });
      return location.reload();
    }
    if (a === "settings") {
      settings = await api({ action: "settings" });
      return configure();
    }
    if (["new", "save", "up"].includes(a)) {
      if (
        a === "save" &&
        !confirm("Apply these payment and delivery settings?")
      )
        return;
      await readSettings();
      if (a === "save") {
        await api({
          action: "configure",
          config: settings.config,
          revision: settings.revision,
        });
        return action("settings");
      }
      if (a === "new")
        settings.config[k].push({
          id: uid(),
          name: "New method",
          enabled: false,
          instructions: "",
          ...(k === "payments"
            ? {
                type: "cod",
                bank: "",
                account: "",
                holder: "",
                qr: null,
                minutes: 180,
                evidence: false,
                methods: [],
              }
            : {
                pickup: false,
                regions: [],
                towns: [],
                fee: 0,
                free: 0,
                rates: {},
              }),
        });
      else {
        const [, key, n] = k.match(/(\D+)(\d+)/),
          list = settings.config[key];
        list.splice(n - 1, 0, ...list.splice(n, 1));
      }
      return configure();
    }
    if (a === "alerts" || a === "test") {
      await api(
        a === "test"
          ? { action: a }
          : {
              action: a,
              lang: value("lang"),
              events: ["new", "payment", "cancel"].filter((e) => el(e).checked),
            },
      );
      return action("settings");
    }
    if (a === "cart") return showCart();
    if (["clear", "forget", "forgetAddress", "reorder"].includes(a)) {
      if (a !== "reorder" && !confirm(t("Are you sure?", "သေချာပါသလား")))
        return;
      await api(a === "reorder" ? { action: a, id: order.id } : { action: a });
      return showCart();
    }
    if (["plus", "minus", "remove"].includes(a)) {
      const { product, variant, quantity } = cart.items[k];
      await api({
        action: "set",
        product,
        variant,
        quantity: a === "remove" ? 0 : quantity + (a === "plus" ? 1 : -1),
      });
      return showCart();
    }
    if (a === "checkout") return checkout();
    if (a === "edit") return checkout(draft.customer);
    if (a === "review") {
      draft = {
        customer: Object.fromEntries(
          keys.map((k) => [
            k,
            root.querySelector("#address").style.display === "none" &&
            ["region", "town", "address", "landmark"].includes(k)
              ? ""
              : value(k),
          ]),
        ),
        delivery: value("delivery"),
        payment: value("payment"),
        save: !!el("save")?.checked,
        ...(buy ? { buy } : {}),
      };
      quote = await api({ action: "quote", ...draft });
      draw(
        t("Review order", "အော်ဒါစစ်ရန်"),
        summary(quote.snapshot) +
          box(
            tick(
              "consent",
              t(
                "Share these details with the store to fulfil this order",
                "ဆိုင်အား အချက်အလက်ပေးရန် သဘောတူပါသည်",
              ),
            ) + row(button("edit", back) + button("submit", send, true)),
          ),
      );
      return;
    }
    if (a === "submit") {
      if (!el("consent").checked) throw Error("consent");
      const key = localStorage.getItem(pending) || uid();
      localStorage.setItem(pending, key);
      try {
        const r = await api(
          { action: "submit", ...draft, consent: true, quote: quote.quote },
          key,
        );
        localStorage.removeItem(pending);
        return detail(r.id);
      } catch (e) {
        if (
          ["changed", "unavailable", "method", "expired"].includes(e.message)
        ) {
          localStorage.removeItem(pending);
          checkout(draft.customer);
        }
        throw e;
      }
    }
    if (a === "detail") return detail(k);
    if (a === "print") return print();
    if (a === "op") {
      if (!confirm(actionNames[k] + "?")) return;
      await api(
        {
          action: "change",
          operation: k,
          id: order.id,
          revision: order.revision,
          note: value("note"),
        },
        uid(),
        k === "submitEvidence" ? await encoded("proof") : undefined,
      );
      return detail(order.id);
    }
    if (a === "search")
      filters = Object.fromEntries(
        ["search", "filter", "from", "to", "sort", "delivery", "payment"]
          .map((k) => [k, value(k)])
          .filter((x) => x[1]),
      );
    if (a === "list") filters = {filter:new URLSearchParams(location.search).get("filter")||""};
    page = a === "next" ? page + 1 : a === "prev" ? page - 1 : 0;
    return list();
  }
  async function safe(fn) {
    if (locked) return;
    locked = true;
    root.inert = true;
    try {
      await fn();
    } catch (e) {
      if (!root.querySelector("[role=status]")) draw(orderLabel, login());
      const msg = root.querySelector("[role=status]");
      msg.textContent =
        {
          changed: t(
            "Price or terms changed. Review again.",
            "ဈေးပြောင်းထားသည်။ ပြန်စစ်ပါ။",
          ),
          unavailable: t("Check stock and quantity", "လက်ကျန်စစ်ပါ"),
          login: t("Sign in required", "အကောင့်ဝင်ပါ"),
          location: t("Check region, township and address", "နေရပ်လိပ်စာစစ်ပါ"),
          method: "Choose another payment or delivery method",
          pair: "Pair your Telegram chat first",
          consent: t(
            "Please acknowledge sharing",
            "သဘောတူပါကြောင်း အမှန်ခြစ်ပေးပါ",
          ),
          conflict: "Refresh to see the latest changes",
          denied: "Check sign-in and permissions",
        }[e.message] ||
        t("Check your details and retry", "အချက်အလက်စစ်ပြီး ပြန်စမ်းပါ");
      msg.scrollIntoView();
    } finally {
      locked = false;
      root.inert = false;
    }
  }
  root.onclick = (e) => {
    const cmd = e.target.closest("[data-act]")?.dataset.act;
    if (cmd) safe(() => action(cmd));
  };
  safe(async () => {
    if (merchant) {
      const id = location.pathname.split("/")[3];
      return id ? detail(id) : list();
    }
    const key = localStorage.getItem(pending);
    if (key) {
      try {
        const r = await api({ action: "recover", id: key });
        localStorage.removeItem(pending);
        return detail(r.id);
      } catch (e) {
        if (e.message !== "missing") throw e;
        localStorage.removeItem(pending);
      }
    }
    const intent = JSON.parse(sessionStorage.getItem("purchase") || "null");
    if (intent) {
      const { key, type, ...item } = intent;
      if (type === "add") await api({ action: "add", ...item }, key);
      sessionStorage.removeItem("purchase");
      if (type === "buy") {
        buy = item;
        cart = await api({ action: "cart" });
        return checkout();
      }
    }
    await showCart();
  });
})();
