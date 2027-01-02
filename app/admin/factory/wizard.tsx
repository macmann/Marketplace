"use client";
import { useEffect, useState } from "react";
import QRCode from "qrcode";
import "./wizard.css";
type Job = {
  id: string;
  slug: string;
  name: string;
  state: string;
  failure: string;
  reason: string;
  progress: string;
  version: number;
  customer_downloads: string;
  merchant_downloads: string;
  files?: Record<string, string>;
  authenticated: boolean;
  product: boolean;
  orders: boolean;
  certificate?: string;
  suspended: boolean;
  store_status: string;
};
type Data = {
  jobs: Job[];
  distribution: { version: number; total: string }[];
  failures: { failure: string; total: string }[];
  stats: Record<string, string>;
  versions: { version: number; status: string }[];
};
export default function Wizard({ my, root }: { my: boolean; root: string }) {
  const t = (en: string, mm: string) => (my ? mm : en);
  const [data, setData] = useState<Data>(),
    [step, setStep] = useState(0),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(false),
    [search, setSearch] = useState(""),
    [link, setLink] = useState(""),
    [qr, setQr] = useState(""),
    [caption, setCaption] = useState(""),
    [preview, setPreview] = useState(""),
    [key, setKey] = useState("");
  const [spec, set] = useState({
    slug: "",
    name: "",
    display: "",
    email: "",
    locale: my ? "my" : "en",
    template: "boutique.v1",
    existing: false,
    category: "",
    primary: "#136652",
    secondary: "#edf5ef",
    mall: false,
    pickup: true,
  });
  const statuses: Record<string, string> = {
    INVITED: t("Waiting for verified owner", "ပိုင်ရှင်လက်ခံရန် စောင့်နေသည်"),
    APPLICATION: t("Creating app", "အက်ပ်ဖန်တီးနေသည်"),
    SIGNING: t("Preparing signature", "လက်မှတ် ပြင်ဆင်နေသည်"),
    REQUEST: t("Requesting build", "တည်ဆောက်ရန် တောင်းနေသည်"),
    BUILDING: t("Building", "တည်ဆောက်နေသည်"),
    READY: t("Applications ready", "အက်ပ်များ အဆင်သင့်"),
    PARTIALLY_READY: t("Customer app ready", "ဝယ်သူအက်ပ် အဆင်သင့်"),
    FAILED: t("Needs attention", "ပြင်ဆင်ရန် လိုသည်"),
    CANCELLED: t("Cancelled", "ပယ်ဖျက်ပြီး"),
    QUEUED: t("Queued", "စောင့်ဆိုင်းနေသည်"),
    RUNNING: t("Compiling", "တည်ဆောက်နေသည်"),
    VERIFYING: t("Checking signature", "လက်မှတ် စစ်နေသည်"),
    UPLOADING: t("Storing privately", "သီးသန့် သိမ်းနေသည်"),
    SUSPENDED: t("Suspended", "ဆိုင်းငံ့ထားသည်"),
    ARCHIVED: t("Archived", "သိမ်းဆည်းပြီး"),
  };
  const metrics: Record<string, string> = {
    merchants: t("Shops", "ဆိုင်များ"),
    ready: t("Ready", "အဆင်သင့်"),
    pending: t("Invitations", "ဖိတ်စာများ"),
    failed: t("Failed", "မအောင်မြင်"),
    processing: t("In progress", "ဆောင်ရွက်နေသည်"),
    seconds: t("Average onboarding (s)", "ပျမ်းမျှ ကြာချိန် (စက္ကန့်)"),
    build_seconds: t("Average build (s)", "တည်ဆောက်ချိန် (စက္ကန့်)"),
    blocked: t("Suspended keys", "ပိတ်ထားသော လက်မှတ်များ"),
    queued: t("Queued builds", "တန်းစီနေသည်"),
    running: t("Running builds", "တည်ဆောက်နေသည်"),
    signed: t("Active keys", "လက်မှတ်များ"),
    customer: t("Customer downloads", "ဝယ်သူ ဒေါင်းလုဒ်"),
    merchant: t("Merchant downloads", "ဆိုင်ရှင် ဒေါင်းလုဒ်"),
  };
  const titles = [
    t("Business", "လုပ်ငန်း"),
    t("Brand", "အမှတ်တံဆိပ်"),
    t("Storefront", "ဆိုင်"),
    t("Review", "စစ်ဆေးရန်"),
  ];
  useEffect(() => {
    setKey(crypto.randomUUID());
  }, []);
  async function refresh(q: string) {
    const r = await fetch("/api/factory?slug=" + encodeURIComponent(q), {
      cache: "no-store",
    });
    if (!r.ok) throw Error();
    setData(await r.json());
  }
  useEffect(() => {
    const run = () => refresh(search).catch(() => setError(true));
    run();
    const timer = setInterval(run, 7000);
    return () => clearInterval(timer);
  }, [search]);
  const field = (
    k:
      | "name"
      | "slug"
      | "display"
      | "email"
      | "category"
      | "primary"
      | "secondary",
    title: string,
    type = "text",
  ) => (
    <label>
      {title}
      <input
        name={k}
        required
        type={type}
        maxLength={k === "email" ? 254 : 48}
        pattern={k === "slug" ? "[a-z][a-z0-9]{1,61}" : undefined}
        value={spec[k]}
        onChange={(e) => set({ ...spec, [k]: e.target.value })}
      />
    </label>
  );
  const toggle = (k: "mall" | "pickup" | "existing", title: string) => (
    <label>
      <input
        name={k}
        type="checkbox"
        checked={spec[k]}
        onChange={(e) => set({ ...spec, [k]: e.target.checked })}
      />{" "}
      {title}
    </label>
  );
  async function submit(
    action: string,
    id: string,
    name: string,
    f = new FormData(),
  ) {
    setBusy(true);
    setError(false);
    setLink("");
    setQr("");
    setCaption(name);
    try {
      f.set("action", action);
      f.set("id", id);
      const r = await fetch("/api/factory", { method: "POST", body: f });
      if (!r.ok) throw Error();
      const result = await r.json();
      if (result.link) {
        setLink(result.link);
        requestAnimationFrame(() =>
          document
            .querySelector(".factoryLink")
            ?.scrollIntoView({ block: "center" }),
        );
        if (["MERCHANT", "CUSTOMER"].includes(action))
          setQr(await QRCode.toDataURL(result.link, { width: 240 }));
      }
      if (action === "create") {
        setSearch(spec.slug);
        setKey(crypto.randomUUID());
        setStep(0);
      }
      await refresh(action === "create" ? spec.slug : search);
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }
  async function file(id: string, kind: string) {
    const r = await fetch("/api/admin/android", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "download", id }),
    });
    if (!r.ok) return setError(true);
    const a = document.createElement("a");
    a.href = URL.createObjectURL(await r.blob());
    a.download = "preview." + kind.toLowerCase();
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  }
  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview);
    },
    [preview],
  );
  return (
    <main className="factory">
      <a href="/admin/app-studio">← App Studio</a>
      <h1>{t("Open a shop", "ဆိုင်အသစ်ဖွင့်ရန်")}</h1>
      <div className="factoryGrid">
        <section>
          <div className="steps">
            {titles.map((v, i) => (
              <strong key={i} aria-current={i === step ? "step" : undefined}>
                {i + 1} {v}
              </strong>
            ))}
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (step < 3) {
                setStep(step + 1);
                return;
              }
              const f = new FormData(e.currentTarget);
              f.set("spec", JSON.stringify(spec));
              void submit("create", key, spec.name, f);
            }}
          >
            <fieldset hidden={step !== 0}>
              {toggle(
                "existing",
                t(
                  "Use existing store and verified owner",
                  "ရှိပြီးသားဆိုင်နှင့် ပိုင်ရှင်",
                ),
              )}
              {field("name", t("Business name", "လုပ်ငန်းအမည်"))}
              {field(
                "slug",
                t(
                  "Permanent shop address · lowercase letters and digits",
                  "ဆိုင်လိပ်စာ · အင်္ဂလိပ်စာလုံးသေးနှင့် ဂဏန်း",
                ),
              )}
              {field("email", t("Owner email", "ပိုင်ရှင် အီးမေးလ်"), "email")}
              {field("category", t("Category", "အမျိုးအစား"))}
              <label>
                {t("Language", "ဘာသာစကား")}
                <select
                  value={spec.locale}
                  onChange={(e) => set({ ...spec, locale: e.target.value })}
                >
                  <option value="en">English</option>
                  <option value="my">မြန်မာ</option>
                </select>
              </label>
            </fieldset>
            <fieldset hidden={step !== 1} disabled={step === 0}>
              {field("display", t("Application name", "အက်ပ်အမည်"))}
              {!spec.existing && (
                <>
                  <label>
                    {t(
                      "Logo · optional, at least 96 px",
                      "လိုဂို · အနည်းဆုံး ၉၆ px",
                    )}
                    <input
                      type="file"
                      name="logo"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        setPreview(f ? URL.createObjectURL(f) : "");
                      }}
                    />
                  </label>
                  <label>
                    {t("Splash image", "အစပုံ")}
                    <input
                      type="file"
                      name="splash"
                      accept="image/png,image/jpeg,image/webp"
                    />
                  </label>
                  {field("primary", t("Main colour", "အဓိကအရောင်"), "color")}
                </>
              )}
              {field("secondary", t("Accent", "အပိုအရောင်"), "color")}
            </fieldset>
            <fieldset hidden={step !== 2}>
              {spec.existing ? (
                <p>
                  {t(
                    "Existing branding, configuration and checkout settings are preserved.",
                    "ဆိုင်ဟောင်း၏ အပြင်အဆင်ကို ထိန်းထားပါမည်။",
                  )}
                </p>
              ) : (
                <>
                  {toggle(
                    "pickup",
                    t(
                      "Cash at pickup · clear for free delivery with cash on delivery",
                      "ဆိုင်တွင်ငွေချေ · အမှန်ခြစ်ဖြုတ်ပါက အခမဲ့ပို့၍ ငွေချေ",
                    ),
                  )}
                  {toggle(
                    "mall",
                    t(
                      "Owner agreed to marketplace participation",
                      "ပိုင်ရှင်က ဈေးကွက်ပါဝင်ရန် သဘောတူပါသည်",
                    ),
                  )}
                </>
              )}
              <label>
                {t("Initial layout for new apps", "အက်ပ်အသစ် ပုံစံ")}
                <select
                  name="template"
                  value={spec.template}
                  onChange={(e) => set({ ...spec, template: e.target.value })}
                >
                  {["boutique", "catalog", "luxe", "market"].map((v) => (
                    <option key={v} value={v + ".v1"}>
                      {v}
                    </option>
                  ))}
                </select>
              </label>
            </fieldset>
            {step === 3 && (
              <>
                <h2>{spec.name}</h2>
                <p>
                  {spec.email} · {spec.category} · {spec.locale} ·{" "}
                  {spec.template}
                </p>
                {!spec.existing && (
                  <p>
                    {spec.pickup
                      ? t("Cash at pickup", "ဆိုင်တွင်ငွေချေ")
                      : t(
                          "Free delivery · cash on delivery",
                          "အခမဲ့ပို့၍ ငွေချေ",
                        )}{" "}
                    ·{" "}
                    {spec.mall
                      ? t("Marketplace enabled", "ဈေးကွက်ပါဝင်သည်")
                      : t("Store only", "ဆိုင်အတွက်သာ")}
                  </p>
                )}
                <p>
                  {spec.slug}.{root}
                  <br />
                  online.zaysine.shops.{spec.slug}.preview
                </p>
                <p>
                  {t(
                    "Private customer APK + operator AAB. Shared Merchant APK requires an approved release. New owners must accept within 48 hours.",
                    "ဝယ်သူ APK နှင့် စီမံသူ AAB ။ ဆိုင်ရှင်အက်ပ်အတွက် အတည်ပြုဗားရှင်းလိုပါသည်။ ပိုင်ရှင်က ၄၈ နာရီအတွင်း လက်ခံရပါမည်။",
                  )}
                </p>
                <p>
                  {t(
                    "Name and icon changes require a rebuild. Manage runtime settings in App Studio. Shop addresses are permanent.",
                    "အမည်နှင့်ပုံပြောင်းရန် ပြန်တည်ဆောက်ပါ။ ဆိုင်လိပ်စာ မပြောင်းနိုင်ပါ။",
                  )}
                </p>
              </>
            )}
            {step > 0 && (
              <button type="button" onClick={() => setStep(step - 1)}>
                {t("Back", "နောက်သို့")}
              </button>
            )}
            <button className="go" disabled={busy}>
              {step === 3 ? t("Provision", "စတင်ရန်") : t("Continue", "ဆက်ရန်")}
            </button>
          </form>
        </section>
        <aside>
          <div
            className="mock"
            style={{ background: spec.secondary, color: "#143831" }}
          >
            {preview && !spec.existing ? (
              <img src={preview} alt="" width={86} />
            ) : (
              <b style={{ color: spec.primary }}>{spec.name[0] || "Z"}</b>
            )}
            <h2>{spec.display || spec.name || "ZaySine"}</h2>
            <hr style={{ background: spec.primary }} />
            <small>
              {spec.slug || "shop"}.{root}
            </small>
            {spec.template.split(".")[0]}
          </div>
          {data?.stats.build_seconds && (
            <p>
              {t("Average build time", "ပျမ်းမျှ ကြာချိန်")} ·{" "}
              {data.stats.build_seconds}s
            </p>
          )}
          {data?.versions.map((v) => (
            <small key={v.version}>
              Merchant v{v.version} · {v.status}{" "}
            </small>
          ))}
        </aside>
      </div>
      {error && (
        <p role="alert">
          {t(
            "Check the shop address, verified owner and image size or refresh to check progress.",
            "ဆိုင်လိပ်စာ၊ ပိုင်ရှင်နှင့် ပုံအရွယ်အစားကို စစ်ဆေးပါ။",
          )}
        </p>
      )}
      {link && (
        <section className="factoryLink" aria-live="polite">
          <h2>{caption}</h2>
          <p>
            {qr
              ? t("Private APK link · 48 hours", "APK လင့်ခ် · ၄၈ နာရီ")
              : t(
                  "Owner only · 48 hours · deliver privately",
                  "ပိုင်ရှင်အတွက်သာ · ၄၈ နာရီ",
                )}
          </p>
          <input readOnly value={link} aria-label="Private link" />
          <button onClick={() => navigator.clipboard.writeText(link)}>
            {t("Copy link", "ကူးရန်")}
          </button>
          {qr && (
            <a download="shop-qr.png" href={qr}>
              <img alt="Download QR" src={qr} />
            </a>
          )}
        </section>
      )}
      <h2>{t("Shop handovers", "ဆိုင် လွှဲပြောင်းခြင်း")}</h2>
      <label>
        {t("Find by shop address", "ဆိုင်လိပ်စာဖြင့် ရှာရန်")}
        <input value={search} onChange={(e) => setSearch(e.target.value)} />
      </label>
      {data?.jobs.map((j) => {
        const button = (action: string, text: string) => (
          <button
            disabled={busy}
            onClick={() => submit(action, j.id, j.name + " · " + text)}
          >
            {text}
          </button>
        );
        return (
          <section key={j.id}>
            <h2>
              {j.name} · {j.slug}
            </h2>
            <p>
              <span className="factoryStatus" data-state={j.state}>
                {statuses[j.state]}
              </span>
              {statuses[j.store_status]}{" "}
              {j.state === "BUILDING" && statuses[j.progress]}{" "}
              {j.version && "v" + j.version}
              {j.failure && (
                <span>
                  {statuses[j.failure]} ·{" "}
                  {j.reason ||
                    t(
                      "Check the shop, signer and build limits before retrying.",
                      "ဆိုင်နှင့် လက်မှတ် အခြေအနေ စစ်ပြီး ပြန်ကြိုးစားပါ။",
                    )}
                </span>
              )}
            </p>
            {j.state === "INVITED" &&
              button("invite", t("Replace invitation", "ဖိတ်စာအသစ်"))}
            {j.state === "CANCELLED" &&
              button("retry", t("Resume", "ပြန်စရန်"))}
            {j.state === "FAILED" &&
              button("retry", t("Retry failed step", "ပြန်ကြိုးစားရန်"))}
            {j.state === "PARTIALLY_READY" && (
              <p>
                {t(
                  "Approve a compatible Merchant release to finish.",
                  "ဆိုင်ရှင်အက်ပ်ဗားရှင်း အတည်ပြုပါ။",
                )}
              </p>
            )}
            {j.files &&
              Object.entries(j.files).map(([k, id]) => (
                <button key={k} onClick={() => file(id, k)}>
                  {t("Download", "ဒေါင်းလုဒ်")} {k}
                </button>
              ))}
            {j.state.includes("READY") && (
              <>
                {j.files?.APK ? (
                  button("CUSTOMER", t("Customer QR", "ဝယ်သူ QR"))
                ) : (
                  <p>
                    {t(
                      "Customer APK expired or removed. Build an update to renew access.",
                      "ဝယ်သူအက်ပ် သက်တမ်းကုန်ပါပြီ။ အသစ်တည်ဆောက်ပါ။",
                    )}
                  </p>
                )}
                {j.state === "READY" &&
                  button("MERCHANT", t("Merchant QR", "ဆိုင်ရှင် QR"))}
                {button("rebuild", t("Build update", "အသစ်တည်ဆောက်ရန်"))}
              </>
            )}
            {j.state !== "CANCELLED" && (
              <>
                {button("revoke", t("Revoke links", "လင့်ခ်ပိတ်ရန်"))}
                {!j.state.includes("READY") &&
                  button("cancel", t("Cancel job", "ရပ်ရန်"))}
              </>
            )}
            {j.certificate &&
              button(
                j.suspended ? "resume" : "disable",
                j.suspended
                  ? t("Resume signing", "ပြန်ဖွင့်ရန်")
                  : t("Suspend signing", "လက်မှတ်ပိတ်ရန်"),
              )}
            <p>
              <a href={"https://" + j.slug + "." + root}>
                {t("Storefront", "ဆိုင်")}
              </a>{" "}
              ·{" "}
              <a href={"https://" + j.slug + "." + root + "/manage"}>
                {t("Management", "စီမံရန်")}
              </a>{" "}
              · <a href="/admin/merchants">{t("Manage stores", "ဆိုင်များ")}</a>
            </p>
            <small>
              {t(
                "Downloads · customer / merchant",
                "ဒေါင်းလုဒ် · ဝယ်သူ / ဆိုင်ရှင်",
              )}{" "}
              {j.customer_downloads} / {j.merchant_downloads} ·{" "}
              {j.authenticated
                ? t("Merchant signed in · ", "ဆိုင်ရှင် ဝင်ထားသည် · ")
                : ""}
              {j.product ? t("Published · ", "ထုတ်ဝေပြီး · ") : ""}
              {j.orders ? t("Orders", "အော်ဒါများ") : ""}
            </small>
          </section>
        );
      })}
      <details>
        <summary>{t("Operations", "လုပ်ငန်းအခြေအနေ")}</summary>
        <div className="factoryMetric">
          {Object.entries(data?.stats || {}).map(([k, v]) => (
            <p key={k}>
              {metrics[k] || k} · {v ?? "—"}
            </p>
          ))}
        </div>
        {!!data?.distribution.length && (
          <h3>
            {t(
              "Latest successful builds by version code",
              "နောက်ဆုံးအောင်မြင်သည့် ဗားရှင်းများ",
            )}
          </h3>
        )}
        {data?.distribution.map((v) => (
          <p key={v.version}>
            v{v.version} · {v.total}
          </p>
        ))}
        {!!data?.failures.length && (
          <h3>
            {t("Failed builds by cause", "မအောင်မြင်သည့် အကြောင်းရင်းများ")}
          </h3>
        )}
        {data?.failures.map((f) => (
          <p key={f.failure}>
            {f.failure} · {f.total}
          </p>
        ))}
      </details>
    </main>
  );
}
