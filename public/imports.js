(() => {
  const root = document.querySelector("#catalogue"),
    scope = root.dataset.scope;
  const my = (localStorage.getItem("shop-language") || root.lang) === "my";
  root.lang = my ? "my" : "en";
  const t = (a, b) => (my ? b : a),
    h = (v) =>
      String(v ?? "")
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;");
  const $ = (s) => root.querySelector(s),
    btn = (a, l, style = "") =>
      `<button type="button" class="${style}" data-do="${a}">${l}</button>`;
  const base = "/manage/imports",
    api = "/api/v1/imports",
    products = "/manage/products",
    key = "ingest:" + scope;
  let id = new URLSearchParams(location.search).get("id"),
    data,
    j,
    busy = false;
  const file = (id) =>
    `<img width="80" height="90" style="border-radius:12px;object-fit:cover" alt="" src="/api/v1/catalogue?manage=1&media=${h(id)}">`;
  const go = (v) =>
    location.assign(base + (v ? "?id=" + encodeURIComponent(v) : ""));
  const form = JSON.parse(sessionStorage.getItem(key) || '{"media":[]}');
  function persist() {
    form.caption = $("#caption").value;
    form.reference = $("#reference").value;
    sessionStorage.setItem(key, JSON.stringify(form));
  }
  async function request(body) {
    const multi = body instanceof FormData;
    const r = await fetch(
      api + (!body && id ? "?id=" + encodeURIComponent(id) : ""),
      body
        ? {
            method: "POST",
            headers: multi ? {} : { "Content-Type": "application/json" },
            body: multi ? body : JSON.stringify(body),
          }
        : {},
    );
    if (!r.ok) throw Error();
    return (await r.json()).data;
  }
  const labels = {
    queued: t("Waiting", "စောင့်နေသည်"),
    processing: t("Preparing…", "ပြင်ဆင်နေသည်"),
    review: t("Ready to review", "စစ်ဆေးရန်"),
    clarify: t("Needs details", "အချက်အလက်လိုသည်"),
    completed: t("Draft created", "မူကြမ်းရှိသည်"),
    failed: t("Could not prepare", "ပြင်ဆင်မရပါ"),
    budget: t("Limit reached", "ကန့်သတ်ချက်ပြည့်ပါပြီ"),
    busy: t("Please try later", "နောက်မှထပ်စမ်းပါ"),
    manual: t("Manual", "ကိုယ်တိုင်"),
    cancelled: t("Cancelled", "ပယ်ဖျက်ပြီး"),
  };
  function list() {
    return `<section class="stack"><h2>${t("Recent imports", "ယခင်တင်ထားသောအရာများ")}</h2>${
      data.jobs
        .slice(0, 5)
        .map(
          (v) =>
            `<a class="box line" href="?id=${v.id}"><span class="grow">${h(v.title) || t("Product media", "ပစ္စည်းပုံ")}<small>${h(v.source)} · ${new Date(v.created).toLocaleDateString()}</small></span><b>${labels[v.state]}</b></a>`,
        )
        .join("") ||
      t("Your work will appear here.", "သိမ်းထားသည့်အရာများ ဒီမှာပေါ်ပါမည်။")
    }${
      data.jobs.length > 5
        ? "<details><summary>" +
          t("Older imports", "အဟောင်းများ") +
          '</summary><div class="stack">' +
          data.jobs
            .slice(5)
            .map(
              (v) =>
                '<a href="?id=' +
                v.id +
                '">' +
                h(v.title || labels[v.state]) +
                "</a>",
            )
            .join("") +
          "</div></details>"
        : ""
    }</section>`;
  }
  function home() {
    const l = data.link || {};
    return `<h1>${t("Create from a post", "ပို့စ်မှ ပစ္စည်းတင်ရန်")}</h1>
<div class="box stack"><label class="picker">＋ ${t("Add photos or video", "ဓာတ်ပုံ သို့မဟုတ် ဗီဒီယိုထည့်ရန်")}<input type="file" multiple accept="image/png,image/jpeg,image/webp,video/mp4" id="upload"></label>
<div id="assets" class="line"></div>
<label>${t("Sales caption", "အရောင်းစာသား")}<textarea id="caption" rows="5" placeholder="Korea Design · ၃၅၀၀၀ ကျပ်" maxlength="4000">${h(form.caption)}</textarea></label>
<label>${t("Post link · optional", "ပို့စ်လင့်ခ် (ရှိလျှင်)")}<input type="url" id="reference" value="${h(form.reference)}" placeholder="https://…"></label>
<small>${t("Links are saved for reference. Add the original files or caption. Leave out customer details.", "လင့်ခ်ကို မှတ်ထားပေးပါမည်။ မူရင်းပုံ သို့မဟုတ် စာသား ထည့်ပါ။ ဝယ်သူအချက်အလက် ဖယ်ပါ။")}</small>
<label class="inline"><input id="consent" type="checkbox">${t("I can use this content and agree to AI processing of the caption, images and enabled audio by the configured provider.", "ဤစာ၊ ပုံနှင့် အသံကို အသုံးပြုခွင့်ရှိပြီး AI ဝန်ဆောင်မှုသို့ ပို့ရန် သဘောတူပါသည်။")}</label>
${data.enabled ? btn("submit", t("✦ Prepare product", "✦ ပစ္စည်းပြင်ဆင်ရန်"), "primary") : t("AI is paused", "AI ခေတ္တပိတ်ထားသည်")}
<a href="${products}/new">${t("Create manually", "ကိုယ်တိုင်တင်ရန်")}</a></div>
${data.telegram || l.chat ? `<section class="box stack"><h2>Telegram</h2><p>${t("Only send your own product content. Connected messages use the same AI processing.", "ကိုယ်ပိုင် ပစ္စည်းအကြောင်းသာ ပို့ပါ။ AI ဖြင့် ပြင်ဆင်ပါမည်။")}</p>${l.chat ? h(l.chat) + btn("disconnect", t("Disconnect", "ဖြုတ်ရန်")) : l.pending ? h(l.pending) + btn("confirm", t("Confirm store and AI processing", "ဆိုင်နှင့် AI အသုံးပြုမှု အတည်ပြုပါ")) : btn("pair", t("Connect Telegram", "Telegram ချိတ်ရန်"))}<div id="pair"></div></section>` : ""}${list()}`;
  }
  function showFiles() {
    $("#assets").innerHTML = form.media
      .map((v, i) => btn("remove:" + i, file(v) + " ×"))
      .join("");
  }
  function review(p, i) {
    const done = j.drafts.find((v) => v.slot === i);
    if (done)
      return `<a class="primary" href="${products}/${done.product}">${t("Open product", "ပစ္စည်းကြည့်ရန်")} · ${h(p.name)}</a>`;
    const many = j.suggestions.items.length > 1;
    return `<section class="box stack" id="item${i}"><h2>${many ? i + 1 + " · " : ""}${h(p.name) || t("Check product", "ပစ္စည်းစစ်ရန်")}</h2>
<div class="line">${j.media.map((m, k) => `<label class="stack"><span>${file(m)}</span><span class="inline"><input type="checkbox" value="${m}" ${many ? "" : "checked"}>${p.cover === k ? t("Cover?", "မျက်နှာဖုံး?") : k + 1}</span></label>`).join("")}</div>
${many ? t("Select the correct photos for this product.", "ဤပစ္စည်းအတွက် ပုံရွေးပါ။") : ""}
<label>${t("Product name", "ပစ္စည်းအမည်")}<input name="name" maxlength="120" value="${h(p.name)}"></label>
${p.conflicts.length ? t("Different prices found. Check the selling price.", "ဈေးကွဲနေပါသည်။ ပြန်စစ်ပါ။") : !p.price ? t("What is the selling price?", "ရောင်းဈေး ဘယ်လောက်လဲ။") : ""}
<label>${t("Selling price", "ရောင်းဈေး")} · MMK<input inputmode="numeric" name="price" value="${p.price || ""}"></label>
${p.original ? t("Original", "မူလဈေး") + " " + p.original + " MMK" : ""}
${p.evidence
  .filter(
    (e) =>
      ["price", "original", "stock"].includes(e.field) &&
      ["packaging", "speech"].includes(e.origin),
  )
  .map(
    (e) =>
      "<small>" + t("Please verify", "စစ်ပါ") + " · " + h(e.quote) + "</small>",
  )
  .join("")}
<p>${h([p.category, p.brand, p.material, p.model, p.pack, p.volume, p.collection].filter(Boolean).join(" · "))}</p>
<div class="line">${p.variants.map((v) => `<small class="soft">${h(v.label)} ${v.price || ""}</small>`).join("")}</div>
<label>${t("Description", "ဖော်ပြချက်")}<textarea name="description" rows="3" maxlength="1500">${h(p.description)}</textarea></label>
<div class="line">${btn("restore:" + i, t("Use caption", "မူရင်းစာသုံးရန်"))}${data.enabled && j.state !== "completed" ? btn("regenerate", t("Rewrite descriptions", "ဖော်ပြချက်ပြန်ရေးရန်")) : ""}</div>
<small>${t("Confirm details and channels in the editor. Availability starts sold out. Nothing is published yet.", "အချက်အလက်နှင့် ပြသမည့်နေရာများ စစ်ပါ။ လက်ကျန်ကို ကိုယ်တိုင် သတ်မှတ်ပါ။ မတင်ရသေးပါ။")}</small>
${btn("draft:" + i, t("Save draft & review", "မူကြမ်းသိမ်းပြီး စစ်ရန်"), "primary")}${many && !i ? btn("merge:0", t("Use as one product with options", "ပစ္စည်းတစ်ခုအဖြစ် ပေါင်းရန်")) : ""}</section>`;
  }
  function detail() {
    const wait = ["processing", "queued"].includes(j.state);
    if (wait) setTimeout(() => load(), 1600);
    return `<h1>${labels[j.state]}</h1>${sessionStorage.getItem(key + "dup") === id ? `<div class="notice">${t("Already received · opened the earlier import", "တင်ပြီးသားဖြစ်၍ ယခင်အကြောင်းအရာကို ဖွင့်ထားပါသည်။")}</div>` : ""}
${j.source === "telegram" ? "Telegram" : ""}
<div class="box stack"><div class="line">${j.media.map(file).join("")}</div><p style="white-space:pre-wrap">${h(j.caption) || h(j.reference)}</p></div>
${wait ? `<progress></progress>${t("You can return from Recent imports.", "နောက်မှ ပြန်ကြည့်နိုင်ပါတယ်။")}` : ""}
${j.reference && !j.media.length && !j.caption ? t("Add the original photo, video or caption. The link alone gives us no access.", "မူရင်းပုံ၊ ဗီဒီယို သို့မဟုတ် စာသား ထည့်ပါ။ လင့်ခ်တစ်ခုတည်းဖြင့် မရနိုင်ပါ။") : ""}
${j.warning === "partial" ? t("Some media could not be analysed.", "ဖိုင်အချို့ မစစ်နိုင်ပါ။") : ""}
${j.match ? `<section class="box stack"><b>${t("Is this the same product?", "တူညီသောပစ္စည်းလား။")}</b>${h(j.match.name)} · ${j.match.price} MMK → ${h(j.suggestions?.items[0]?.name)} · ${j.suggestions?.items[0]?.price || "?"} MMK<a href="${products}/${j.match.id}?proposal=${id}">${t("Review changes on existing product", "မူလပစ္စည်းကိုပြင်ရန်")}</a></section>` : ""}
${j.corrections.similar ? `<a href="?id=${h(j.corrections.similar)}">${t("Similar import · compare", "တူသောပို့စ်နှိုင်းယှဉ်ရန်")}</a>` : ""}
${["failed", "budget", "busy"].includes(j.state) ? `<p>${t("Content preserved. Retry may use more of your allowance.", "ဖိုင်များ သိမ်းထားပါသည်။ ထပ်စမ်းပါက အသုံးပြုခွင့် ထပ်လျော့နိုင်သည်။")}</p>${btn("retry", t("Try again", "ထပ်စမ်းရန်"))}` : ""}
${
  !wait && j.state !== "cancelled"
    ? `${j.suggestions?.items.length > 1 ? `<h2>${t("Several products found", "ပစ္စည်းများစွာ တွေ့သည်")}</h2>` : ""}${j.suggestions?.items.map(review).join("") || ""}
${btn("reuse", t("Add photos or more details", "ပုံနှင့် အချက်အလက် ထပ်ထည့်ရန်"))}${j.state !== "completed" ? btn("manual", t("Enter manually with these files", "ဤဖိုင်များဖြင့် ကိုယ်တိုင်တင်ရန်")) : ""}
${j.suggestions ? btn("separate", t("Create separate copy", "မိတ္တူယူရန်")) : ""}`
    : ""
}
${j.state === "cancelled" ? btn("delete", t("Delete source", "မူရင်းဖျက်ရန်")) : btn("cancel", t("Discard import", "ပယ်ဖျက်ရန်"))}`;
  }
  async function load() {
    try {
      data = await request();
      j = data.job;
      root.innerHTML = `<div class="stack"><div class="line top"><a href="${products}">← ${h(root.dataset.shop)}</a>${btn("lang", my ? "English" : "မြန်မာ")}</div><a href="${base}">✦ ${t("Quick AI creation", "AI ဖြင့်တင်ရန်")}</a>${data.simulation || j?.provider === "simulation" ? `<small>${t("Development simulation · no live AI", "စမ်းသပ်မှု · AI အစစ်မဟုတ်ပါ")}</small>` : ""}<p role="alert"></p>${j ? detail() : home()}</div>`;
      if (!j) {
        showFiles();
        $("#caption").oninput = $("#reference").oninput = persist;
      }
    } catch {
      root.innerHTML = `<a href="${base}">${t("Return to imports", "ပြန်သွားရန်")}</a>`;
    }
  }
  function error() {
    const a = $("[role=alert]");
    a.textContent = t(
      "Check your entries, connection and permissions. Please try again.",
      "အချက်အလက်၊ လိုင်းနှင့် ခွင့်ပြုချက် ပြန်စစ်ပါ။",
    );
    a.scrollIntoView();
  }
  root.onchange = async (e) => {
    if (e.target.id !== "upload" || busy) return;
    busy = true;
    try {
      for (const f of e.target.files) {
        if (form.media.length >= 12) break;
        $("[role=alert]").textContent = t("Uploading…", "တင်နေသည်…");
        const b = new FormData();
        b.append("file", f);
        const r = await request(b);
        if (!form.media.includes(r.id)) form.media.push(r.id);
        persist();
        showFiles();
      }
      $("[role=alert]").textContent = "";
    } catch {
      error();
    } finally {
      busy = false;
      e.target.value = "";
    }
  };
  root.onclick = async (e) => {
    const target = e.target.closest("[data-do]");
    if (!target || busy) return;
    const [a, i] = target.dataset.do.split(":");
    busy = true;
    try {
      if (a === "lang") {
        localStorage.setItem("shop-language", my ? "en" : "my");
        return location.reload();
      }
      if (a === "remove") {
        form.media.splice(+i, 1);
        persist();
        return showFiles();
      }
      if (a === "reuse") {
        sessionStorage.setItem(
          key,
          JSON.stringify({
            media: j.media,
            caption: j.caption,
            reference: j.reference,
          }),
        );
        return go();
      }
      if (a === "restore") {
        $("#item" + i + " textarea").value = j.caption.slice(0, 1500);
        return;
      }
      if (a === "submit") {
        if (!$("#consent").checked) {
          $("[role=alert]").textContent = t(
            "Please confirm content rights and processing first.",
            "အသုံးပြုခွင့်ကို အတည်ပြုပေးပါ။",
          );
          return $("#consent").focus();
        }
        persist();
        target.textContent = labels.processing;
        const r = await request({ ...form, action: a, consent: true });
        sessionStorage.removeItem(key);
        sessionStorage.setItem(key + "dup", r.duplicate ? r.id : "");
        return go(r.id);
      }
      if (a === "draft" || a === "merge") {
        const s = $("#item" + i),
          v = (k) => s.querySelector("[name=" + k + "]").value;
        const r = await request({
          action: "draft",
          id,
          slot: +i,
          merge: a === "merge",
          media: [...s.querySelectorAll("input:checked")].map((x) => x.value),
          name: v("name"),
          price: v("price")
            ? Number(
                v("price")
                  .replace(/[၀-၉]/g, (d) => d.charCodeAt(0) - 4160)
                  .replaceAll(",", ""),
              )
            : null,
          description: v("description"),
        });
        return location.assign(products + "/" + r.product);
      }
      if (
        [
          "cancel",
          "delete",
          "disconnect",
          "regenerate",
          "retry",
          "separate",
        ].includes(a) &&
        !confirm(t("Continue?", "ဆက်လုပ်မလား။"))
      )
        return;
      if (a === "refreshLink") return location.reload();
      const r = await request({ action: a, id: id || undefined });
      if (a === "pair") {
        $("#pair").innerHTML =
          `<a href="${h(r.link)}" target="_blank" rel="noreferrer">Telegram ↗</a>${btn("revoke", t("Revoke", "ပယ်ဖျက်ရန်"))}${btn("refreshLink", t("Refresh", "ပြန်ကြည့်ရန်"))}`;
        return;
      }
      go(r.id);
    } catch {
      if (target.dataset.do === "submit")
        target.textContent = t("Prepare product", "ပစ္စည်းပြင်ဆင်ရန်");
      error();
    } finally {
      busy = false;
    }
  };
  load();
})();
