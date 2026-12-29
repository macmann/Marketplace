import { requireAdmin } from "@/lib/auth";
import { query } from "@/lib/db";
import { redirect, notFound } from "next/navigation";
import {
  settings,
  configure,
  active,
  telegramEnabled,
} from "@/lib/imports/settings";
import { gate, simulation } from "@/lib/imports/schema";
import { reserve } from "@/lib/imports/worker";
import { mock, openai, client } from "@/lib/imports/provider";
import { bot } from "@/lib/imports/telegram";
async function save(f: FormData) {
  "use server";
  const user = await requireAdmin();
  if (!gate()) notFound();
  let status = "saved";
  try {
    const { cfg, secret } = await settings();
    const op = f.get("op");
    if (op === "save") {
      const values = Object.fromEntries(
        Object.entries(cfg).map(([k, v]) => [
          k,
          typeof v === "boolean"
            ? f.has(k)
            : typeof v === "number"
              ? Number(f.get(k))
              : f.get(k),
        ]),
      );
      await configure(
        user.id,
        values,
        Object.fromEntries(
          ["ai", "telegram", "hook"].map((k) => [
            k,
            String(f.get("key-" + k) || ""),
          ]),
        ),
      );
    } else if (op === "sample" || op === "test") {
      if (!active(cfg)) throw Error();
      const api = cfg.provider === "openai" ? client(cfg, secret("ai")) : null;
      if (op === "sample") {
        const input = { images: [], frames: 0, seconds: 0, partial: false };
        const usage = await reserve(cfg, user.id, input);
        const output = await (api ? openai(api) : mock).extract(
          cfg,
          "Summer dress ၃၅၀၀၀ ကျပ်",
          input,
        );
        await query(
          "UPDATE import_usage SET status='processed',units=units||$2 WHERE id=$1",
          [usage, { tokens: output.tokens }],
        );
        status =
          output.result.items[0].price === 35000 ? "sample-ok" : "check-output";
      } else {
        if (api) await api.models.retrieve(cfg.text);
        status = "connected";
      }
    } else if (op === "identity" || op === "webhook") {
      if (!telegramEnabled(cfg) || cfg.provider === "simulation") throw Error();
      const api = bot(secret("telegram"));
      if ((await api.call("getMe")).username !== cfg.bot) throw Error();
      if (op === "webhook") {
        const url = new URL("/api/v1/telegram", process.env.APP_URL);
        if (url.protocol !== "https:") throw Error();
        await api.call("setWebhook", {
          url: url.href,
          secret_token: secret("hook"),
          allowed_updates: ["message"],
        });
      }
      status = "connected";
    }
  } catch {
    status = "failed";
  }
  redirect("/admin/imports?status=" + status);
}
const labels: Record<string, string> = {
  enabled: "Enable product assistance",
  text: "Extraction model",
  vision: "Vision model",
  speech: "Transcription model",
  images: "Use images and video frames",
  audio: "Transcribe sound",
  frames: "Maximum frames",
  resolution: "Image edge (px)",
  seconds: "Video seconds",
  audioSeconds: "Audio seconds",
  mb: "File limit (MiB)",
  photos: "Assets to analyse",
  characters: "Caption characters",
  timeout: "Timeout seconds",
  products: "Products per post",
  retries: "Safe retries",
  backlog: "Queue per shop",
  quote: "Quote version",
  daily: "Daily cap",
  monthly: "Monthly cap",
  quota: "Calls per merchant / month",
  warning: "Alert at %",
  textCost: "Per extraction",
  imageCost: "Per image",
  secondCost: "Per audio second",
  audioBudget: "Audio cap per clip",
  telegram: "Enable Telegram",
  bot: "Bot username",
  downloadMB: "Download MiB",
  translate: "Translate descriptions to Burmese",
};
export default async function Admin({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  await requireAdmin();
  if (!gate()) notFound();
  const { cfg, heartbeat, masked } = await settings(),
    status = (await searchParams).status;
  const [stats] = await query(
    "SELECT count(*) calls,coalesce(sum(estimated),0) spend,count(*) FILTER(WHERE status='uncertain') uncertain FROM import_usage WHERE created>=date_trunc('month',now())",
  );
  const merchants = await query(
    "SELECT store_id,actor,count(*) n,sum(estimated) total FROM import_usage WHERE created>=date_trunc('month',now()) GROUP BY store_id,actor ORDER BY total DESC LIMIT 10",
  );
  const recent = await query(
    "SELECT actor,provider,model,estimated,status,created,units FROM import_usage ORDER BY id DESC LIMIT 20",
  );
  const failed = await query(
    "SELECT created,state,warning FROM product_imports WHERE state IN ('failed','busy','budget') ORDER BY created DESC LIMIT 10",
  );
  const events = await query(
    "SELECT state,count(*) n FROM telegram_events GROUP BY state",
  );
  return (
    <main
      className="stack"
      style={{ maxWidth: 1000, margin: "auto", padding: 24 }}
    >
      <h1>Product assistance</h1>
      <p>
        {cfg.provider === "simulation"
          ? "Simulation · no live inference"
          : "OpenAI"}{" "}
        · Worker {heartbeat ? new Date(heartbeat).toISOString() : "waiting"} ·{" "}
        {status &&
        ["saved", "connected", "sample-ok", "check-output", "failed"].includes(
          status,
        )
          ? status
          : ""}
      </p>
      <section className="card stack">
        <h2>Usage this month</h2>
        <strong>
          {stats.calls} requests · USD {(stats.spend / 1e6).toFixed(4)}{" "}
          estimated · {stats.uncertain} to reconcile
        </strong>
        <progress
          style={{ width: "100%" }}
          value={stats.spend}
          max={cfg.monthly || 1}
        />
        {stats.spend * 100 >= cfg.monthly * cfg.warning && (
          <b>Budget warning</b>
        )}
        <p>
          Telegram{" "}
          {events.map((e) => e.state + " " + e.n).join(" · ") || "No updates"}
        </p>
      </section>
      <form action={save} className="stack">
        {[
          [
            "Provider & models",
            "enabled provider text vision speech images audio translate",
          ],
          [
            "Processing limits",
            "frames resolution seconds audioSeconds mb photos characters timeout products retries backlog",
          ],
          [
            "Budget & quotas · millionths of USD",
            "quote daily monthly quota warning textCost imageCost secondCost audioBudget",
          ],
          ["Telegram", "telegram bot downloadMB"],
        ].map(([title, fields]) => (
          <section key={title} className="card stack">
            <h2>{title}</h2>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit,minmax(210px,1fr))",
                gap: 18,
              }}
            >
              {fields.split(" ").map((k) => {
                const v = cfg[k as keyof typeof cfg];
                return (
                  <label key={k}>
                    {labels[k] || "Provider"}
                    {k === "provider" ? (
                      <select name={k} defaultValue={String(v)}>
                        <option value="openai">OpenAI</option>
                        {simulation() && (
                          <option value="simulation">Simulation</option>
                        )}
                      </select>
                    ) : typeof v === "boolean" ? (
                      <input
                        name={k}
                        type="checkbox"
                        defaultChecked={v}
                        style={{ width: 24 }}
                      />
                    ) : (
                      <input
                        name={k}
                        defaultValue={v}
                        type={typeof v === "number" ? "number" : "text"}
                      />
                    )}
                  </label>
                );
              })}
            </div>
          </section>
        ))}
        <section className="card stack">
          <h2>Protected credentials</h2>
          {["ai", "telegram", "hook"].map((k, i) => (
            <label key={k}>
              {["OpenAI key", "Bot token", "Webhook secret"][i]}
              <input
                name={"key-" + k}
                type="password"
                autoComplete="new-password"
                placeholder={
                  masked.includes(k)
                    ? "•••••••• · leave blank to keep"
                    : "Unconfigured"
                }
              />
            </label>
          ))}
        </section>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          {Object.entries({
            save: "Save settings",
            test: "Test connection",
            sample: "Run sample",
            identity: "Verify bot",
            webhook: "Set webhook",
          }).map(([k, v]) => (
            <button
              className={k === "save" ? "button" : "button secondary"}
              key={k}
              name="op"
              value={k}
            >
              {v}
            </button>
          ))}
        </div>
      </form>
      <h2>Failed and paused imports</h2>
      {failed.map((v, i) => (
        <p key={i}>
          {v.created.toISOString()} · {v.state} · {v.warning}
        </p>
      ))}
      <section className="card stack">
        <h2>Merchant estimates this month</h2>
        {merchants.map((v, i) => (
          <p key={i}>
            {v.store_id
              ? "Store " + String(v.store_id).slice(0, 8)
              : "Admin sample"}{" "}
            · Account {String(v.actor).slice(0, 8)} · {v.n} requests · USD{" "}
            {(v.total / 1e6).toFixed(4)}
          </p>
        ))}
      </section>
      <h2>Recent usage</h2>
      {recent.map((v, i) => (
        <p key={i}>
          {v.created.toISOString()} · {String(v.actor).slice(0, 8)} ·{" "}
          {v.provider} / {v.model} · {v.units.tokens || 0} tokens ·{" "}
          {v.units.images} images · {v.units.seconds}s · {v.estimated} µUSD ·{" "}
          {v.status}
        </p>
      ))}
    </main>
  );
}
