(() => {
  "use strict";
  const root = document.querySelector("#catalogue");
  if (!root) return;
  const { view, shop, scope } = root.dataset,
    manage = view.startsWith("/manage"),
    products = "/manage/products",
    inventory = "/manage/inventory",
    groups = "/manage/collections",
    editing = view.startsWith(products + "/"),
    slug = view.startsWith("/products/")
      ? decodeURIComponent(view.slice(10))
      : "",
    id = editing && view !== products + "/new" ? view.split("/").pop() : "",
    api = "/api/v1/catalogue",
    draftKey = scope + view;
  let my = (localStorage.getItem("shop-language") || root.lang) === "my";
  const t = (a, b) => (my ? b : a),
    h = (x) =>
      String(x ?? "").replace(/[<>"'&]/g, (k) => "&#" + k.charCodeAt(0) + ";"),
    price = (n) => Number(n || 0).toLocaleString("en-US") + t(" MMK", " ကျပ်"),
    $ = (s) => root.querySelector(s),
    all = (s) => [...root.querySelectorAll(s)],
    uid = () => crypto.randomUUID();
  const words = () => ({
    draft: t("Draft", "မူကြမ်း"),
    published: t("Published", "ထုတ်ဝေပြီး"),
    unpublished: t("Hidden", "ဖျောက်ထား"),
    archived: t("Archived", "သိမ်းထား"),
    sold: t("Sold out", "ကုန်ပြီ"),
    available: t("Available", "ရနိုင်သည်"),
    preorder: t("Preorder", "ကြိုမှာရန်"),
    low: t("Low stock", "လက်ကျန်နည်း"),
    publish: t("Publish", "ထုတ်ဝေရန်"),
    unpublish: t("Unpublish", "ဖျောက်ရန်"),
    archive: t("Archive", "သိမ်းရန်"),
    duplicate: t("Duplicate", "မိတ္တူပွားရန်"),
    restore: t("Restore", "ပြန်ယူရန်"),
    total: t("Products", "ပစ္စည်းများ"),
    all: t("All", "အားလုံး"),
    featured: t("Featured", "အထူး"),
    receive: t("Stock received", "ထပ်ရောက်"),
    damage: t("Damaged / lost", "ပျက်စီး"),
    sale: t("Manual sale", "ရောင်းပြီး"),
    return: t("Returned", "ပြန်ဝင်"),
    correction: t("Correction", "ပြင်ဆင်"),
    initial: t("Opening stock", "အစလက်ကျန်"),
  });
  const label = (k) => words()[k] || h(k);
  const money = t("Selling price · MMK", "ရောင်းစျေး · ကျပ်");
  const link = (url, title, cl = "") =>
      `<a class="${cl}" href="${h(url)}">${title}</a>`,
    btn = (a, title, cl = "") =>
      `<button type="button" class="${cl}" data-action="${h(a)}">${title}</button>`;
  const field = (key, title, val = "", kind = "text", extra = "") =>
    `<label>${title}<input name="${key}" type="${kind}" ${kind === "number" ? "inputmode=numeric min=0 step=1" : ""} value="${h(val)}" ${extra}></label>`;
  const tick = (key, title, v) =>
    `<label class="inline"><input name="${key}" type=checkbox ${v ? "checked" : ""}> ${title}</label>`;
  const pick = (key, title, value, options) =>
    `<label>${title}<select name="${key}">${options
      .map((o) => {
        const [k, v] = Array.isArray(o) ? o : [o, label(o)];
        return `<option value="${h(k)}" ${String(k) === String(value) ? "selected" : ""}>${h(v)}</option>`;
      })
      .join("")}</select></label>`;
  const section = (title, body, open = false) =>
    `<details class="box" ${open ? "open" : ""}><summary>${title}</summary><div class="stack">${body}</div></details>`;
  const url = (m, size = "card") =>
    `${api}?media=${m.id}&size=${size}${manage ? "&manage=1" : ""}`;
  const image = (m, cl = "thumb") =>
    m
      ? `<img class="${cl}" src="${url(m)}" loading=lazy alt="">`
      : `<span class="thumb none">◇</span>`;
  const getVal = (k) => $(`[name="${k}"]`)?.value ?? "",
    checked = (k) => !!$(`[name="${k}"]`)?.checked;
  const params = Object.fromEntries(new URLSearchParams(location.search));
  let data,
    rows = [],
    cur,
    collection,
    files = [],
    options = [],
    selection = new Set(),
    locked = false,
    failed,
    cmdKey,
    slide = 0,
    choice = 0,
    loading = false;
  const notice = (msg, bad = false) => {
    const a = $("[role=status]");
    a.className = bad ? "alert" : "notice";
    a.textContent = msg;
    a.scrollIntoView({ block: "nearest" });
  };
  function error(e) {
    notice(
      {
        conflict: t(
          "This item changed. Reload to review it.",
          "ပြောင်းလဲထားသည်။ ပြန်ဖွင့်ပါ။",
        ),
        incomplete: t(
          "Add a photo or video, name, price and one enabled option.",
          "ပုံ၊ အမည်၊ စျေးနှင့် ရွေးချယ်စရာ ထည့်ပါ။",
        ),
        terms: t(
          "Marketplace needs store approval and a category.",
          "အမျိုးအစားနှင့် ခွင့်ပြုချက်လိုသည်။",
        ),
        stock: t(
          "Check available stock and reservations before changing quantities.",
          "လက်ကျန်ကို ပြန်စစ်ပါ။",
        ),
        media: t(
          "Upload failed. Check the file or retry later.",
          "ဖိုင်တင်မရပါ။ ပြန်စမ်းပါ။",
        ),
        denied: t("Sign in again to continue.", "ပြန်ဝင်ပါ။"),
        limit: t("Try again shortly.", "ခဏနေ ပြန်စမ်းပါ။"),
        invalid: t(
          "Check prices, options and required fields.",
          "အချက်အလက်များကို စစ်ပါ။",
        ),
      }[e.message] ||
        t(
          "Could not connect. Retry when online.",
          "အင်တာနက်ရလျှင် ပြန်စမ်းပါ။",
        ),
      true,
    );
  }
  async function request(q = {}, body, key) {
    const r = await fetch(
      api +
        "?" +
        new URLSearchParams({ ...q, ...(manage ? { manage: 1 } : {}) }),
      body
        ? {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "Idempotency-Key": key || uid(),
            },
            body: JSON.stringify(body),
          }
        : { cache: "no-store" },
    );
    const x = await r.json();
    if (!r.ok) throw Error(x.error.code);
    return x.data;
  }
  const nav = () =>
    `<div class="line top">${view === "/" ? "" : link(manage ? "/manage" : "/", `<i>${h(Array.from(shop)[0])}</i> ${h(shop)}`, "identity")}${root.dataset.orders==="true"?link(manage?"/manage/orders":"/cart",manage?t("Orders","အော်ဒါများ"):t("Cart & orders","ဈေးခြင်းနှင့် အော်ဒါများ"),"soft"):""}${btn("lang", my ? "English" : "မြန်မာ")}</div>${
      manage
        ? `<nav>${[
            [products, label("total")],
            [inventory, t("Inventory", "လက်ကျန်")],
            [groups, t("Collections", "အစုအဖွဲ့")],
          ]
            .map(([path, name]) =>
              link(path, name, view.startsWith(path) ? "current" : ""),
            )
            .join("")}</nav>`
        : ""
    }<div role=status></div><div id="canvas"></div>`;
  function init() {
    root.lang = my ? "my" : "en";
    root.innerHTML = nav();
  }
  function render(s) {
    $("#canvas").innerHTML = s;
  }
  function filters() {
    return `<form class="line filter"><input type=search aria-label="Search" placeholder="${manage ? t("Search name or SKU", "အမည် သို့ SKU ရှာရန်") : t("Search this shop", "ဆိုင်တွင်ရှာရန်")}" name=q value="${h(params.q)}">${btn("search", t("Search", "ရှာရန်"))}${pick("filter", "", params.filter || "all", manage ? ["all", "published", "draft", "unpublished", "archived", "sold", "low", "available"] : ["all", "available", "featured", "sold"])}${pick(
      "sort",
      "",
      params.sort || (manage ? "recent" : "display"),
      [
        [
          manage ? "recent" : "display",
          manage
            ? t("Last updated", "နောက်ဆုံးပြင်ဆင်")
            : t("Recommended", "အကြံပြု"),
        ],
        ["new", t("Newest", "အသစ်")],
        ["price", t("Price ↑", "စျေး ↑")],
        ["high", t("Price ↓", "စျေး ↓")],
      ],
    )}</form>`;
  }
  const pager = () =>
    `<div class="line">${+params.page > 0 ? btn("prev", t("← Previous", "← ရှေ့သို့")) : ""}${data.more ? btn("next", t("Next →", "နောက်သို့ →")) : ""}</div>`;
  function dashboard() {
    const inv = view === inventory;
    render(`<div class="line title"><h1>${inv ? t("Inventory", "လက်ကျန်") : label("total")}</h1>${link(products + "/new", t("＋ New product", "＋ အသစ်ထည့်ရန်"), "primary")}</div>
${root.dataset.imports==="true"&&!inv?link("/manage/imports",t("✦ Quick AI creation · Telegram","✦ AI ဖြင့်တင်ရန် · Telegram"),"primary"):""}<div class="stats">${["total", "published", "draft", "sold", "low"].map((k) => btn("filter:" + k, `<b>${data.counts[k]}</b>${label(k)}`, params.filter === k ? "focus" : "")).join("")}</div>
${filters()}<div class="line" id="bulk"></div>
${
  rows
    .map(
      (r, i) => `<article class="box line item">
<input type=checkbox data-index="${i}" aria-label="Select ${h(r.name)}" ${selection.has(i) ? "checked" : ""}>
${image(r.media[0])}<div class="grow">${link(products + "/" + r.id, `<strong>${h(r.name) || label("draft")}</strong>`)}<small>${price(r.price)} · ${label(r.status)} ${r.variants.some((v) => v.lowStock) ? " · " + label("low") : ""}</small>
${inv ? `<small>${r.variants.map((v) => `${h(v.label)} ${v.tracked ? v.available : label(v.availability)}`).join(" · ")}</small>` : ""}</div>
${r.status === "archived" ? btn("restore:" + i, label("restore")) : `${btn((r.available ? "sold:" : "available:") + i, label(r.available ? "available" : "sold"), r.available ? "good" : "muted")}${btn("stock:" + i, t("Stock", "လက်ကျန်"))}${link(products + "/" + r.id, t("Edit", "ပြင်ရန်"), "soft")}<details><summary>${t("More", "ပိုမို")}</summary><div class="line">${["duplicate", r.status === "published" ? "unpublish" : "publish", "archive"].map((k) => btn(k + ":" + i, label(k))).join("")}</div></details>`}</article>`,
    )
    .join("") ||
  `<div class="box center"><div class="empty">◇</div><h2>${+data.counts.total ? t("No matches", "မတွေ့ပါ") : t("Your first product starts here", "ပထမဆုံးပစ္စည်း ထည့်ပါ")}</h2><p>${t("All you need is a photo or video, a name and a price.", "ပုံ သို့ ဗီဒီယို၊ အမည်နှင့် စျေးသာလိုသည်။")}</p>${link(products + "/new", t("Add product", "ပစ္စည်းထည့်ရန်"), "primary")}</div>`
}${pager()}${data.owner && !inv ? section(t("Store channels", "ဆိုင်ပြသမည့်နေရာများ"), tick("shopWeb", t("Website", "ဝက်ဘ်ဆိုက်"), data.settings.web) + tick("shopApp", t("Customer app", "ဝယ်သူအက်ပ်"), data.settings.app) + tick("optIn", t("I opt in to marketplace discovery when approved", "ခွင့်ပြုချက်ရလျှင် စျေးကွက်တွင် ပြလိုသည်"), data.settings.consent) + "<small>" + t("Eligible published products appear after approval and product opt-in.", "ခွင့်ပြုချက်နှင့် ပစ္စည်းရွေးချယ်မှု လိုအပ်သည်။") + "</small>" + btn("channels", t("Save channels", "သိမ်းရန်"))) : ""}`);
    bulk();
  }
  function bulk() {
    if ($("#bulk"))
      $("#bulk").innerHTML = selection.size
        ? `<b>${selection.size}</b>` +
          ["publish", "unpublish", "available", "sold", "archive"]
            .map((k) => btn(k, label(k)))
            .join("")
        : "";
  }
  function stock(i) {
    cur = rows[i];
    render(
      `<div class="line title">${btn("back", "← " + label("total"))}<h2>${h(cur.name)}</h2></div>` +
        cur.variants
          .map(
            (v, j) =>
              `<div class="box stack"><strong>${h(v.label || cur.name)}</strong>${v.tracked ? `<div class="line"><b>${v.stock} ${t("on hand", "လက်ကျန်")}</b><span>${v.available} ${label("available")} · ${v.reserved} ${t("reserved", "ဖယ်ထား")}</span></div><div class="line">${pick("kind" + j, t("Adjustment", "အမျိုးအစား"), "receive", ["receive", "damage", "sale", "return", "correction"])}${field("qty" + j, t("Quantity", "အရေအတွက်"), 1, "number")}${field("reason" + j, t("Reason", "အကြောင်းရင်း"))}</div>${tick("minus" + j, t("Subtract correction", "ပြင်ဆင်လျှင် နုတ်ရန်"), false)}<div class="line">${btn("adjust:" + j, t("Record change", "မှတ်တမ်းတင်ရန်"), "primary")}${btn("history:" + j, t("History", "မှတ်တမ်း"))}</div><div id="hist${j}"></div>` : link(products + "/" + cur.id, t("Edit availability or enable tracking →", "လက်ကျန်စစ်ရန် →"))}</div>`,
          )
          .join(""),
    );
  }
  function collections(c = {}) {
    collection = c;
    render(
      `<h1>${t("Collections", "အစုအဖွဲ့")}</h1><div class="box stack"><h2>${c.id ? t("Edit collection", "ပြင်ရန်") : t("New collection", "အသစ်ထည့်ရန်")}</h2>${field("group", t("Collection name", "အမည်"), c.name)}${field("summary", t("Description", "ဖော်ပြချက်"), c.description)}<div class="line">${field("position", t("Display order", "အစီအစဉ်"), c.position || 0, "number")}${tick("visible", t("Visible", "ပြရန်"), c.visible ?? true)}</div>${field("art", t("Optional cover", "မျက်နှာဖုံးပုံ"), "", "file", 'accept="image/*"')}${btn("group-save", t("Save collection", "သိမ်းရန်"), "primary")}</div>` +
        data.collections
          .map(
            (v, i) =>
              `<div class="line box">${image(v.cover && { id: v.cover })}<strong class="grow">${h(v.name)}</strong>${btn("group-edit:" + i, t("Edit", "ပြင်ရန်"))}</div>`,
          )
          .join(""),
    );
  }
  function gallery() {
    $("#photos").innerHTML = files
      .map(
        (m, i) =>
          `<div>${m.video ? `<video controls preload=none poster="${url(m)}" src="${url(m, "video")}"></video>` : image(m, "tile")}<div class="line">${btn("cover:" + i, i === 0 ? t("★ Cover", "★ အဖုံး") : t("Set cover", "အဖုံးထားရန်"))}${i ? btn("earlier:" + i, "←") : ""}${btn("remove:" + i, "×")}</div></div>`,
      )
      .join("");
  }
  function variants() {
    $("#variants").innerHTML = options
      .map(
        (
          v,
          i,
        ) => `<div class="variant stack"><div class="line">${field("title" + i, t("Option", "ရွေးချယ်စရာ"), v.label)}${tick("on" + i, t("Enabled", "ဖွင့်ရန်"), v.enabled !== false)}${i ? btn("up:" + i, "↑") : ""}${options.length > 1 ? btn("delete:" + i, "×") : ""}</div><div class="line">${field("vp" + i, t("Price override", "စျေး"), v.price, "number")}${field("vs" + i, "SKU", v.sku)}${pick("va" + i, t("Availability", "အခြေအနေ"), v.availability || "available", ["available", "sold", "preorder"])}</div>
${pick("vi" + i, t("Photo", "ပုံ"), v.image, [["", t("Cover", "အဖုံး")], ...files.map((m, j) => [m.id, String(j + 1)])])}
${tick("track" + i, t("Track quantity", "အရေအတွက်မှတ်ရန်"), v.tracked)}
<div class="line">${v.id && v.tracked ? `<span>${t("On hand", "လက်ကျန်")} ${v.stock} · ${link(inventory, t("Adjust →", "ပြင်ရန် →"))}</span>` : field("start" + i, t("Opening quantity", "အစလက်ကျန်"), v.initial || 0, "number")}${field("low" + i, t("Low stock alert", "သတိပေးရန်"), v.low, "number")}</div></div>`,
      )
      .join("");
  }
  const num = (k) => (getVal(k) === "" ? null : Number(getVal(k)));
  function readOptions() {
    options = options.map((v, i) => ({
      ...v,
      label: getVal("title" + i),
      enabled: checked("on" + i),
      price: num("vp" + i),
      sku: getVal("vs" + i),
      availability:
        options.length === 1 ? getVal("availability") : getVal("va" + i),
      image: getVal("vi" + i) || null,
      tracked: checked("track" + i),
      initial: num("start" + i) || 0,
      low: num("low" + i),
    }));
  }
  function snapshot() {
    readOptions();
    return {
      name: getVal("name"),
      price: num("price") || 0,
      description: getVal("description"),
      sku: getVal("sku"),
      original: num("original"),
      cost: num("cost"),
      category: getVal("category") || null,
      tags: getVal("tags")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
      attributes: Object.fromEntries(
        getVal("attributes")
          .split("\n")
          .filter((l) => l.includes("="))
          .map((l) => [l.split("=")[0], l.slice(l.indexOf("=") + 1)]),
      ),
      collections: all("[name=groups]:checked").map((e) => e.value),
      featured: checked("featured"),
      position: num("rank") || 0,
      channels: {
        web: checked("web"),
        app: checked("app"),
        market: checked("market"),
      },
      media: files,
      variants: options,
      source: cur.source,
      translations: cur.translations,
    };
  }
  function persist() {
    if (!editing || !$("#photos")) return;
    cmdKey = undefined;
    sessionStorage.setItem(
      draftKey,
      JSON.stringify({ revision: cur.revision, values: snapshot() }),
    );
  }
  function editor(p) {
    files = p.media || [];
    options = p.variants || [{}];
    render(`<div class="line title">${link(products, "← " + label("total"))}<h1>${id ? t("Edit product", "ပစ္စည်းပြင်ရန်") : t("New product", "အသစ်ထည့်ရန်")}</h1></div>
<div class="editor"><div><div class="box stack"><strong>${t("Photos & video", "ပုံနှင့် ဗီဒီယို")}</strong><label class="drop">＋ ${t("Add photos or video", "ပုံ သို့ ဗီဒီယိုထည့်ရန်")}<input type=file name=files multiple accept="image/png,image/jpeg,image/webp,video/mp4"></label><div class="line"><label class="camera">${t("Camera", "ကင်မရာ")}<input name=camera type=file capture=environment accept="image/*"></label><small>JPG · PNG · WebP · MP4</small></div>
<div id="photos"></div><div id="upload"></div>
${section(
  t("Adjust next upload", "ပုံချိန်ရန်"),
  tick("crop", t("Centre crop to square", "အလယ်မှစတုရန်းဖြတ်ရန်"), false) +
    pick(
      "rotate",
      t("Rotate", "လှည့်ရန်"),
      0,
      [0, 1, 2, 3].map((n) => [n, n * 90 + "°"]),
    ) +
    field(
      "poster",
      t("Video poster · seconds", "ဗီဒီယိုပုံ · စက္ကန့်"),
      0,
      "number",
    ),
)}</div></div>
<div class="stack"><div class="box stack">${field("name", t("Product name", "ပစ္စည်းအမည်"), p.name, "text", "maxlength=120")}${field("price", money, p.price || "", "number")}${pick("availability", t("Availability", "အခြေအနေ"), options[0].availability || "available", ["available", "sold", "preorder"])}
<div class="line">${btn("save", label("draft"), "soft")}${btn("preview", t("Preview", "နမူနာ"))}${btn("publish-save", label("publish"), "primary")}</div><small>${t("Drafts are private. Saving a live item as a draft hides it.", "မူကြမ်းကို ဝယ်သူများ မမြင်နိုင်ပါ။")}</small></div>
${section(
  t("Details & pricing", "အသေးစိတ်နှင့် စျေးနှုန်း"),
  `<label>${t("Description", "ဖော်ပြချက်")}<textarea name=description>${h(p.description)}</textarea></label>${field("original", t("Original price", "မူလစျေး"), p.original, "number")}${field("cost", t("Private cost", "အရင်းစျေး"), p.cost, "number")}${field("sku", "SKU", p.sku)}${field("tags", t("Tags · comma separated", "အမှတ်အသား"), p.tags?.join(", "))}<label>${t("Attributes · one per line", "ဂုဏ်သတ္တိများ")}<textarea name=attributes placeholder="Material=Cotton">${h(
    Object.entries(p.attributes || {})
      .map((a) => a.join("="))
      .join("\n"),
  )}</textarea></label>`,
)}
${section(t("Category & collections", "အမျိုးအစားနှင့် အစု"), pick("category", t("Category", "အမျိုးအစား"), p.category || "", [["", t("Uncategorized", "မရွေးရသေး")], ...data.categories.map((c) => [c.id, my ? c.name_my : c.name_en])]) + data.collections.map((c) => `<label class="inline"><input type=checkbox name=groups value="${c.id}" ${p.collections?.includes(c.id) ? "checked" : ""}>${h(c.name)}</label>`).join("") + link(groups, t("Manage collections", "အစုများစီမံရန်")))}
${section(t("Options & inventory", "ရွေးချယ်စရာနှင့် လက်ကျန်"), `<small>${t("First option is the default. Set availability separately for multiple options.", "ပထမရွေးချယ်စရာကို မူလအဖြစ်သုံးမည်။")}</small><div id="variants"></div>${field("axis", t("Option name", "အမည်"), "", "text", 'placeholder="Colour"')}${field("values", t("Values separated by commas", "တန်ဖိုးများ"), "", "text", 'placeholder="Blue, White"')}${btn("expand", t("Generate combinations", "ပေါင်းစပ်ရန်"))}`)}
${section(t("Where to show", "ပြသမည့်နေရာ"), tick("web", t("Shop website", "ဆိုင်ဝက်ဘ်ဆိုက်"), p.channels?.web ?? true) + tick("app", t("Customer app", "ဝယ်သူအက်ပ်"), p.channels?.app ?? true) + (data.market ? tick("market", t("Marketplace eligibility only", "စျေးကွက်ပြသခွင့်"), p.channels?.market) : `<small>${t("Marketplace off · requires store agreement", "စျေးကွက်အတွက် သဘောတူညီချက်လိုသည်")}</small>`) + tick("featured", label("featured"), p.featured) + field("rank", t("Display order", "အစီအစဉ်"), p.position || 0, "number"))}
</div></div>`);
    gallery();
    variants();
  }
  function browse() {
    render(`<h2>${t("Shop collection", "ပစ္စည်းများ")}</h2>${filters()}<div class="line shelves">${btn("group:", label("all"), !params.collection ? "focus" : "")}${data.collections.map((c) => btn("group:" + c.id, (c.cover ? image({ id: c.cover }) : "") + h(c.name), params.collection === c.id ? "focus" : "")).join("")}</div>
<div class="cards">${rows.map((p) => link("/products/" + encodeURIComponent(p.slug), `${image(p.media[0], "cardphoto")}<small>${p.featured ? "★ " + label("featured") : ""} ${p.available ? "" : label("sold")}</small><strong>${h(p.name)}</strong><b>${price(p.price)}</b>`, "box stack")).join("") || `<p>${t("No products to show yet.", "ပစ္စည်းမရှိသေးပါ။")}</p>`}</div>${pager()}`);
  }
  function detail(p, preview = false) {
    const v = p.variants[choice],
      m = p.media[slide],
      available = preview
        ? v?.availability !== "sold" &&
          (!v?.tracked || (v.available ?? v.initial) > 0)
        : v?.available;
    render(`<div class="line title">${preview ? btn("return", "← " + t("Edit", "ပြင်ရန်")) : link("/products", "← " + label("total"))}</div><div class="editor"><div class="box">${!m ? "" : m.video ? `<video controls playsinline poster="${url(m, "detail")}" src="${url(m, "video")}"></video>` : link(url(m, "full"), `<img class="large" src="${url(m, "detail")}" alt="${h(p.name)}">`)}<div class="line">${p.media.map((m, i) => btn("slide:" + i, image(m) + (m.video ? " ▶" : ""), slide === i ? "focus" : "")).join("")}</div></div>
<div class="stack box"><small>${h(shop)}</small><h1>${h(p.name)}</h1><h2>${price(v?.price ?? p.price)} ${p.original ? `<del>${price(p.original)}</del>` : ""}</h2><strong>${label(!available ? "sold" : v?.preorder ? "preorder" : "available")}</strong>
<div class="line">${p.variants.map((v, i) => (v.label && v.enabled !== false ? btn("option:" + i, h(v.label), i === choice ? "focus" : "") : "")).join("")}</div>${!preview&&available&&root.dataset.orders==="true"?`<div class="line">${btn("add:"+p.id+":"+v.id,t("Add to cart","ခြင်းထဲထည့်ရန်"),"primary")}${btn("buy:"+p.id+":"+v.id,t("Buy now","ယခုဝယ်ရန်"),"soft")}</div>`:""}<p>${h(p.description)}</p>${Object.entries(
      p.attributes || {},
    )
      .map(([k, x]) => `<div>${h(k)} · ${h(x)}</div>`)
      .join(
        "",
      )}${preview ? "" : btn("share", t("Share product", "မျှဝေရန်"), "primary")}</div></div>`);
  }
  function sendFile(file) {
    return new Promise((ok, no) => {
      const x = new XMLHttpRequest(),
        f = new FormData();
      f.append("file", file);
      f.append(
        "edit",
        JSON.stringify({
          rotation: num("rotate") || 0,
          poster: num("poster") || 0,
          crop: checked("crop"),
        }),
      );
      x.open("POST", api);
      x.upload.onprogress = (e) => {
        if ($("#upload"))
          $("#upload").innerHTML =
            `<progress value="${e.loaded}" max="${e.total}"></progress> ${t("Processing…", "ပြင်ဆင်နေသည်")}`;
      };
      x.responseType = "json";
      x.onload = () =>
        x.status === 200 ? ok(x.response.data) : no(Error("media"));
      x.onerror = x.ontimeout = () => no(Error("media"));
      x.timeout = 150000;
      x.send(f);
    });
  }
  async function upload(batch) {
    if (loading) return;
    loading = true;
    try {
      for (const f of batch) {
        if (files.length >= 12) throw Error("invalid");
        failed = f;
        const m = await sendFile(f);
        readOptions();
        files.push(m);
        variants();
        gallery();
        persist();
        failed = null;
        $("#upload").textContent = t("Upload complete", "တင်ပြီး");
      }
    } catch (e) {
      $("#upload").innerHTML = btn("retry", t("Retry upload", "ပြန်တင်ရန်"));
      error(e);
    } finally {
      loading = false;
    }
  }
  function move(a, i, j) {
    a.splice(j, 0, ...a.splice(i, 1));
  }
  function search() {
    params.q = getVal("q");
    params.sort = getVal("sort");
    params.filter = getVal("filter");
    params.page = 0;
  }
  function go() {
    for (const k in params) if (!params[k]) delete params[k];
    location.href = view + "?" + new URLSearchParams(params);
  }
  let preview,
    shareURL = location.href;
  async function act(cmd) {
    const [a, arg] = cmd.split(":"),
      i = Number(arg);
    if (a === "channels") {
      if (
        !confirm(
          t(
            "Change visibility for this whole shop?",
            "ဆိုင်တစ်ခုလုံး ပြောင်းမလား။",
          ),
        )
      )
        return;
      await request(
        {},
        {
          action: "channels",
          revision: data.settings.revision,
          web: checked("shopWeb"),
          app: checked("shopApp"),
          optIn: checked("optIn"),
        },
      );
      location.reload();
      return;
    }
    if (a === "lang") {
      localStorage.setItem("shop-language", my ? "en" : "my");
      location.reload();
      return;
    }
    if (a === "search") {
      search();
      go();
      return;
    }
    if (a === "group") {
      params.collection = arg;
      params.page = 0;
      go();
      return;
    }
    if (a === "filter") {
      params.filter = arg === "total" ? "all" : arg;
      params.page = 0;
      go();
      return;
    }
    if (a === "prev" || a === "next") {
      params.page = Number(params.page || 0) + (a === "next" ? 1 : -1);
      go();
      return;
    }
    if (a === "stock") return stock(i);
    if (a === "back") return dashboard();
    if (a === "history") {
      const history = await request({ history: cur.variants[i].id });
      $("#hist" + i).innerHTML = history
        .map(
          (m) =>
            `<p>${label(m.kind)} · ${m.quantity} → ${m.balance}<small>${h(m.reason)} · ${h(m.name)} · ${new Date(m.created).toLocaleString()}</small></p>`,
        )
        .join("");
      return;
    }
    if (a === "adjust") {
      const move = {
        variant: cur.variants[i].id,
        kind: getVal("kind" + i),
        quantity: num("qty" + i),
        reason: getVal("reason" + i),
        decrease: checked("minus" + i),
      };
      const key = scope + JSON.stringify(move);
      let req = sessionStorage.getItem(key) || uid();
      sessionStorage.setItem(key, req);
      await request({}, { action: "adjust", move }, req);
      sessionStorage.removeItem(key);
      location.reload();
      return;
    }
    if (a === "group-edit") return collections(data.collections[i]);
    if (a === "group-save") {
      const cover = $("[name=art]").files[0];
      await request(
        {},
        {
          action: "collection",
          id: collection.id,
          revision: collection.revision,
          name: getVal("group"),
          description: getVal("summary"),
          position: num("position"),
          visible: checked("visible"),
          cover: cover ? (await sendFile(cover)).id : collection.cover,
        },
      );
      location.reload();
      return;
    }
    if (a === "share") {
      if (navigator.share) await navigator.share({ url: shareURL });
      else {
        await navigator.clipboard.writeText(shareURL);
        notice(t("Link copied", "လင့်ခ်ကူးပြီး"));
      }
      return;
    }
    if (a === "slide" || a === "option") {
      const p = preview || rows[0];
      if (a === "slide") slide = i;
      else {
        choice = i;
        slide = Math.max(
          0,
          p.media.findIndex((m) => m.id === p.variants[i].image),
        );
      }
      detail(p, !!preview);
      return;
    }
    if (a === "return") {
      editor(preview);
      preview = null;
      return;
    }
    if (editing) {
      if (a === "recover") {
        editor(JSON.parse(sessionStorage.getItem(draftKey)).values);
        $("#recover")?.remove();
        return;
      }
      if (a === "retry") return upload([failed]);
      if (loading) throw Error("media");
      const p = snapshot();
      if (a === "preview") {
        preview = p;
        choice = slide = 0;
        detail(p, true);
        return;
      }
      if (a === "save" || a === "publish-save") {
        if (
          a === "save" &&
          cur.status === "published" &&
          !confirm(t("Hide the live product?", "ဖျောက်မလား။"))
        )
          return;
        const publish = a === "publish-save";
        const imported = cur.source?.type === "import";
        if(publish && imported && !confirm(t("I checked the name, price, media, variants, stock and sales channels. Publish now?", "အမည်၊ ဈေး၊ ပုံ၊ ရွေးချယ်စရာ၊ လက်ကျန်နဲ့ ပြသမည့်နေရာများ စစ်ပြီးပါပြီ။ တင်မလား။"))) return;
        const body = {
          action: "save",
          id: cur.id,
          revision: cur.revision,
          publish,
          reviewed: imported && publish,
          product: {
            ...p,
            media: files.map((m) => m.id),
            variants: options.map(
              ({ stock, reserved, available, lowStock, ...v }) => v,
            ),
          },
        };
        cmdKey ??= JSON.parse(
          sessionStorage.getItem(draftKey + ":send") || "null",
        );
        if (!cmdKey || cmdKey.body !== JSON.stringify(body))
          cmdKey = { body: JSON.stringify(body), key: uid() };
        sessionStorage.setItem(draftKey + ":send", JSON.stringify(cmdKey));
        const [r] = await request({}, body, cmdKey.key);
        sessionStorage.removeItem(draftKey + ":send");
        sessionStorage.removeItem(draftKey);
        shareURL = location.origin + "/products/" + encodeURIComponent(r.slug);
        render(
          `<div class="box center"><div class="empty">✓</div><h1>${publish ? label("published") : t("Draft saved", "မူကြမ်းသိမ်းပြီး")}</h1><h2>${h(p.name)}</h2><div class="line">${publish && p.channels.web && data.settings.web ? link(shareURL, t("View product", "ကြည့်ရန်"), "primary") + btn("share", t("Share product", "မျှဝေရန်")) : ""}${link(products + "/new", t("Add another", "ထပ်ထည့်ရန်"), "soft")}${link(products, label("total"))}</div></div>`,
        );
        return;
      }
      if (a === "expand") {
        const name = getVal("axis").trim(),
          values = [
            ...new Set(
              getVal("values")
                .split(",")
                .map((x) => x.trim())
                .filter(Boolean),
            ),
          ];
        if (
          !name ||
          !values.length ||
          options.length * values.length > data.maxVariants
        )
          throw Error("invalid");
        options = options.flatMap((v) =>
          values.map((value, j) => ({
            ...v,
            id: j ? undefined : v.id,
            initial: j ? 0 : v.initial,
            stock: j ? 0 : v.stock,
            label: [v.label, value].filter(Boolean).join(" / "),
            options: { ...v.options, [name]: value },
          })),
        );
        $("[name=axis]").value = $("[name=values]").value = "";
      }
      if (a === "up") move(options, i, i - 1);
      if (a === "delete" && confirm(t("Remove this option?", "ဖယ်မလား။")))
        options.splice(i, 1);
      if (a === "cover") move(files, i, 0);
      if (a === "earlier") move(files, i, i - 1);
      if (
        a === "remove" &&
        confirm(t("Remove this photo or video?", "ဖယ်မလား။"))
      )
        files.splice(i, 1);
      variants();
      gallery();
      persist();
      return;
    }
    if (
      [
        "archive",
        "unpublish",
        "restore",
        "duplicate",
        "available",
        "sold",
        "publish",
      ].includes(a)
    ) {
      const items = (
        arg !== undefined ? [rows[i]] : [...selection].map((n) => rows[n])
      ).map(({ id, revision }) => ({ id, revision }));
      if (
        (items.length > 1 || ["archive", "unpublish"].includes(a)) &&
        !confirm(label(a) + " · " + items.length + "?")
      )
        return;
      const [r] = await request({}, { action: "bulk", items, operation: a });
      if (a === "duplicate") location.href = products + "/" + r.id;
      else location.reload();
    }
  }
  async function start() {
    init();
    try {
      data = await request(slug ? { slug } : editing ? {} : params);
      rows = data.products;
      if (!manage) {
        if (slug) detail(rows[0]);
        else browse();
        return;
      }
      if (view === groups) {
        collections();
        return;
      }
      if (!editing) {
        dashboard();
        return;
      }
      cur = id ? (await request({ id })).products[0] : {name:params.item||"",price:Number(params.price)||0};
      editor(cur);
      if(id && params.proposal && root.dataset.imports==="true"){
        const response=await fetch("/api/v1/imports?id="+encodeURIComponent(params.proposal))
        if(response.ok){
          const {data:{job}}=await response.json()
          const proposed=job?.suggestions?.items[0]
          if(proposed&&job.match?.id===id&&job.match.revision===cur.revision&&job.state!=="cancelled"){
            const box=document.createElement("section")
            box.className="box stack"
            box.innerHTML="<h2>"+t("Review proposed changes","ပြင်ဆင်ချက်များ စစ်ပါ")+"</h2>"
            for(const [key,title] of [["name",t("Name","အမည်")],["price",t("Price","ဈေး")],["description",t("Description","ဖော်ပြချက်")]]){
             if(!proposed[key]||proposed[key]===cur[key])continue
             const b=document.createElement("button")
             b.textContent=title+" · "+(cur[key]||"–")+" → "+proposed[key]
             b.onclick=()=>{const el=$('[name="'+key+'"]');el.value=proposed[key];persist();b.disabled=true;b.textContent="✓ "+title}
             box.append(b)
            }
            $("#canvas").prepend(box)
          }
        }
      }
      const saved = JSON.parse(sessionStorage.getItem(draftKey) || "null");
      if (saved && saved.revision === cur.revision)
        $("#canvas").insertAdjacentHTML(
          "afterbegin",
          `<div id="recover" class="notice">${btn("recover", t("Recover unfinished changes", "မပြီးသေးသောမူကြမ်း ပြန်ယူရန်"))}</div>`,
        );
    } catch (e) {
      error(e);
      render(btn("reload", t("Retry", "ထပ်စမ်းရန်")));
    }
  }
  root.addEventListener("click", async (e) => {
    const action = e.target.closest("[data-action]")?.dataset.action;
    if (!action || locked) return;
    if (action === "reload") {
      location.reload();
      return;
    }
    locked = true;
    try {
      if (/^(add|buy):/.test(action)){
 const [type,product,variant]=action.split(":")
 sessionStorage.setItem("purchase",JSON.stringify({type,product,variant,quantity:1,key:uid()}))
 location.assign("/cart")
 return
 }
 await act(action);
    } catch (e) {
      error(e);
    } finally {
      locked = false;
    }
  });
  root.addEventListener("input", (e) => {
    if (editing && e.target.type !== "file") persist();
  });
  root.addEventListener("change", (e) => {
    const el = e.target;
    if (el.type === "file" && editing) {
      upload([...el.files]);
      el.value = "";
    }
    if (el.dataset.index !== undefined) {
      const i = +el.dataset.index;
      if (el.checked) selection.add(i);
      else selection.delete(i);
      bulk();
    }
    if (["sort", "filter"].includes(el.name)) {
      search();
      go();
    }
  });
  root.addEventListener("submit", (e) => {
    e.preventDefault();
    search();
    go();
  });
  start();
})();
