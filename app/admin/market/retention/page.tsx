import { requireAdmin } from "@/lib/auth";
import { flag } from "@/lib/orders/model";
import { cleanup, cleanupLog, policy } from "@/lib/market/retention";
import { notFound } from "next/navigation";
import { revalidatePath } from "next/cache";
export default async function Retention() {
  await requireAdmin();
  if (!flag("MARKETPLACE")) notFound();
  const p = policy();
  async function preview() {
    "use server";
    const user = await requireAdmin();
    if (flag("MARKETPLACE")) await cleanup(user.id);
    revalidatePath("/admin/market/retention");
  }
  return (
    <section className="wrap mz">
      <a href="/admin/market">← Marketplace</a>
      <h1>Retention controls</h1>
      <article className="mz-panel">
        <h2>{p.enabled ? "Operator cleanup enabled" : "Preview only"}</h2>
        <p>
          Temporary marketplace records older than {p.days} days · up to{" "}
          {p.batch} per table per run.
        </p>
        <p>
          Guest marks, recent views, stale guest carts and untouched checkout
          plans only. Orders, evidence, media, audit logs and unresolved
          attempts are protected.
        </p>
        <form action={preview}>
          <button className="mz-cta">Run dry check</button>
        </form>
      </article>
      <p>
        Operator configuration · MARKET_RETENTION_DAYS, MARKET_RETENTION_BATCH
        and MARKET_RETENTION_ENABLED. Applying a policy requires the maintenance
        command.
      </p>
      <h2>Run history</h2>
      {(await cleanupLog()).map((l, i) => (
        <article className="mz-panel" key={i}>
          {l.created.toISOString()} · {l.dry ? "Preview" : "Applied"} · {l.days}{" "}
          days
          <p>
            {Object.entries(l.counts)
              .map(([k, v]) => k + " · " + v)
              .join(" / ")}
          </p>
        </article>
      ))}
    </section>
  );
}
