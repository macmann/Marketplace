import { requireAdmin } from "@/lib/auth";
import { query } from "@/lib/db";
import { transaction } from "@/lib/commerce/stores";
import { eligible } from "@/lib/market/search";
import { flag } from "@/lib/orders/model";
import { notFound } from "next/navigation";
import { revalidatePath } from "next/cache";
async function update(form: FormData) {
  "use server";
  const actor = await requireAdmin();
  if (!flag("MARKETPLACE")) notFound();
  const id = String(form.get("id")),
    action = String(form.get("action"));
  const set = new Map([
    ["hold", "market_hold=true,market_feature=false"],
    ["restore", "market_hold=false"],
    ["feature", "market_feature=true"],
    ["remove", "market_feature=false"],
  ]).get(action);
  if (!set) return;
  await transaction(actor.id, async (db, audit) => {
    const [row] = (
      await db.query(
        "update shop_products p set " +
          set +
          " where p.id=$1" +
          (action === "feature" ? " and " + eligible : "") +
          " returning store_id",
        [id],
      )
    ).rows;
    if (row)
      await audit(row.store_id, "market." + action, id, {
        reason: String(form.get("reason") || "").slice(0, 200),
      });
  });
  revalidatePath("/admin/market/review");
}
export default async function Review({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; page?: string }>;
}) {
  await requireAdmin();
  if (!flag("MARKETPLACE")) notFound();
  const { q = "", page } = await searchParams,
    n = Math.max(0, Number.parseInt(page || "0") || 0);
  const rows = await query(
    `select p.id,p.data->>'name' name,s.display_name,p.market_feature,p.market_hold,
 case when p.market_hold then 'Marketplace hold' when p.status<>'published' then p.status when not p.approved then 'Catalogue moderation' when not s.marketplace_visible or s.catalogue_opt_in is null then 'Participation off' when p.data#>>'{channels,market}' is distinct from 'true' then 'Product opt-in off' when not exists(select from categories c where c.id=p.category and enabled) then 'Category disabled' when ${eligible} then 'Eligible' else 'Check store, owner, domain or media' end reason
 from shop_products p join stores s on s.id=p.store_id where (p.data->>'name' ilike $1 or s.display_name ilike $1) order by p.updated desc,p.id limit 21 offset $2`,
    ["%" + String(q).slice(0, 100) + "%", 20 * n],
  );
  const logs = await query(
    "select action,target,created_at,details->>'reason' reason from store_events where action like 'market.%' order by created_at desc limit 25",
  );
  return (
    <section className="wrap mz">
      <a href="/admin/market">← Marketplace</a>
      <h1>Product moderation</h1>
      <p>
        Marketplace holds leave dedicated shop channels intact. Featuring
        requires current eligibility.
      </p>
      <form className="mz-find">
        <input name="q" defaultValue={q} placeholder="Find product or shop" />
        <button>Search</button>
      </form>
      {rows.slice(0, 20).map((r) => (
        <form key={r.id} className="mz-panel" action={update}>
          <strong>
            {r.display_name} · {r.name}
          </strong>
          <p>{r.reason}</p>
          <input type="hidden" name="id" value={r.id} />
          <input name="reason" placeholder="Audit reason" maxLength={200} />
          <div className="mz-row">
            <button name="action" value={r.market_hold ? "restore" : "hold"}>
              {r.market_hold ? "Restore" : "Withdraw"}
            </button>
            <button
              name="action"
              value={r.market_feature ? "remove" : "feature"}
              disabled={!r.market_feature && r.reason !== "Eligible"}
            >
              {r.market_feature ? "Unfeature" : "Feature product"}
            </button>
          </div>
        </form>
      ))}
      {n > 0 && (
        <a href={"?q=" + encodeURIComponent(q) + "&page=" + (n - 1)}>← Back </a>
      )}
      {rows.length > 20 && (
        <a href={"?q=" + encodeURIComponent(q) + "&page=" + (n + 1)}>Next →</a>
      )}
      <h2>Recent administrative changes</h2>
      {logs.map((l, i) => (
        <p key={i}>
          {l.created_at.toISOString()} · {l.action} · {l.target} {l.reason}
        </p>
      ))}
    </section>
  );
}
