"use client";
import { useState, useEffect } from "react";
import {
  Layers,
  LayoutDashboard,
  Smartphone,
  PanelsTopLeft,
  Presentation,
  Hammer,
  Package,
  Settings,
  Plus,
  ChevronRight,
  ArrowLeft,
} from "lucide-react";
import { templates, type Design } from "@/lib/studio/design";
import {
  active,
  call,
  date,
  desc,
  label,
  size,
  title,
  type T,
  type Data,
  type Project,
  type Store,
  type Build,
} from "./shared";
import { Mark } from "./phone";
import Editor from "./editor";
const go = (path: string) => (location.hash = path);
export function Gallery({
  t,
  choose,
  value,
}: {
  t: T;
  choose: (v: Design["template"]) => void;
  value?: string;
}) {
  const [screen, set] = useState("home"),
    [compare, pick] = useState<string[]>([]);
  return (
    <>
      <div className="bar">
        {["home", "my", "detail", "dark"].map((x, i) => (
          <button
            key={x}
            className={screen === x ? "on" : ""}
            onClick={() => set(x)}
          >
            {["EN", "မြန်မာ", t("Detail", "အသေးစိတ်"), t("Dark", "အမှောင်")][i]}
          </button>
        ))}
        {!!compare.length && (
          <button onClick={() => pick([])}>
            {t("Show all", "အားလုံးပြရန်")}
          </button>
        )}
      </div>
      <div className="tiles">
        {templates.map((v, i) =>
          compare.length === 2 && !compare.includes(v) ? null : (
            <div
              key={v}
              className={"panel tile " + (v === value ? "selected" : "")}
            >
              <button onClick={() => choose(v)}>
                <img
                  alt={title(v)}
                  src={"/studio/" + v.split(".")[0] + "/" + screen + ".webp"}
                />
                <h3>
                  {title(v)} {value === v ? "✓" : ""}
                </h3>
                <small>{desc(t)[i]}</small>
              </button>
              <div className="bar">
                <button className="primary" onClick={() => choose(v)}>
                  {t("Use template", "ရွေးမည်")}
                </button>
                {!value && (
                  <button
                    className={compare.includes(v) ? "on" : ""}
                    onClick={() =>
                      pick(
                        compare.includes(v)
                          ? compare.filter((a) => a !== v)
                          : [...compare, v],
                      )
                    }
                  >
                    {t("Compare", "နှိုင်းယှဉ်")}
                  </button>
                )}
              </div>
            </div>
          ),
        )}
      </div>
    </>
  );
}
export default function Studio({
  user,
  language,
}: {
  user: string;
  language: string;
}) {
  const [my, toggle] = useState(language === "my"),
    [path, route] = useState(""),
    [data, set] = useState<Data>(),
    [p, open] = useState<Project>(),
    [error, fail] = useState(""),
    [q, search] = useState(""),
    [status, filter] = useState(""),
    [template, select] = useState(""),
    [sort, order] = useState(false),
    [page, move] = useState(0),
    [demo, name] = useState(""),
    [busy, lock] = useState(false);
  const t: T = (a, b) => (my ? b : a);
  const nav = [
      "overview",
      "apps",
      "templates",
      "demos",
      "builds",
      "releases",
      "settings",
    ],
    names = [
      t("Overview", "ခြုံငုံကြည့်ရန်"),
      t("Applications", "အက်ပ်များ"),
      t("Templates", "ပုံစံများ"),
      t("Sales demos", "အရောင်းနမူနာ"),
      t("Build centre", "တည်ဆောက်မှု"),
      t("Releases", "ထုတ်ဝေမှု"),
      t("Settings", "ဆက်တင်များ"),
    ],
    icons = [
      LayoutDashboard,
      Smartphone,
      PanelsTopLeft,
      Presentation,
      Hammer,
      Package,
      Settings,
    ];
  const [view, id] = path.split("/"),
    home = view === "overview",
    creating = view === "new",
    editing = view === "edit",
    builds = ["builds", "releases"].includes(view);
  const [older, append] = useState<Build[]>([]),
    [more, canLoad] = useState(true);
  const records = Array.from(
    new Map([...(data?.builds ?? []), ...older].map((b) => [b.id, b])).values(),
  );
  async function loadMore() {
    lock(true);
    try {
      const result: Build[] = await call({
        action: "older",
        before: records.at(-1)?.id,
      });
      append([...older, ...result]);
      canLoad(result.length === 200);
    } catch (e) {
      fail((e as Error).message);
    } finally {
      lock(false);
    }
  }
  const refresh = () =>
    call({ action: "overview", build: builds ? id : undefined })
      .then(set)
      .catch((e) => fail(e.message));
  useEffect(() => {
    const change = () => {
      route(location.hash.slice(1) || "overview");
      open(undefined);
      append([]);
      canLoad(true);
      search("");
      filter("");
      select("");
      move(0);
      fail("");
      window.scrollTo(0, 0);
    };
    change();
    window.addEventListener("hashchange", change);
    return () => window.removeEventListener("hashchange", change);
  }, []);
  useEffect(() => {
    let current = true;
    if (path) refresh();
    if (editing)
      call({ action: "open", id })
        .then((r) => {
          if (current) open(r);
        })
        .catch((e) => fail(e.message));
    return () => {
      current = false;
    };
  }, [path]);
  const polling = data?.builds.some((b) => active(b.status));
  useEffect(() => {
    if (!polling || editing) return;
    const timer = setInterval(refresh, 6000);
    return () => clearInterval(timer);
  }, [polling, editing]);
  async function start(store?: string) {
    lock(true);
    try {
      const project = await call(
        store
          ? { action: "start", store }
          : { action: "demo", key: crypto.randomUUID(), name: demo },
      );
      go("edit/" + project.id + (creating && id ? "/" + id : ""));
      name("");
    } catch (e) {
      fail((e as Error).message);
    } finally {
      lock(false);
    }
  }
  const all = data?.stores.filter((s) => s.project || s.app) ?? [],
    matches = (v: string) => v.toLowerCase().includes(q.toLowerCase());
  const stores = (creating ? (data?.stores ?? []) : all).filter(
    (s) =>
      matches(
        [s.display_name, s.hostname, s.slug, s.app_name, s.draft_name].join(
          " ",
        ),
      ) &&
      (!template || s.template === template) &&
      (!status ||
        (status === "DRAFT"
          ? s.dirty
          : status === "READY"
            ? data?.builds.some((b) => b.app === s.app && b.available)
            : s.app_status === status)),
  );
  if (sort) stores.sort((a, b) => a.display_name.localeCompare(b.display_name));
  const list =
      records.filter(
        (b) =>
          matches(b.name + " " + b.merchant) &&
          (!status ||
            (status === "EXPIRED"
              ? b.status === "SUCCEEDED" && !b.available
              : b.status === status)) &&
          (view !== "releases" || b.status === "SUCCEEDED"),
      ) ?? [],
    detail = data?.builds.find((b) => b.id === id);
  const count = builds ? list.length : stores.length;
  const languageButton = (
    <button onClick={() => toggle(!my)}>{my ? "English" : "မြန်မာ"}</button>
  );
  const create = (
    <button className="primary" onClick={() => go("new")}>
      <Plus />
      {t("Create app", "အက်ပ်ဖန်တီးရန်")}
    </button>
  );
  return (
    <div className="zs" lang={my ? "my" : "en"}>
      {!editing && (
        <aside>
          <strong>
            <Layers /> ZaySine
          </strong>
          <small>APP STUDIO</small>
          {nav.map((v, i) => {
            const Icon = icons[i];
            return (
              <button
                key={v}
                className={view === v ? "on" : ""}
                onClick={() => go(v)}
              >
                <Icon />
                {names[i]}
              </button>
            );
          })}
          <a href="/admin">
            <ArrowLeft />
            {t("Administration", "စီမံခန့်ခွဲမှု")}
          </a>
        </aside>
      )}
      <div className="work">
        <div className="top">
          <b>App Studio</b>
          <ChevronRight />
          {names[nav.indexOf(view)] ||
            (editing
              ? t("Editor", "တည်းဖြတ်ရန်")
              : t("Create app", "အက်ပ်ဖန်တီးရန်"))}
          <span />
          {languageButton}
          <b>{user}</b>
        </div>
        {error && (
          <div role="alert">
            {error} ·{" "}
            <button onClick={() => go("overview")}>
              {t("Overview", "ခြုံငုံကြည့်ရန်")}
            </button>
          </div>
        )}
        {editing ? (
          p ? (
            <Editor initial={p} t={t} preset={path.split("/")[2]} />
          ) : (
            "…"
          )
        ) : !data ? (
          "…"
        ) : (
          <div className="wrap">
            {home ? (
              <>
                <div className="hero">
                  <small>ANDROID / CUSTOMER APPS</small>
                  <h1>{t("Build your storefront", "သင့်ဆိုင်ကို ဖန်တီးပါ")}</h1>
                  <p>
                    {t(
                      "Start with a merchant or present a sample shop.",
                      "ဆိုင်ရွေးပါ သို့မဟုတ် နမူနာပြပါ။",
                    )}
                  </p>
                  <div className="bar">
                    {create}
                    <button onClick={() => go("demos")}>
                      <Presentation />
                      {t("Quick Demo", "အမြန်နမူနာ")}
                    </button>
                  </div>
                  {["boutique", "market"].map((v) => (
                    <img key={v} alt="" src={"/studio/" + v + "/home.webp"} />
                  ))}
                </div>
                <div className="tiles stats">
                  {[
                    all.length,
                    all.filter((s) => s.dirty).length,
                    data.builds.filter((b) => active(b.status)).length,
                    data.usage.available,
                  ].map((n, i) => (
                    <button
                      key={i}
                      onClick={() =>
                        go(["apps", "apps", "builds", "releases"][i])
                      }
                    >
                      <small>
                        {
                          [
                            names[1],
                            label("DRAFT", t),
                            label("RUNNING", t),
                            t("Downloads", "ဖိုင်များ"),
                          ][i]
                        }
                      </small>
                      <h2>{n}</h2>
                    </button>
                  ))}
                </div>
                <div className="bar">
                  <h2>{t("Recent apps", "လတ်တလောအက်ပ်များ")}</h2>
                  <button onClick={() => go("apps")}>{names[1]} →</button>
                </div>
              </>
            ) : (
              <div className="bar">
                <h1>
                  {names[nav.indexOf(view)] ||
                    t("1 · Select merchant", "၁ · ဆိုင်ရွေးပါ")}{" "}
                  {creating && id && title(id)}
                </h1>
                {view === "apps" && create}
              </div>
            )}
            {creating && (
              <p>
                {t(
                  "Select an active merchant with a verified address and owner. Manage opens an existing project.",
                  "အတည်ပြုပြီးသောဆိုင်ကို ရွေးပါ။",
                )}
              </p>
            )}
            {view === "templates" && (
              <Gallery t={t} choose={(v) => go("new/" + v)} />
            )}
            {(creating || view === "apps" || (builds && !detail)) && (
              <div className="bar">
                <input
                  type="search"
                  placeholder={t(
                    "Search merchants or apps",
                    "ဆိုင် သို့မဟုတ် အက်ပ်ရှာပါ",
                  )}
                  value={q}
                  onChange={(e) => {
                    search(e.target.value);
                    move(0);
                  }}
                />
                <select
                  value={status}
                  onChange={(e) => {
                    filter(e.target.value);
                    move(0);
                  }}
                >
                  <option value="">
                    {t("All statuses", "အခြေအနေအားလုံး")}
                  </option>
                  {(builds
                    ? [
                        "QUEUED",
                        "RUNNING",
                        "SUCCEEDED",
                        "FAILED",
                        "CANCELLED",
                        "EXPIRED",
                      ]
                    : ["ACTIVE", "DRAFT", "SUSPENDED", "READY"]
                  ).map((s) => (
                    <option key={s} value={s}>
                      {s === "EXPIRED"
                        ? t("Expired files", "သက်တမ်းကုန်")
                        : s === "READY"
                          ? "Downloads"
                          : label(s, t)}
                    </option>
                  ))}
                </select>
                <button
                  onClick={() => {
                    filter("");
                    search("");
                    select("");
                    move(0);
                    order(false);
                  }}
                >
                  {t("Clear filters", "ပြန်စရန်")}
                </button>
                {!builds && (
                  <>
                    <select
                      value={template}
                      onChange={(e) => {
                        select(e.target.value);
                        move(0);
                      }}
                    >
                      <option value="">{names[2]}</option>
                      {templates.map((v) => (
                        <option key={v} value={v}>
                          {title(v)}
                        </option>
                      ))}
                    </select>
                    <button onClick={() => order(!sort)}>
                      {sort ? "A–Z" : t("Recent", "လတ်တလော")}
                    </button>
                  </>
                )}
              </div>
            )}
            {(home || creating || view === "apps") && (
              <div className="panel">
                {stores.slice(page, page + (home ? 5 : 10)).map((s) => (
                  <div key={s.id} className="row">
                    <Mark
                      name={s.display_name}
                      bg={s.color}
                      asset={s.icon}
                      project={s.project}
                    />
                    <div>
                      <b>{s.draft_name || s.app_name || s.display_name}</b>
                      <small>
                        {s.display_name} ·{" "}
                        {!s.owned
                          ? "Owner required"
                          : s.maintenance
                            ? "Maintenance"
                            : s.hostname || s.status}
                      </small>
                    </div>
                    {view === "apps" && s.app && (
                      <Portfolio store={s} records={records} t={t} />
                    )}
                    <span>{title(s.template)}</span>
                    <em>
                      {label(s.dirty ? "DRAFT" : s.app_status || s.status, t)}
                    </em>
                    <button
                      disabled={
                        busy ||
                        !s.owned ||
                        s.status !== "ACTIVE" ||
                        s.maintenance ||
                        !s.hostname ||
                        (!!s.app_status &&
                          !["DRAFT", "ACTIVE"].includes(s.app_status))
                      }
                      onClick={() => start(s.id)}
                    >
                      {s.project || s.app
                        ? t("Manage", "စီမံရန်")
                        : t("Select", "ရွေးရန်")}{" "}
                      <ChevronRight />
                    </button>
                  </div>
                ))}
              </div>
            )}
            {view === "demos" && (
              <>
                <p>
                  {t(
                    "Use sample products only. Private previews expire automatically.",
                    "နမူနာများသာ အသုံးပြုပါ။",
                  )}
                </p>
                <form
                  className="bar"
                  onSubmit={(e) => {
                    e.preventDefault();
                    start();
                  }}
                >
                  <input
                    required
                    maxLength={48}
                    placeholder={t("Shop name", "ဆိုင်အမည်")}
                    value={demo}
                    onChange={(e) => name(e.target.value)}
                  />
                  <button disabled={busy} className="primary">
                    <Plus />
                    {t("Quick Demo", "အမြန်နမူနာ")}
                  </button>
                </form>
                {data.demos
                  .filter(
                    (d) => !d.revoked && Date.parse(d.expires!) > Date.now(),
                  )
                  .map((d) => (
                    <div className="row panel" key={d.id}>
                      <b>{d.design.name}</b>
                      {title(d.design.template)}
                      <small>{date(d.expires!)}</small>
                      <button onClick={() => go("edit/" + d.id)}>
                        {t("Open", "ဖွင့်ရန်")}
                      </button>
                    </div>
                  ))}
              </>
            )}
            {builds &&
              (detail ? (
                <Job
                  key={detail.id}
                  store={data.stores.find((s) => s.app === detail.app)}
                  b={detail}
                  t={t}
                  refresh={refresh}
                />
              ) : (
                list.slice(page, page + 10).map((b) => (
                  <button
                    key={b.id}
                    className="row panel"
                    onClick={() => go(view + "/" + b.id)}
                  >
                    <div>
                      <b>{b.name}</b>
                      <small>
                        {b.merchant} · {date(b.created)} · {b.actor} · Android ·{" "}
                        {b.outputs.join(" + ")}
                      </small>
                    </div>
                    v{b.version_name} ({b.version}){" "}
                    <em>{label(b.status, t)}</em>
                    {b.available} {t("files", "ဖိုင်")}
                    <ChevronRight />
                  </button>
                ))
              ))}
            {!detail &&
              (home || builds || creating || view === "apps") &&
              (!count ? (
                <p>{t("No results yet", "ရလဒ်မရှိပါ")}</p>
              ) : (
                !home &&
                count > 10 && (
                  <div className="bar">
                    <button disabled={!page} onClick={() => move(page - 10)}>
                      ←
                    </button>
                    {page + 1} / {count}
                    <button
                      disabled={page + 10 >= count}
                      onClick={() => move(page + 10)}
                    >
                      →
                    </button>
                  </div>
                )
              ))}
            {builds && !detail && more && records.length >= 200 && (
              <button disabled={busy} onClick={loadMore}>
                {t("Load older builds", "အဟောင်းများကြည့်ရန်")}
              </button>
            )}
            {view === "settings" && (
              <div className="panel">
                <h2>
                  {t("Development builds", "စမ်းသပ်တည်ဆောက်မှု")} · Android
                </h2>
                <p className="notice">
                  {data.settings.ready
                    ? t("Provider configured", "ပြင်ဆင်ပြီး")
                    : t(
                        "Provider unavailable. Check source, storage and credentials.",
                        "တည်ဆောက်မှု မရနိုင်ပါ။",
                      )}{" "}
                  · {data.settings.provider}{" "}
                  {data.settings.fixture
                    ? t("· Fixtures only", "· နမူနာသာ")
                    : ""}{" "}
                  · {date(data.settings.checkedAt)}
                </p>
                <small>
                  {t(
                    "Configuration checked only. Live provider and worker unverified. Confirm HTTPS transfer and run a test build.",
                    "ဆက်တင်များကိုသာ စစ်ထားသည်။ HTTPS ပုံပို့ခြင်းကိုစစ်ပြီး စမ်းသပ်တည်ဆောက်ပါ။",
                  )}
                </small>
                {data.settings.signing === "EPHEMERAL_DEVELOPMENT" && (
                  <p>
                    {t(
                      "Temporary signing may prevent upgrades. Configure a stable preview profile first.",
                      "ယာယီလက်မှတ်ဖြင့် အဆင့်မြှင့်မရနိုင်ပါ။ တည်မြဲသောလက်မှတ်ကို သတ်မှတ်ပါ။",
                    )}
                  </p>
                )}
                {[
                  [
                    t("Android engine", "အက်ပ်တည်ဆောက်မှု"),
                    data.settings.source
                      ? t("Development only", "စမ်းသပ်ရန်သာ")
                      : t("Not configured", "မသတ်မှတ်ရသေးပါ"),
                  ],
                  [
                    t("GitHub workflow", "GitHub လုပ်ငန်းစဉ်"),
                    data.settings.github
                      ? t("Verification needed", "စစ်ဆေးရန်လိုသည်")
                      : t("Not configured", "မသတ်မှတ်ရသေးပါ"),
                  ],
                  [
                    t(
                      "Private transfer · verify runner access",
                      "သီးသန့်ပုံပို့ခြင်း",
                    ),
                    data.settings.github && !data.settings.fixture
                      ? t("Verification needed", "စစ်ဆေးရန်လိုသည်")
                      : t("Unavailable", "မရနိုင်ပါ"),
                  ],
                  [
                    t("Signing profile", "လက်မှတ်အမျိုးအစား"),
                    label(data.settings.signing, t),
                  ],
                  [
                    t("Production signing", "ထုတ်လုပ်ရေး လက်မှတ်"),
                    t("Unavailable", "မရနိုင်ပါ"),
                  ],
                  [
                    t("Build worker · check queue", "လုပ်ငန်းစဉ်များကို စစ်ပါ"),
                    t("Verification needed", "စစ်ဆေးရန်လိုသည်"),
                  ],
                  [
                    t("Artifact downloads", "ဖိုင်ရယူရန်"),
                    data.settings.storageReady
                      ? t("Development only", "စမ်းသပ်ရန်သာ")
                      : t("Not configured", "မသတ်မှတ်ရသေးပါ"),
                  ],
                  [
                    t("Storage", "သိုလှောင်မှု"),
                    data.settings.storage + " · " + size(data.usage.bytes),
                  ],
                  [
                    t("Downloads", "ဖိုင်များ"),
                    data.usage.available +
                      " · " +
                      data.usage.expiring +
                      t(
                        " expire within 72h",
                        " ခု ၇၂ နာရီအတွင်း သက်တမ်းကုန်မည်",
                      ),
                  ],
                  [t("Builds this month", "ယခုလ"), data.usage.month],
                  [t("Daily limit", "တစ်ရက်ကန့်သတ်ချက်"), data.settings.limit],
                  [
                    t("Concurrent jobs", "တစ်ပြိုင်နက်လုပ်ငန်းများ"),
                    data.settings.concurrency,
                  ],
                  [t("Cooldown", "စောင့်ချိန်"), data.settings.cooldown + " s"],
                  [
                    t("APK / AAB retention", "APK / AAB သိုလှောင်ချိန်"),
                    data.settings.apkDays +
                      " / " +
                      data.settings.aabDays +
                      t(" days", " ရက်"),
                  ],
                  [
                    t(
                      "Demos / shared links",
                      "နမူနာနှင့် မျှဝေထားသောလင့်ခ်များ",
                    ),
                    t("14 days / 24 hours", "၁၄ ရက် / ၂၄ နာရီ"),
                  ],
                ].map(([k, v]) => (
                  <div className="row" key={k}>
                    <b>{k}</b>
                    {v}
                  </div>
                ))}{" "}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
function Job({
  b,
  t,
  refresh,
  store,
}: {
  store?: Store;
  b: Build;
  t: T;
  refresh: () => void;
}) {
  const [files, set] = useState<any[]>([]),
    [events, log] = useState<any[]>([]),
    [info, inspect] = useState<any>(),
    [error, fail] = useState("");
  useEffect(() => {
    Promise.all(
      ["artifacts", "events", "inspect"].map((action) =>
        call({ action, id: b.id }, true),
      ),
    )
      .then(([f, e, i]) => {
        set(f);
        log(e);
        inspect(i[0]);
      })
      .catch((e) => fail(e.message));
  }, [b.id, b.status, b.updated]);
  async function act(action: string, id = b.id) {
    try {
      let r = await call(
        {
          action,
          id,
          ...(action === "retry" ? { key: crypto.randomUUID() } : {}),
        },
        true,
      );
      if (r?.id) go("builds/" + r.id);
      refresh();
    } catch (e) {
      fail((e as Error).message);
    }
  }
  return (
    <div className="panel">
      <button onClick={() => go("builds")}>
        ← {t("All builds", "တည်ဆောက်မှုအားလုံး")}
      </button>
      <h2>
        {b.name} · {b.version_name} ({b.version})
      </h2>
      <p>
        {b.provider} · {b.actor} · {date(b.created)} · {b.outputs.join(" + ")}
      </p>
      <em>{label(b.status, t)}</em> {info?.progress && String(info.progress)}{" "}
      {b.failure && (
        <p role="alert">
          {b.failure} ·{" "}
          {t(
            "Check the approved source and build settings before retrying.",
            "ပြန်မစမီ ဆက်တင်များကို စစ်ဆေးပါ။",
          )}
        </p>
      )}
      <p>
        {t("Development signing", "စမ်းသပ်လက်မှတ်")} ·{" "}
        {Math.max(
          0,
          Math.round((Date.parse(b.updated) - Date.parse(b.created)) / 1000),
        )}{" "}
        s {t("to last update", "နောက်ဆုံးပြင်ဆင်မှုအထိ")}
      </p>
      {info?.manifest && (
        <div className="notice">
          <b>
            Android · {info.manifest.channel} · {title(info.manifest.template)}
          </b>
          <small>{info.manifest.installation}</small>
          <p>
            {t("Configuration revision", "ဆက်တင်ဗားရှင်း")}{" "}
            {info.manifest.revision} · {t("Current", "လက်ရှိ")}{" "}
            {store?.revision ?? "—"}
          </p>
          {store?.project && (
            <button onClick={() => go("edit/" + store.project)}>
              {t("Open editor", "တည်းဖြတ်ရန်")}
            </button>
          )}
        </div>
      )}
      {events.map((e, i) => (
        <div key={i} className="row">
          {label(e.status, t)} <small>{date(e.occurred)}</small>
        </div>
      ))}
      {["QUEUED", "RUNNING"].includes(b.status) && (
        <button
          onClick={() =>
            confirm(t("Cancel build?", "တည်ဆောက်မှု ပယ်ဖျက်မလား။")) &&
            act("cancel")
          }
        >
          {t("Cancel", "ပယ်ဖျက်ရန်")}
        </button>
      )}
      {b.status === "FAILED" && (
        <button onClick={() => act("retry")}>
          {t("Retry", "ထပ်ကြိုးစားရန်")}
        </button>
      )}
      {files.map((f) => (
        <div key={f.id}>
          <div className="row">
            <button className="primary" onClick={() => act("download", f.id)}>
              {t("Download", "ရယူရန်")} {f.kind}
            </button>
            {size(f.bytes)} · {t("Expires", "သက်တမ်းကုန်ချိန်")}{" "}
            {date(f.expires)}
          </div>
          <details>
            <summary>{f.filename}</summary>SHA-256 {f.digest}
            <br />
            {t("Certificate", "လက်မှတ်")} {f.certificate}
            <a
              download={f.filename + ".sha256"}
              href={
                "data:text/plain;charset=utf-8," +
                encodeURIComponent(f.digest + "  " + f.filename + "\n")
              }
            >
              SHA-256 ↓
            </a>
          </details>
        </div>
      ))}
      {b.status === "SUCCEEDED" && !files.length && (
        <p>
          {t(
            "No current downloads. Files may have expired. Reopen the app to review a new build.",
            "ဖိုင်သက်တမ်း ကုန်နိုင်ပါသည်။ ထပ်တည်ဆောက်ရန် အက်ပ်ကို ပြန်ဖွင့်ပါ။",
          )}
        </p>
      )}
      <details>
        <summary>{t("Technical details", "နည်းပညာအချက်အလက်")}</summary>
        <pre>{JSON.stringify(info, null, 2)}</pre>
      </details>
      {error}
    </div>
  );
}

function Portfolio({
  store,
  records,
  t,
}: {
  store: Store;
  records: Build[];
  t: T;
}) {
  const latest = records.find((b) => b.app === store.app),
    ready = records.find(
      (b) => b.app === store.app && b.status === "SUCCEEDED",
    );
  return (
    <details>
      <summary>Android · {latest ? label(latest.status, t) : "—"}</summary>
      <small>
        {t("Published revision", "ထုတ်ဝေပြီး")} {store.revision ?? "—"} ·{" "}
        {store.updated && date(store.updated)}
      </small>
      {latest && (
        <button onClick={() => go("builds/" + latest.id)}>
          {t("Latest build", "နောက်ဆုံးတည်ဆောက်မှု")} · {latest.version_name} (
          {latest.version})
        </button>
      )}
      {ready && (
        <button onClick={() => go("releases/" + ready.id)}>
          {t("Preview", "နမူနာ")} · {date(ready.updated)} · {ready.available}{" "}
          {t("files", "ဖိုင်")}
        </button>
      )}
    </details>
  );
}
