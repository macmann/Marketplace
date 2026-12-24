"use strict";
(() => {
  const one = (selector, root = document) => root.querySelector(selector);
  const all = (selector) => document.querySelectorAll(selector);
  const t = (en, my) => (document.documentElement.lang === "my" ? my : en);
  const url = new URL(location.href);
  url.searchParams.set("lang", t("my", "en"));
  one("#language").href = url.href;
  for (const link of document.querySelectorAll("a[href]")) {
    if (
      link.id === "language" ||
      link.origin !== location.origin ||
      !["/open-store", "/manage", "/admin/merchants"].includes(link.pathname)
    )
      continue;
    const dest = new URL(link.href);
    dest.searchParams.set("lang", document.documentElement.lang);
    link.href = dest.href;
  }
  const secret = one("[name=secret]");
  if (secret) secret.value = location.hash.slice(1);
  const wizard = one("[data-wizard]");
  const editor = wizard || one("[data-editor]");
  const control = (name) => editor.elements.namedItem(name);
  const brand = one(".brand");
  function render() {
    if (!editor) return;
    if (control("region")) {
      for (const o of control("township").options)
        o.hidden = !!o.value && o.dataset.region !== control("region").value;
    }
    if (!brand) return;
    for (const el of all("[data-bind]")) {
      const c = control(el.dataset.bind);
      if (c)
        el.textContent =
          c.value && c.options ? c.selectedOptions[0].textContent : c.value;
    }
    for (const k of ["primary", "secondary"])
      if (control(k)) brand.style.setProperty("--" + k, control(k).value);
    if (control("secondary")) {
      const rgb = control("secondary")
        .value.match(/[a-f0-9]{2}/g)
        .map((x) => parseInt(x, 16));
      brand.style.setProperty(
        "--ink",
        rgb[0] * 0.299 + rgb[1] * 0.587 + rgb[2] * 0.114 > 145
          ? "#122922"
          : "white",
      );
    }
    if (control("name") && !one(".mark img"))
      one(".mark").textContent = Array.from(control("name").value)[0] || "✦";
    if (wizard) {
      const missing = ["name", "category", "label"].filter(
        (k) => !control(k).value.trim(),
      );
      one("[data-missing]").hidden = !missing.length;
      one("[data-missing]").textContent = t(
        "Complete the store name, category and address before submitting.",
        "ဆိုင်အမည်၊ အမျိုးအစားနှင့် လိပ်စာ အရင်ဖြည့်ပါ။",
      );
    }
    if (control("label"))
      one("[data-host]").textContent =
        control("label").value + one("[data-suffix]").textContent;
  }
  let timer,
    queue = Promise.resolve(),
    pending = false;
  function save(f, action, manual) {
    const status = one("[role=status]", f);
    const error = one("[role=alert]", f);
    const data = new FormData(f);
    data.set("action", action);
    const show = (text) => {
      if (status) status.textContent = text;
    };
    if (manual) {
      pending = true;
      for (const b of f.querySelectorAll("button")) b.disabled = true;
    }
    queue = queue.then(async () => {
      error.hidden = true;
      show(t("Saving…", "သိမ်းနေသည်…"));
      const rev = one("[name=revision]", f);
      if (rev) data.set("revision", rev.value);
      try {
        const response = await fetch(location.href.split("#")[0], {
          method: "POST",
          body: data,
          signal: AbortSignal.timeout(30000),
        });
        const result = await response.json();
        if (!response.ok) {
          error.textContent = result.error;
          error.hidden = false;
          show("");
          return;
        }
        if (rev && result.revision) {
          for (const input of all("[name=revision]"))
            input.value = result.revision;
          const logo = one("[name=logo]", f);
          if (logo && logo.files[0] === data.get("logo")) logo.value = "";
        }
        if (!wizard || !timer) show(t("Saved", "သိမ်းပြီးပါပြီ"));
        if (result.next) {
          const next = new URL(result.next, location.href);
          next.searchParams.set("lang", document.documentElement.lang);
          location.assign(next);
        }
      } catch {
        show("");
        error.hidden = false;
        error.textContent = t(
          "Not saved. Check your connection and try again.",
          "မသိမ်းရသေးပါ။ အင်တာနက် စစ်ပြီး ထပ်ကြိုးစားပါ။",
        );
      } finally {
        if (manual) {
          pending = false;
          for (const b of f.querySelectorAll("button")) b.disabled = false;
        }
      }
    });
  }
  for (const f of all("[data-async]"))
    f.addEventListener("submit", (event) => {
      event.preventDefault();
      if (pending) return;
      const b = event.submitter;
      if (!b || event.submitter.type !== "submit") return;
      if (b.hasAttribute("data-confirm") && !confirm(b.textContent + "?"))
        return;
      clearTimeout(timer);
      timer = undefined;
      save(f, b.value, true);
    });
  function change() {
    render();
    if (wizard) {
      clearTimeout(timer);
      timer = undefined;
      one("[role=status]", wizard).textContent = t(
        "Unsaved changes",
        "မသိမ်းရသေးပါ",
      );
      timer = setTimeout(() => {
        timer = undefined;
        save(wizard, "save", false);
      }, 900);
    }
  }
  if (editor) {
    editor.addEventListener("input", (e) => {
      if (e.target.name === "region") control("township").value = "";
      if (e.target.name === "logo" && e.target.files[0]) {
        const file = e.target.files[0];
        if (
          ["image/jpeg", "image/webp", "image/png"].includes(file.type) &&
          file.size <= 5242880
        ) {
          const img = new Image();
          img.src = URL.createObjectURL(file);
          img.onload = () => URL.revokeObjectURL(img.src);
          control("remove").checked = false;
          one(".mark").replaceChildren(img);
        }
      }
      if (e.target.name === "remove" && e.target.checked) {
        control("logo").value = "";
        one(".mark").textContent = "✦";
      }
      change();
    });
    render();
  }
  function step(n) {
    if (n === 2 && !control("label").value)
      control("label").value = control("name")
        .value.toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .slice(0, 55)
        .replace(/^-|-$/g, "");
    control("step").value = n;
    for (const el of all("[data-panel]")) el.hidden = +el.dataset.panel !== n;
    for (const b of all("[data-step]"))
      b.setAttribute("aria-current", String(+b.dataset.step === n));
    one("[data-next]").hidden = n === 4;
    one("[value=submit]").hidden = n !== 4;
    one("[data-prev]").hidden = n === 1;
    one("[data-preview]").hidden = n < 3;
    one("progress").value = n;
    render();
  }
  if (wizard) step(+control("step").value);
  document.addEventListener("click", async (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    const d = b.dataset;
    if (d.step || "next" in d || "prev" in d) {
      const n = d.step
        ? +d.step
        : +control("step").value + ("next" in d ? 1 : -1);
      step(n);
      clearTimeout(timer);
      timer = undefined;
      save(wizard, "save", false);
      wizard.scrollIntoView();
    }
    if ("size" in d) brand.classList.toggle("narrow", d.size === "phone");
    if ("reset" in d) {
      control("primary").value = "#136652";
      control("secondary").value = "#edf5ef";
      change();
    }
    if ("copy" in d) {
      try {
        await navigator.clipboard.writeText(d.copy);
        b.textContent = t("Copied", "ကူးပြီးပါပြီ");
      } catch {
        prompt(t("Copy this address", "လိပ်စာ ကူးပါ"), d.copy);
      }
    }
    if ("check" in d) {
      const label = control("label").value.toLowerCase();
      const u = new URL(location.href);
      u.searchParams.set("check", label);
      try {
        const r = await (await fetch(u)).json();
        one("[data-result]").textContent = r.available
          ? t("Available", "အသုံးပြုနိုင်သည်")
          : t("Unavailable. Try ", "မရနိုင်ပါ။ စမ်းကြည့်ပါ ") +
            (r.suggestion || "");
      } catch {
        one("[data-result]").textContent = t("Try again", "ပြန်စမ်းပါ");
      }
    }
  });
})();
