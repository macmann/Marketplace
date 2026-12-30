import { requireAdmin } from "@/lib/auth";
import { query } from "@/lib/db";
import { transaction } from "@/lib/commerce/stores";
import { flag } from "@/lib/orders/model";
import { notFound } from "next/navigation";
import { revalidatePath } from "next/cache";
import { homeSections, sections } from "@/lib/market/home";
async function arrange(form: FormData) {
  "use server";
  const actor = await requireAdmin();
  if (!flag("MARKETPLACE")) notFound();
  const order = sections
    .filter((k) => form.get(k))
    .sort((a, b) => Number(form.get(a)) - Number(form.get(b)));
  await transaction(actor.id, async (db, audit) => {
    await db.query("update market_home set sections=$1,updated=now()", [order]);
    await audit(null, "market.home", "sections", { order });
  });
  revalidatePath("/");
}
async function decide(form: FormData) {
  "use server";
  const actor = await requireAdmin();
  if (!flag("MARKETPLACE")) notFound();
  const id = String(form.get("id")),
    allow = form.get("approve") === "yes";
  await transaction(actor.id, async (db, audit) => {
    if (form.has("feature")) {
      const feature = form.get("feature") === "yes";
      const r = await db.query(
        "update stores set market_feature=$2 where id=$1 and (not $2 or (marketplace_visible and catalogue_opt_in is not null and status='ACTIVE'))",
        [id, feature],
      );
      if (r.rowCount) await audit(id, "market.feature-shop", id, { feature });
      return;
    }
    const r = await db.query(
      "update stores set marketplace_visible=$2,catalogue_revision=catalogue_revision+1 where id=$1 and (not $2 or (status='ACTIVE' and catalogue_opt_in is not null)) returning id",
      [id, allow],
    );
    if (r.rowCount) await audit(id, "market.visibility", id, { allow });
  });
  revalidatePath("/admin/market");
}
export default async function Admin({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  await requireAdmin();
  if (!flag("MARKETPLACE")) notFound();
  const active = await homeSections();
  const q = String((await searchParams).q || "").slice(0, 100);
  const rows = await query(
    `select s.id,s.market_feature,s.display_name,s.slug,s.marketplace_visible,s.catalogue_opt_in,s.status,
(select sum(orders) from market_daily where store_id=s.id and day>=current_date-29) orders from stores s where (marketplace_visible or catalogue_opt_in is not null) and (slug ilike $1 or display_name ilike $1) order by display_name limit 100`,
    ["%" + q + "%"],
  );
  return (
    <section className="wrap mz">
      <h1>Marketplace participation</h1>
      <div className="mz-row">
        <a href="/admin/insights" className="mz-tag">
          Business analytics · လုပ်ငန်းစာရင်း →
        </a>
        <a href="/admin/market/review">Product moderation</a>
        <a href="/admin/market/retention">Retention</a>
      </div>
      <p>
        Owner consent and channel approval are both required. Orders include all
        states for the last 30 days.
      </p>
      <details className="mz-panel">
        <summary>Homepage sections</summary>
        <form action={arrange}>
          <p>
            Choose positions from first to last. Popularity uses saves by
            signed-in customers.
          </p>
          <div className="mz-fields">
            {sections.map((k) => (
              <label key={k}>
                {k}
                <select
                  name={k}
                  defaultValue={active.includes(k) ? active.indexOf(k) + 1 : ""}
                >
                  <option value="">Hidden</option>
                  {sections.map((_, i) => (
                    <option key={i}>{i + 1}</option>
                  ))}
                </select>
              </label>
            ))}
          </div>
          <button>Update homepage</button>
        </form>
      </details>
      <form>
        <input name="q" defaultValue={q} placeholder="Shop name or slug" />
        <button>Search</button>
      </form>
      {rows.map((s) => (
        <form action={decide} className="mz-panel" key={s.id}>
          <strong>
            {s.display_name} · {s.slug}
          </strong>{" "}
          {s.status} · {s.orders || 0} orders ·{" "}
          {s.catalogue_opt_in ? "Opted in" : "Withdrawn"}{" "}
          <input type="hidden" name="id" value={s.id} />
          <button
            name="approve"
            value={s.marketplace_visible ? "no" : "yes"}
            disabled={!s.marketplace_visible && s.status !== "ACTIVE"}
          >
            {s.marketplace_visible ? "Remove approval" : "Approve"}
          </button>
          <button
            name="feature"
            value={s.market_feature ? "no" : "yes"}
            disabled={!s.market_feature && !s.marketplace_visible}
          >
            {s.market_feature ? "Unfeature" : "Feature shop"}
          </button>
        </form>
      ))}
    </section>
  );
}
