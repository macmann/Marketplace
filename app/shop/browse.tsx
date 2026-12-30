import { signal } from "@/lib/market/analytics";
import { notFound } from "next/navigation";
import { z } from "zod";
import { query } from "@/lib/db";
import { locale } from "@/lib/i18n";
import { flag, defaults } from "@/lib/orders/model";
import { list } from "@/lib/catalogue/read";
import { recordMetric } from "@/lib/metrics";
import { eligible, image, search, type Filter } from "@/lib/market/search";
import { principals } from "@/lib/market/session";
import { labels } from "@/lib/market/checkout";
import { QuickAdd, Buy, Clear, Save } from "./actions";
import Checkout from "./checkout";
type Rows = Awaited<ReturnType<typeof search>>;
type Row = Rows[number];
export type Props = {
  params: Promise<{ path?: string[] }>;
  searchParams: Promise<Filter>;
};
const money = (n: number | string) => Number(n).toLocaleString("en-US");
const copy = (my: boolean) => (en: string, bur: string) => (my ? bur : en);
const checkout = () => flag("CHECKOUT") && flag("MARKETPLACE_CHECKOUT");
export function MarketNav({ my }: { my: boolean }) {
  const t = copy(my);
  if (!flag("MARKETPLACE")) return null;
  return (
    <div className="mz-nav wrap">
      <a href="/shop">{t("Shop", "ဈေးဝယ်ရန်")}</a>
      <a href="/shops">{t("Shops", "ဆိုင်များ")}</a>
      <a href="/#discover">{t("Buy & sell", "အရောင်းအဝယ်")}</a>
      <a href="/free">{t("Giveaways", "အခမဲ့")}</a>
      <a href="/shop/saved">{t("Saved", "သိမ်းထားသည်")}</a>
      {checkout() && (
        <>
          <a href="/shop/cart">{t("Cart", "ဈေးခြင်း")}</a>
          <a href="/shop/orders">{t("My orders", "အော်ဒါများ")}</a>
        </>
      )}
    </div>
  );
}
function Grid({
  rows,
  my,
  shops = false,
}: {
  rows: Rows;
  my: boolean;
  shops?: boolean;
}) {
  const t = copy(my);
  return (
    <div className={shops ? "mz-grid mz-shops" : "mz-grid"}>
      {rows.map((p) =>
        shops ? (
          <a className="mz-brand" key={p.store} href={"/shops/" + p.slug}>
            {p.has_logo ? (
              <img
                loading="lazy"
                src={image(p.store, "", "logo")}
                alt=""
                width="62"
                height="62"
              />
            ) : (
              <b>{Array.from(String(p.seller))[0]}</b>
            )}
            <span>
              <strong>{p.seller}</strong>
              <small>
                {[p.kind, my ? p.region_my : p.region]
                  .filter(Boolean)
                  .join(" · ")}
              </small>
              <small>
                {p.products}{" "}
                {t(p.products === 1 ? "product" : "products", "ပစ္စည်းများ")} →
              </small>
            </span>
          </a>
        ) : (
          <a key={p.id} href={"/shop/" + p.id} className="mz-card">
            <div>
              <img loading="lazy" src={image(p.store, p.asset)} alt="" />
              {!p.live ? (
                <span>{t("Sold out", "ကုန်ပြီ")}</span>
              ) : (
                Number(p.original) > Number(p.high) &&
                Math.floor(100 * (1 - p.high / p.original)) > 0 && (
                  <span>−{Math.floor(100 * (1 - p.high / p.original))}%</span>
                )
              )}
            </div>
            <small>{p.seller}</small>
            <strong>{p.translations?.[my ? "my" : "en"] || p.name}</strong>
            <b>
              {money(p.low)}
              {p.high !== p.low && " – " + money(p.high)} MMK
            </b>{" "}
            {Number(p.original) > Number(p.high) && (
              <del>{money(p.original)}</del>
            )}
            <small>
              {p.methods
                .map((m: string) =>
                  m === "pickup"
                    ? t("Pickup", "ဆိုင်ယူ")
                    : t("Delivery", "ပို့ဆောင်"),
                )
                .join(" · ")}
            </small>
          </a>
        ),
      )}
    </div>
  );
}
async function marks(kind: string) {
  const ids = await principals();
  return ids.length
    ? (
        await query(
          "select target,max(touched) from market_marks where principal=any($1::text[]) and kind=$2 group by target order by max(touched) desc limit 100",
          [kind === "recent" ? ids.slice(0, 1) : ids, kind],
        )
      ).map((r) => r.target as string)
    : [];
}
async function Recent({ my }: { my: boolean }) {
  const ids = await marks("recent");
  if (!ids.length) return null;
  const rows = await search({}, "products", ids, 12);
  return (
    <>
      <div className="mz-row">
        <h2>{copy(my)("Recently viewed", "မကြာမီကြည့်ခဲ့သည်")}</h2>
        <Clear my={my} />
      </div>
      <Grid
        my={my}
        rows={rows.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id))}
      />
    </>
  );
}
async function Saved({ my }: { my: boolean }) {
  const t = copy(my);
  return (
    <>
      <h1>{t("Saved", "သိမ်းထားသည်")}</h1>
      <a href="/account/favorites">
        {t("Individual listing favourites", "တစ်ဦးချင်း ကြော်ငြာများ")} →
      </a>
      {await Promise.all(
        ["product", "store"].map(async (kind) => {
          const ids = await marks(kind),
            shops = kind === "store";
          const rows = ids.length
            ? await search({}, shops ? "shops" : "products", ids, 100)
            : [];
          return (
            <div key={kind}>
              <h2>
                {shops ? t("Shops", "ဆိုင်များ") : t("Products", "ပစ္စည်းများ")}
              </h2>
              {!ids.length && <p>{t("Nothing saved yet.", "မသိမ်းရသေးပါ")}</p>}
              {ids.map((id) => {
                const r = rows.find((p) => (shops ? p.store : p.id) === id);
                return (
                  <div key={id} className="mz-panel mz-row">
                    {r ? (
                      <a href={shops ? "/shops/" + r.slug : "/shop/" + id}>
                        {!shops && (
                          <img
                            src={image(r.store, r.asset)}
                            width="58"
                            alt=""
                          />
                        )}{" "}
                        {r.seller} · {r.name}{" "}
                        {!shops &&
                          (r.live
                            ? money(r.low) + " MMK"
                            : t("Sold out", "ကုန်ပြီ"))}{" "}
                        →
                      </a>
                    ) : (
                      t("Unavailable", "မရနိုင်ပါ")
                    )}{" "}
                    {!shops &&
                      checkout() &&
                      r?.live &&
                      (r.variant ? (
                        <QuickAdd id={id} variant={r.variant} my={my} />
                      ) : (
                        <a className="mz-tag" href={"/shop/" + id}>
                          {t("Choose options", "ရွေးရန်")}
                        </a>
                      ))}
                    <Save kind={kind} target={id} saved my={my} removeOnly />
                  </div>
                );
              })}
            </div>
          );
        }),
      )}
      <Recent my={my} />
    </>
  );
}
function Find({
  my,
  shops = false,
  f = {},
  action,
}: {
  my: boolean;
  shops?: boolean;
  f?: Filter;
  action: string;
}) {
  const t = copy(my);
  return (
    <div className="mz-find">
      <input
        type="search"
        list="mz-suggestions"
        maxLength={80}
        aria-label={t("Search", "ရှာရန်")}
        name="q"
        defaultValue={f.q}
        placeholder={
          shops
            ? t("Find a shop", "ဆိုင်ရှာရန်")
            : t("Products, brands or shops", "ပစ္စည်း၊ အမှတ်တံဆိပ်၊ ဆိုင်")
        }
      />
      <button className="mz-cta" formAction={action}>
        {t("Search", "ရှာရန်")} →
      </button>
    </div>
  );
}
import { homeSections } from "@/lib/market/home";
export async function MarketHome({ my }: { my: boolean }) {
  if (!flag("MARKETPLACE")) return null;
  const t = copy(my);
  const [rows, stores, cats, sections] = await Promise.all([
    search({ sort: "new" }, "products", undefined, 4),
    search({}, "shops", undefined, 3),
    categories(),
    homeSections(),
  ]);
  return (
    <section className="mz wrap">
      <div className="mz-hero">
        <div>
          <small>ZAYSINE · {t("INDEPENDENT SHOPS", "ဆိုင်များ")}</small>
          <h1>
            {t("Shop local,", "ဒေသတွင်း")}{" "}
            <em>{t("all in one place.", "တစ်နေရာတည်းမှာ")}</em>
          </h1>
          <form action="/shop">
            <Find my={my} action="/shop" />
            <datalist id="mz-suggestions">
              {cats.map((c) => (
                <option key={c.id}>{my ? c.name_my : c.name_en}</option>
              ))}
              {stores.map((s) => (
                <option key={s.store}>{s.seller}</option>
              ))}
            </datalist>
          </form>
        </div>
        {rows.length > 0 && (
          <a href={"/shop/" + rows[0].id}>
            <img
              alt={rows[0].name}
              src={image(rows[0].store, rows[0].asset, "detail")}
            />
            <span>{rows[0].seller} →</span>
          </a>
        )}
      </div>
      <div className="mz-row">
        {cats.slice(0, 9).map((c) => (
          <a
            className="mz-tag"
            key={c.id}
            href={"/shop?category=" + encodeURIComponent(c.id)}
          >
            {my ? c.name_my : c.name_en}
          </a>
        ))}
        <a href="/shop">{t("Browse all", "အားလုံးကြည့်ရန်")} →</a>
      </div>
      {await Promise.all(
        sections.map(async (key) => {
          if (key === "recent") return <Recent key={key} my={my} />;
          if (key === "shops")
            return stores.length ? (
              <div key={key}>
                <div className="mz-row">
                  <h2>{t("Meet the shops", "ဆိုင်များ")}</h2>
                  <a href="/shops">{t("All shops", "ဆိုင်အားလုံး")} →</a>
                </div>
                <Grid my={my} rows={stores.slice(0, 3)} shops />
              </div>
            ) : null;
          if (key === "featured" || key === "featuredShops") {
            const shops = key === "featuredShops";
            const picks = await search(
              { featured: "yes" },
              shops ? "shops" : "products",
              undefined,
              4,
            );
            return picks.length ? (
              <div key={key}>
                <h2>
                  {shops
                    ? t("Featured shops", "ရွေးချယ်ထားသောဆိုင်များ")
                    : t("Featured products", "ရွေးချယ်ထားသောပစ္စည်းများ")}
                </h2>
                <Grid my={my} rows={picks.slice(0, 4)} shops={shops} />
              </div>
            ) : null;
          }
          const [title, sort] = (
            {
              arrivals: [t("New arrivals", "အသစ်ရောက်သည်"), "new"],
              affordable: [t("Lowest prices", "ဈေးသက်သာ"), "low"],
              popular: [t("Most saved", "အသိမ်းအများဆုံး"), "popular"],
              updated: [t("Recently updated", "ပြင်ဆင်ထားသည်"), "recent"],
              offers: [t("Special offers", "အထူးလျှော့ဈေး"), "offers"],
            } as Record<string, string[]>
          )[key];
          const f =
            sort === "offers" ? { offers: "yes" } : { sort, stock: "yes" };
          const cards =
            key === "arrivals"
              ? rows
              : (await search(f, "products", undefined, 4)).filter(
                  (r) => key !== "popular" || Number(r.saves) > 0,
                );
          return cards.length ? (
            <div key={key}>
              <div className="mz-row">
                <h2>{title}</h2>
                <a
                  href={
                    sort === "offers"
                      ? "/shop?offers=yes"
                      : "/shop?sort=" + sort
                  }
                >
                  {t("View all", "အားလုံးကြည့်ရန်")} →
                </a>
              </div>
              <Grid rows={cards.slice(0, 4)} my={my} />
            </div>
          ) : null;
        }),
      )}
      {!rows.length && (
        <p>
          {t("Be among the first shops here.", "ဆိုင်စတင်ဖွင့်ရန်")}{" "}
          <a href="/open-store">{t("Open a store", "ဆိုင်ဖွင့်ရန်")} →</a>
        </p>
      )}
      <h2>{t("Buy & sell with neighbours", "အနီးအနားမှ အရောင်းအဝယ်")}</h2>
    </section>
  );
}
const categories = () =>
  query(
    "select c.id,c.name_en,c.name_my from categories c where c.enabled and exists(select from shop_products p where (p.category=c.id or p.category in(select id from categories where parent_id=c.id)) and " +
      eligible +
      ") order by c.position",
  );
async function Methods({ store, my }: { store: string; my: boolean }) {
  const [o] = await query(
    "select config from order_settings where store_id=$1",
    [store],
  );
  const { payments, delivery } = labels(o?.config || defaults),
    t = copy(my);
  return (
    <>
      {!!delivery.length && (
        <p>
          <b>{t("Delivery & pickup", "ပို့ဆောင်မှု")}</b> ·{" "}
          {delivery.map((d) => d.name).join(" / ")}
        </p>
      )}
      {!!payments.length && (
        <p>
          <b>{t("Payment", "ငွေပေးချေမှု")}</b> ·{" "}
          {payments.map((p) => p.name).join(" / ")}
        </p>
      )}
    </>
  );
}
async function Detail({ id, my }: { id: string; my: boolean }) {
  const t = copy(my);
  if (!z.uuid().safeParse(id).success) notFound();
  const [r] = await search({}, "products", [id]);
  if (!r) notFound();
  const p = (await list(r.store, "market", { id })).products[0];
  await recordMetric("VIEW");
  await signal("product", r.store);
  const [more, similar] = await Promise.all([
    search({ shop: r.slug, omit: id }, "products", undefined, 4),
    search({ category: r.category, omit: id }, "products", undefined, 8),
  ]);
  const others = similar.filter((o) => o.store !== r.store).slice(0, 4);
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "Product",
            name: p.name,
            image:
              (process.env.APP_URL || "") + image(r.store, r.asset, "detail"),
            offers: {
              "@type": "AggregateOffer",
              priceCurrency: "MMK",
              lowPrice: r.low,
              highPrice: r.high,
              availability:
                "https://schema.org/" + (r.live ? "InStock" : "OutOfStock"),
              seller: { "@type": "Organization", name: r.seller },
            },
          }).replaceAll("<", "\\u003c"),
        }}
      />
      <nav className="mz-row">
        <a href="/shop">{t("Shop", "ဈေးဝယ်ရန်")}</a> /{" "}
        <a href={"/shop?category=" + encodeURIComponent(r.category)}>
          {r.category}
        </a>{" "}
        / {p.name}
      </nav>
      <div className="mz-detail">
        <div className="mz-gallery">
          {p.media.map((m: { id: string; video: boolean }) =>
            m.video ? (
              <video
                controls
                preload="none"
                key={m.id}
                poster={image(r.store, m.id)}
                src={image(r.store, m.id, "video")}
              />
            ) : (
              <a key={m.id} href={image(r.store, m.id, "full")}>
                <img alt={p.name} src={image(r.store, m.id, "detail")} />
              </a>
            ),
          )}
        </div>
        <div>
          <a href={"/shops/" + r.slug}>
            {t("Sold by", "ရောင်းချသူ")} · {r.seller} →
          </a>
          <h1>{p.translations?.[my ? "my" : "en"] || p.name}</h1>
          {Number(r.original) > Number(r.high) && (
            <del>{money(r.original)} MMK</del>
          )}
          <Buy my={my} id={id} variants={p.variants} enabled={checkout()} />
          <Save
            target={id}
            kind="product"
            my={my}
            saved={(await marks("product")).includes(id)}
          />
          <p style={{ whiteSpace: "pre-line" }}>{p.description}</p>
          {Object.entries(p.attributes || {}).map(([k, v]) => (
            <p key={k}>
              {k} · {String(v)}
            </p>
          ))}
          <Methods store={r.store} my={my} />
        </div>
      </div>
      {!!more.length && (
        <>
          <h2>
            {t("More from", "အခြားပစ္စည်းများ")} {r.seller}
          </h2>
          <Grid my={my} rows={more.slice(0, 4)} />
        </>
      )}
      {!!others.length && (
        <>
          <h2>{t("Similar products", "အလားတူပစ္စည်းများ")}</h2>
          <Grid my={my} rows={others} />
        </>
      )}
    </>
  );
}
async function Directory({
  f,
  profile,
  my,
  shops,
}: {
  f: Filter;
  profile?: string;
  my: boolean;
  shops: boolean;
}) {
  const t = copy(my),
    path = profile ? "/shops/" + profile : shops ? "/shops" : "/shop";
  if (profile) f.shop = profile;
  if (f.q) await recordMetric("SEARCH");
  const [rows, cats, stores, regions] = await Promise.all([
    search(f, shops ? "shops" : "products"),
    categories(),
    query(
      "select s.slug,s.display_name,s.public_info->>'category' kind from stores s where exists(select from shop_products p where p.store_id=s.id and " +
        eligible +
        ") order by s.display_name",
    ),
    query(
      "select distinct l.id,l.name_en,l.name_my from locations l join stores st on l.id=st.public_info->>'region' join shop_products p on p.store_id=st.id where " +
        eligible,
    ),
  ]);
  if (f.q && !f.page) {
    await signal("search");
    if (!rows.length || rows[0].suggested)
      await signal(
        /[က-႟]/.test(f.q)
          ? "empty_mm"
          : /^[0-9 ]+$/.test(f.q)
            ? "empty_price"
            : "empty_other",
      );
  }
  let merchant: Row | undefined,
    collections: Rows = [];
  if (profile) {
    const [s] = await search({ shop: profile }, "shops");
    if (!s) notFound();
    const [domain] = await query(
      "select hostname from store_domains where store_id=$1 and active and is_primary and verified_at is not null",
      [s.store],
    );
    merchant = { ...s, ...domain };
    await signal("profile", s.store);
    collections = await query(
      "select id,name from shop_collections sc where sc.store_id=$1 and visible and exists(select from shop_products p where p.store_id=sc.store_id and sc.id=any(p.collections) and " +
        eligible +
        ")",
      [s.store],
    );
  }
  const page = Math.min(5000, Math.max(0, parseInt(f.page || "0") || 0));
  const href = (n: number) =>
    path + "?" + new URLSearchParams({ ...f, page: String(n) });
  return (
    <>
      <h1>
        {merchant?.seller ||
          (shops
            ? t("Discover shops", "ဆိုင်များရှာရန်")
            : t("Shop products", "ပစ္စည်းများ"))}
      </h1>
      {merchant && (
        <div className="mz-panel">
          {merchant.has_logo && (
            <img
              className="mz-logo"
              src={image(merchant.store, "", "logo")}
              alt=""
              width="86"
            />
          )}
          <p>{merchant.description}</p>
          {(merchant.phone || merchant.email) && (
            <p>
              {[merchant.phone, merchant.email].filter(Boolean).join(" · ")}
            </p>
          )}
          <small>
            {[merchant.kind, my ? merchant.region_my : merchant.region]
              .filter(Boolean)
              .join(" · ")}
          </small>
          <Methods store={merchant.store} my={my} />
          <div className="mz-row">
            <Save
              my={my}
              target={merchant.store}
              saved={(await marks("store")).includes(merchant.store)}
              kind="store"
            />
            <a
              href={
                merchant.hostname?.endsWith(".localhost")
                  ? "http://" +
                    merchant.hostname +
                    ":" +
                    new URL(process.env.APP_URL || "http://localhost:3000").port
                  : "https://" + merchant.hostname
              }
            >
              {t("Visit dedicated store", "ဆိုင်သို့သွားရန်")} →
            </a>
          </div>
        </div>
      )}
      <form action={path} className="mz-filter">
        {f.offers === "yes" && (
          <label>
            <input defaultChecked type="checkbox" name="offers" value="yes" />
            {t("Special offers", "အထူးလျှော့ဈေး")}
          </label>
        )}
        <datalist id="mz-suggestions">
          {!shops &&
            cats.map((c) => (
              <option key={c.id}>{my ? c.name_my : c.name_en}</option>
            ))}
          {!profile &&
            stores
              .slice(0, 40)
              .map((s) => <option key={s.slug}>{s.display_name}</option>)}
        </datalist>
        <Find action={path} f={f} my={my} shops={shops} />
        <div className="mz-fields">
          <select
            aria-label="Category"
            name="category"
            defaultValue={f.category}
          >
            <option value="">{t("All categories", "အမျိုးအစားအားလုံး")}</option>
            {cats.map((c) => (
              <option key={c.id} value={c.id}>
                {my ? c.name_my : c.name_en}
              </option>
            ))}
          </select>
          {!!regions.length && (
            <select aria-label="Region" name="region" defaultValue={f.region}>
              <option value="">{t("All regions", "ဒေသအားလုံး")}</option>
              {regions.map((c) => (
                <option key={c.id} value={c.id}>
                  {my ? c.name_my : c.name_en}
                </option>
              ))}
            </select>
          )}
          {!!collections.length && (
            <select
              aria-label="Collection"
              name="collection"
              defaultValue={f.collection}
            >
              <option value="">{t("Collections", "စုစည်းမှု")}</option>
              {collections.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          )}
          {shops ? (
            <select
              name="type"
              aria-label="Shop category"
              defaultValue={f.type}
            >
              <option value="">{t("Shop type", "ဆိုင်အမျိုးအစား")}</option>
              {[...new Set(stores.map((s) => s.kind).filter(Boolean))].map(
                (k) => (
                  <option key={k}>{k}</option>
                ),
              )}
            </select>
          ) : (
            <>
              {!profile && (
                <select aria-label="Shop" name="shop" defaultValue={f.shop}>
                  <option value="">{t("All shops", "ဆိုင်အားလုံး")}</option>
                  {stores.map((s) => (
                    <option key={s.slug} value={s.slug}>
                      {s.display_name}
                    </option>
                  ))}
                </select>
              )}
              <select
                aria-label="Availability"
                name="stock"
                defaultValue={f.stock}
              >
                <option value="">{t("Availability", "ရရှိနိုင်မှု")}</option>
                <option value="yes">{t("Available", "ရနိုင်သည်")}</option>
                <option value="sold">{t("Sold out", "ကုန်ပြီ")}</option>
              </select>
              <select aria-label="Method" name="method" defaultValue={f.method}>
                <option value="">{t("All methods", "အားလုံး")}</option>
                <option value="delivery">{t("Delivery", "ပို့ဆောင်")}</option>
                <option value="pickup">{t("Pickup", "ဆိုင်ယူ")}</option>
              </select>
              {["min", "max"].map((k, i) => (
                <input
                  key={k}
                  type="number"
                  min={0}
                  placeholder={
                    (i ? t("Max", "အများဆုံး") : t("Min", "အနည်းဆုံး")) + " MMK"
                  }
                  name={k}
                  defaultValue={f[k]}
                />
              ))}
            </>
          )}
          <select name="sort" aria-label="Order" defaultValue={f.sort}>
            <option value="">{t("Relevant", "အကိုက်ညီဆုံး")}</option>
            <option value="new">{t("Newest", "အသစ်ဆုံး")}</option>
            {shops ? (
              <option value="alpha">A – Z</option>
            ) : (
              <>
                <option value="low">{t("Price ↑", "ဈေးနည်း")}</option>
                <option value="high">{t("Price ↓", "ဈေးများ")}</option>
                <option value="popular">
                  {t("Most saved", "အသိမ်းအများဆုံး")}
                </option>
                <option value="recent">{t("Updated", "ပြင်ဆင်ထားသည်")}</option>
              </>
            )}
          </select>
          <button>{t("Apply filters", "ရွေးရန်")}</button>
        </div>
      </form>
      {!rows.length && (
        <p className="mz-panel">
          {t("No matches. Try a shorter search or", "မတွေ့ပါ။")}{" "}
          <a href={path}>{t("clear filters", "ပြန်ရှာရန်")}</a> ·{" "}
          <a href="/#discover">
            {t("Individual listings", "တစ်ဦးချင်း ကြော်ငြာများ")}
          </a>
        </p>
      )}
      {rows[0]?.suggested && (
        <p>{t("No exact matches. Similar names", "အမည်ဆင်တူပစ္စည်းများ")}</p>
      )}
      <Grid rows={rows.slice(0, 20)} shops={shops} my={my} />
      <div className="mz-row">
        {page > 0 && <a href={href(page - 1)}>← {t("Back", "နောက်သို့")}</a>}
        {rows.length > 20 && (
          <a href={href(page + 1)}>{t("More", "ထပ်ကြည့်ရန်")} →</a>
        )}
      </div>
    </>
  );
}
export async function Browse({ params, searchParams }: Props, shops = false) {
  if (!flag("MARKETPLACE")) notFound();
  const { path = [] } = await params,
    [slug] = path,
    my = (await locale()) === "my";
  if (path.length > 1) notFound();
  const f: Filter = Object.fromEntries(
    Object.entries(await searchParams).filter(([, v]) => typeof v === "string"),
  );
  let content;
  if (shops || !slug)
    content = <Directory f={f} profile={slug} my={my} shops={shops && !slug} />;
  else if (slug === "saved") content = <Saved my={my} />;
  else if (slug === "cart" || slug === "orders") {
    if (!checkout()) notFound();
    const buy =
      f.product && f.variant
        ? {
            product: f.product,
            variant: f.variant,
            quantity: Number(f.quantity),
          }
        : undefined;
    content = (
      <Checkout
        my={my}
        buy={buy}
        orders={slug === "orders"}
        operation={f.receipt}
      />
    );
  } else content = <Detail id={slug} my={my} />;
  return <div className="wrap mz">{content}</div>;
}

export async function discoveryMetadata(
  { params, searchParams }: Props,
  shops: boolean,
) {
  const [slug] = (await params).path || [];
  const { category } = await searchParams;
  const hidden = { robots: { index: false, follow: false } };
  if (
    !flag("MARKETPLACE") ||
    (!shops && slug && !z.uuid().safeParse(slug).success)
  )
    return hidden;
  const origin = process.env.APP_URL || "http://localhost:3000";
  let url = origin + (shops ? "/shops" : "/shop"),
    title = shops ? "Shops" : "Shop",
    description = "",
    images: string[] = [];
  if (slug) {
    const [row] = shops
      ? await search({ shop: slug }, "shops")
      : await search({}, "products", [slug]);
    if (!row) return hidden;
    url += "/" + encodeURIComponent(slug);
    title = shops ? row.seller : row.name + " · " + row.seller;
    description = shops
      ? row.description || ""
      : row.seller + " · " + money(row.low) + " MMK";
    if (!shops) images = [origin + image(row.store, row.asset, "detail")];
  } else if (typeof category === "string" && !shops) {
    const [c] = await query(
      "select name_en from categories where id=$1 and enabled",
      [category],
    );
    if (!c) return hidden;
    title = c.name_en;
    url += "?category=" + encodeURIComponent(category);
  }
  return {
    title,
    alternates: { canonical: url },
    openGraph: { url, title, description, images },
  };
}
