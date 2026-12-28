"use client";
import { useEffect, useState, type CSSProperties } from "react";
import {
  ArrowLeft,
  Search,
  UserRound,
  House,
  Info,
  Signal,
  Wifi,
  BatteryFull,
  Sun,
  Moon,
  Maximize2,
  X,
  Heart,
  ChevronRight,
  LayoutGrid,
} from "lucide-react";
import { catalogues, type Design } from "@/lib/studio/design";
import { call, type T } from "./shared";
export function Mark({
  asset,
  project,
  name,
  bg,
  mask = "",
}: {
  asset?: string | null;
  project?: string | null;
  name: string;
  bg: string;
  mask?: string;
}) {
  const [src, set] = useState("");
  useEffect(() => {
    set("");
    if (!asset || !project || asset.startsWith("data:")) return;
    let disposed = false,
      url = "";
    call({ action: "asset", id: project, asset })
      .then((result) => {
        url = result;
        if (!disposed) set(result);
        else URL.revokeObjectURL(url);
      })
      .catch(() => {});
    return () => {
      disposed = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [asset, project]);
  const link = asset?.startsWith("data:") ? asset : src;
  return (
    <span className={"zs-mark " + mask} style={{ background: bg }}>
      {link ? <img alt="" src={link} /> : name.charAt(0).toUpperCase()}
    </span>
  );
}
const pics = [
  [3, 4, 2, 6],
  [19, 23, 26, 27],
  [38, 48, 49, 44],
  [52, 53, 72, 67],
];
const names = [
  ["Linen edit", "Summer set", "City dress", "Soft knit"],
  ["Studio sound", "Wireless audio", "Nova S6", "Lite M2"],
  ["Daily ritual", "Leaf concentrate", "Cloud cream", "Velvet powder"],
  ["Fresh picks", "Oranges", "Red apples", "Tomato pizza"],
];
const burmese = [
  ["လီနင် ဖက်ရှင်", "နွေဝတ်စုံ", "ဂါဝန်", "အင်္ကျီ"],
  ["အသံစနစ်", "နားကြပ်", "ဖုန်း", "စမတ်ဖုန်း"],
  ["အလှအပ", "အရွက်အနှစ်", "ခရင်မ်", "ပေါင်ဒါ"],
  ["လတ်ဆတ်သော အသီးအနှံ", "လိမ္မော်သီး", "ပန်းသီး", "ပီဇာ"],
];
export function Phone({
  d,
  project,
  shared = false,
  mode = "home",
  onExit,
}: {
  d: Design;
  project?: string;
  shared?: boolean;
  mode?: string;
  onExit?: () => void;
}) {
  const [lang, setLang] = useState(d.locale),
    [dark, setDark] = useState(false),
    [wide, setWide] = useState(false),
    [page, go] = useState(mode),
    [full, max] = useState(shared),
    [item, select] = useState(0),
    [filter, search] = useState("");
  useEffect(() => go(mode), [mode]);
  useEffect(() => setLang(d.locale), [d.locale]);
  useEffect(() => {
    function esc(e: KeyboardEvent) {
      if (e.key === "Escape" && full) {
        max(false);
        onExit?.();
      }
    }
    if (!shared) window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [full, shared, onExit]);
  const t: T = (a, b) => (lang === "my" ? b : a),
    cat = catalogues.indexOf(d.catalogue),
    products = (lang === "my" ? burmese : names)[cat],
    pic = (i: number) => "/studio/shop" + pics[cat][i] + ".webp";
  const [boutique, catalog, luxe, market] = [
    "boutique",
    "catalog",
    "luxe",
    "market",
  ].map((s) => d.template.startsWith(s));
  const card = (i: number) => (
    <button
      key={i}
      className="zs-card"
      onClick={() => {
        select(i);
        go("detail");
      }}
    >
      <img src={pic(i)} alt="" />
      <span>
        {products[i]}
        <strong>{(i + 1) * 12500} Ks</strong>
      </span>
    </button>
  );
  const mark = (
    <Mark
      asset={d.header ?? d.logo}
      name={d.name}
      project={project}
      bg={d.primary}
    />
  );
  return (
    <div className={"zs-canvas " + (full ? "zs-full" : "")}>
      <div className="zs-controls">
        <button
          aria-label="English preview"
          className={lang === "en" ? "on" : ""}
          onClick={() => setLang("en")}
        >
          EN
        </button>
        <button
          aria-label="Burmese preview"
          className={lang === "my" ? "on" : ""}
          onClick={() => setLang("my")}
        >
          မြန်မာ
        </button>
        <button aria-label="Toggle dark preview" onClick={() => setDark(!dark)}>
          {dark ? <Sun /> : <Moon />}
        </button>
        <button onClick={() => setWide(!wide)}>
          {wide ? "390" : "320"} dp
        </button>
        {!shared && (
          <button
            aria-label={full ? "Close presentation" : "Present"}
            onClick={() => {
              max(!full);
              if (full) onExit?.();
            }}
          >
            {full ? <X /> : <Maximize2 />}
          </button>
        )}
      </div>
      <div
        className={
          "zs-phone " +
          (dark ? "dark " : "") +
          (wide ? "wide " : "") +
          d.template.split(".")[0]
        }
        lang={lang}
        style={{ "--brand": d.primary, "--tint": d.secondary } as CSSProperties}
      >
        <div className="zs-signal">
          <b>9:41</b>
          <i />
          <span>
            <Signal />
            <Wifi />
            <BatteryFull />
          </span>
        </div>
        <div className="zs-screen" key={page}>
          {page !== "home" && (
            <button className="zs-back" onClick={() => go("home")}>
              <ArrowLeft />
              {d.name}
            </button>
          )}
          {page === "home" &&
            d.sections
              .filter((b) => b.visible !== false)
              .map((b) => {
                const heading = b.heading?.[lang];
                switch (b.type) {
                  case "Header":
                    return (
                      <div className="zs-phone-title" key={b.id}>
                        {mark}
                        <b>{d.name}</b>
                        <button aria-label="Details" onClick={() => go("info")}>
                          <Info />
                        </button>
                      </div>
                    );
                  case "Search":
                    return (
                      <button
                        key={b.id}
                        className="zs-search"
                        onClick={() => go("list")}
                      >
                        <Search />
                        {t("Search products", "ပစ္စည်းရှာပါ")}
                      </button>
                    );
                  case "Feature":
                    return (
                      <button
                        key={b.id}
                        className="zs-banner"
                        style={{
                          backgroundImage:
                            "linear-gradient(transparent 25%,#151410ad), url(" +
                            pic(0) +
                            ")",
                        }}
                        onClick={() => go("list")}
                      >
                        <b>{heading || products[0]}</b>
                        {t("Explore collection", "စုစည်းမှုကြည့်ရန်")} →
                      </button>
                    );
                  case "Categories":
                    return (
                      <div key={b.id}>
                        <div className="zs-caption">
                          {t(
                            market ? "Categories" : "Collections",
                            "အမျိုးအစားများ",
                          )}
                          <ChevronRight />
                        </div>
                        <div className="zs-cats">
                          {products.map((name, i) => (
                            <button
                              key={i}
                              onClick={() => {
                                search(name);
                                go("list");
                              }}
                            >
                              <img alt="" src={pic(i)} />
                              {name}
                            </button>
                          ))}
                        </div>
                      </div>
                    );
                  case "Products":
                    return (
                      <div key={b.id}>
                        <button
                          className="zs-caption"
                          onClick={() => {
                            search("");
                            go("list");
                          }}
                        >
                          {heading ||
                            t(
                              b.source === "offers"
                                ? "Special offers"
                                : "New arrivals",
                              b.source === "offers"
                                ? "အထူးကမ်းလှမ်းချက်များ"
                                : "အသစ်ရောက်ရှိမှု",
                            )}
                          <ChevronRight />
                        </button>
                        <div className={"zs-products " + (b.variant || "grid")}>
                          {products
                            .slice(0, b.maxItems ?? 4)
                            .map((_, i) => card(i))}
                        </div>
                      </div>
                    );
                  case "Information":
                    return (
                      <button
                        className="zs-caption"
                        key={b.id}
                        onClick={() => go("info")}
                      >
                        {t("Store details", "ဆိုင်အချက်အလက်")}
                        <ChevronRight />
                      </button>
                    );
                }
              })}
          {page === "detail" && (
            <>
              <img className="zs-detail" alt="" src={pic(item)} />
              <h3>{products[item]}</h3>
              <b>{(item + 1) * 12500} Ks</b>
              <p>
                {t("Sample item · Preview only", "နမူနာပစ္စည်း · ကြည့်ရန်သာ")}
              </p>
            </>
          )}
          {page === "list" && (
            <>
              <input
                aria-label="Product search"
                value={filter}
                onChange={(e) => search(e.target.value)}
                placeholder={t("Search products", "ရှာရန်")}
              />
              <div className="zs-products">
                {products.map(
                  (p, i) =>
                    p.toLowerCase().includes(filter.toLowerCase()) && card(i),
                )}
              </div>
            </>
          )}
          {page === "info" && (
            <div className="zs-intro">
              {mark}
              <h3>{d.name}</h3>
              {t(
                "Store information · Sample storefront",
                "ဆိုင်အချက်အလက် · နမူနာဆိုင်",
              )}
            </div>
          )}
          {page === "account" && (
            <div className="zs-intro">
              <UserRound size={36} />
              <h3>{t("Guest account", "ဧည့်သည်အကောင့်")}</h3>
              {t(
                "Sign-in is unavailable in this preview.",
                "နမူနာတွင် ဝင်ရောက်၍မရပါ။",
              )}
            </div>
          )}
          {["launcher", "splash"].includes(page) && (
            <div className="zs-intro">
              <Mark
                asset={
                  page === "launcher" ? d.launcher : d.splash || d.launcher
                }
                project={project}
                name={d.name}
                bg={d.background}
              />
              <h3>{d.name}</h3>
            </div>
          )}
        </div>
        <div className="zs-dock">
          {[House, LayoutGrid, UserRound].map((Icon, i) => (
            <button
              key={i}
              onClick={() => {
                search("");
                go(["home", "list", "account"][i]);
              }}
            >
              <Icon />
              {
                [
                  t("Home", "ပင်မ"),
                  t("Browse", "ကြည့်ရန်"),
                  t("Account", "အကောင့်"),
                ][i]
              }
            </button>
          ))}
        </div>
      </div>
      <small>
        {t(
          "Interactive preview · Sample products & prices",
          "နမူနာပစ္စည်းများနှင့် ဈေးနှုန်းများ",
        )}
      </small>
    </div>
  );
}
