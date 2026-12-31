import { issues } from "@/lib/platform-checks";
import { requireAdmin, rateLimit } from "@/lib/auth";
import { query } from "@/lib/db";
import { locale } from "@/lib/i18n";
import { diagnostics, probe, release } from "@/lib/readiness";
import { redirect } from "next/navigation";
import { z } from "zod";
import { identity } from "@/lib/commerce/applications";
import { transaction } from "@/lib/commerce/stores";
async function configure(f: FormData) {
  "use server";
  const user = await requireAdmin();
  if (f.get("confirm") !== "on") throw Error("Confirmation required");
  const limit = z.coerce.number().int().min(1).max(500).parse(f.get("limit"));
  const pause = f.get("paused") === "on";
  const saved = await transaction(user.id, async (db, audit) => {
    await identity(db, user.id, true);
    await db.query("SELECT pg_advisory_xact_lock(742907)");
    const latest = (
      await db.query(
        "SELECT revision FROM operations_policy ORDER BY revision DESC LIMIT 1",
      )
    ).rows[0];
    if (String(latest?.revision ?? 0) !== f.get("revision")) return false;
    await db.query(
      "INSERT INTO operations_policy(actor,pause_builds,backlog_limit) VALUES($1,$2,$3)",
      [user.id, pause, limit],
    );
    await audit(null, "operations.policy", user.id, { limit, pause });
    return true;
  });
  redirect("/admin/operations?result=" + (saved ? "saved" : "stale"));
}
async function check() {
  "use server";
  const user = await requireAdmin();
  await rateLimit("storage-test:" + user.id, 10, 3600);
  const passed = await probe().catch(() => false);
  await transaction(user.id, async (db, audit) => {
    await identity(db, user.id, true);
    await audit(null, "operations.storage", user.id, { passed });
  });
  redirect("/admin/operations?result=" + (passed ? "ok" : "failed"));
}
export default async function Readiness({
  app,
  result,
}: {
  app?: string;
  result?: string;
}) {
  const my = (await locale()) === "my",
    t = (a: string, b: string) => (my ? b : a);
  const { s, redis, policy, artifact, studio, route } = await diagnostics();
  const latest = policy[0] ?? {
    revision: 0,
    backlog_limit: 10,
    pause_builds: false,
  };
  const [lastProbe] = await query(
    "SELECT created_at,details->>'passed' status FROM store_events WHERE action='operations.storage' ORDER BY created_at DESC LIMIT 1",
  );
  const apps = await query(
    "SELECT a.id,a.display_name FROM mobile_applications a LEFT JOIN android_builds b ON b.app=a.id WHERE a.platform='ANDROID' AND a.audience='CUSTOMER' AND a.channel='PRODUCTION' GROUP BY a.id ORDER BY max(b.created) DESC NULLS LAST,a.display_name LIMIT 100",
  );
  const report = await release(z.uuid().safeParse(app).data ?? apps[0]?.id);
  const yes = t("Verified", "စစ်ပြီး"),
    no = t("Check required", "စစ်ရန်"),
    unknown = t("No evidence", "မစစ်ရသေး");
  const checks = [
    ["PostgreSQL", s.schema === "034_operations.sql", s.schema],
    ["Redis", redis, "PING"],
    [
      t("Storage test", "ဖိုင်သိမ်း စစ်ဆေးမှု"),
      lastProbe ? lastProbe.status === "true" : null,
      lastProbe?.created_at.toISOString() ?? "—",
    ],
    [
      t("Build failures", "မအောင်မြင်မှု"),
      Number(s.failed) === 0,
      s.failed + " / 24h",
    ],
    [
      t("Media records", "ဖိုင်စာရင်း"),
      null,
      s.media + " · " + (process.env.S3_BUCKET ? "S3" : "Local"),
    ],
    [t("Evidence records", "အထောက်အထား"), true, s.evidence + " · PostgreSQL"],
    [
      t("Monthly estimate", "လစဉ်ခန့်မှန်း"),
      s.ai?.enabled ? Number(s.spent) < s.ai.monthly : null,
      s.spent + " / " + (s.ai?.monthly ?? "—"),
    ],
    [
      t("Android worker", "Android ဝန်ဆောင်မှု"),
      s.android ? Date.now() - s.android < 120000 : null,
      s.android?.toISOString() ?? "android-worker.ts",
    ],
    [
      t("Queue", "တန်းစီမှု"),
      s.queued < latest.backlog_limit,
      s.queued + " / " + latest.backlog_limit,
    ],
    [
      t("Private artifacts", "သီးသန့်ဖိုင်"),
      artifact,
      "HEAD · " + s.overdue + " " + t("past retention", "သက်တမ်းကျော်"),
    ],
    [
      t("Backup", "အရန်သိမ်းခြင်း"),
      s.backup ? Date.now() - s.backup < 93600000 : null,
      s.backup?.toISOString() ?? "scripts/snapshot.sh",
    ],
    [t("Tenant lookup", "ဆိုင်လိပ်စာ"), route, s.hostname ?? "—"],
    ["App Studio", studio, t("Configuration only", "ဆက်တင်သာ")],
  ] as const;
  return (
    <>
      <p>
        <a href="/admin/merchants/new">
          {t("Launch a merchant", "ဆိုင်အသစ် ဖွင့်ရန်")}
        </a>{" "}
        · <a href="/admin/app-studio">App Studio</a> ·{" "}
        <a href="/admin/imports">AI / Telegram</a>
      </p>
      <h2>{t("Deployment checks", "စနစ်စစ်ဆေးမှု")}</h2>
      <small>
        {new Date().toISOString()} · {process.env.NODE_ENV} ·{" "}
        {process.env.BUILD_COMMIT?.match(/^[a-f0-9]{40}$/)?.[0].slice(0, 8) ??
          "—"}
      </small>
      {issues().map((problem) => (
        <p key={problem}>
          {no} · {problem}
        </p>
      ))}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit,minmax(min(100%,235px),1fr))",
          gap: 12,
          marginBlock: 16,
        }}
      >
        {checks.map(([name, ok, detail]) => (
          <div
            key={name}
            className="panel"
            style={{
              overflowWrap: "anywhere",
              margin: 0,
              borderTop: "4px solid " + (ok ? "#198575" : "#cf8a39"),
            }}
          >
            <strong>{name}</strong>
            <p>{ok === null ? unknown : ok ? yes : no}</p>
            <small>{detail}</small>
          </div>
        ))}
      </div>
      <div className="panel">
        <p>
          AI · {s.imports} / 24h &nbsp; Telegram · {s.telegram}{" "}
          {t("queued", "တန်းစီ")}
        </p>
        <p>
          {t("Configuration only", "ဆက်တင်သာ")} · GitHub{" "}
          {process.env.BUILD_GITHUB_TOKEN ? "••••" : "—"} · S3{" "}
          {process.env.S3_BUCKET ? "••••" : "—"} · OIDC{" "}
          {process.env.STUDIO_HOSTED === "true" ? "ON" : "OFF"}
        </p>
        <form action={check}>
          <button className="button primary">
            {t(
              "Test private storage and remove test file",
              "ဖိုင်သိမ်းစမ်းပြီး ဖျက်ရန်",
            )}
          </button>
        </form>
        {result && (
          <p role="status">
            {result === "ok" && lastProbe?.status === "true"
              ? yes
              : result === "saved"
                ? t("Saved", "သိမ်းပြီး")
                : t(
                    "Check credentials or refresh and retry.",
                    "ဆက်တင်စစ်ပြီး ပြန်ကြိုးစားပါ။",
                  )}
          </p>
        )}
        <h3>{t("Build controls", "တည်ဆောက်မှု ထိန်းချုပ်ရန်")}</h3>
        {policy.concat(policy.length ? [] : [latest]).map((p, i) => (
          <form
            style={{ display: "grid", gap: 12, marginBlock: 16 }}
            key={p.revision}
            action={configure}
          >
            <input type="hidden" name="revision" value={latest.revision} />
            <label>
              <input
                style={{ width: 18, height: 18, verticalAlign: "middle" }}
                type="checkbox"
                name="paused"
                defaultChecked={p.pause_builds}
              />{" "}
              {t("Pause new builds", "အသစ် ခေတ္တရပ်ရန်")}
            </label>
            <label>
              {t("Queue warning", "တန်းစီ သတိပေးရန်")}{" "}
              <input
                type="number"
                min="1"
                max="500"
                name="limit"
                defaultValue={p.backlog_limit}
                required
              />
            </label>
            <label>
              <input
                required
                name="confirm"
                type="checkbox"
                style={{ width: 18, height: 18, verticalAlign: "middle" }}
              />{" "}
              {t(
                "Apply these controls to every store",
                "ဆိုင်အားလုံးအတွက် သတ်မှတ်ပါ",
              )}
            </label>
            <button className="button primary">
              {i ? t("Restore", "ပြန်ထားရန်") : t("Save", "သိမ်းရန်")} · v
              {p.revision}
            </button>
          </form>
        ))}
      </div>
      <h2 id="release">
        {t("Android release review", "Android ထုတ်ဝေမှု စစ်ရန်")}
      </h2>
      <form style={{ display: "flex", gap: 10 }} action="#release">
        <select
          style={{ minWidth: 0 }}
          defaultValue={report?.id}
          name="app"
          aria-label="Android"
        >
          {apps.map((a) => (
            <option key={a.id} value={a.id}>
              {a.display_name}
            </option>
          ))}
        </select>{" "}
        <button className="button primary">{t("Review", "စစ်ရန်")}</button>
      </form>
      {report && (
        <div className="panel" style={{ overflowWrap: "anywhere" }}>
          <h3>
            {report.merchant} · {report.channel}
          </h3>
          <code>{report.identifier}</code>
          <p>
            App ID · <code>{report.id}</code>
          </p>
          <p>
            {report.version_name} · #{report.version ?? "—"} ·{" "}
            {report.build_status} {report.failure}
          </p>
          <p>
            {report.signing?.profile} {report.signing?.certificate}
          </p>
          {report.profiles.map((p) => (
            <p key={p.profile}>
              {p.profile} · {p.registered ? p.expires : no}
            </p>
          ))}
          {report.history.map((b) => (
            <p key={b.id}>
              <a href={"/admin/app-studio#builds/" + b.id}>
                #{b.version} · {b.status} · {b.duration_seconds}s
              </a>
            </p>
          ))}
          <h3>Google Play · {t("Blocked", "ပိတ်ထားသည်")}</h3>
          <p>
            {t(
              "Preview builds cannot be distributed as releases. Review differentiation beyond colours and logos.",
              "အကြိုအက်ပ်ကို မထုတ်ဝေရပါ။ အရောင်၊ လိုဂိုအပြင် ထူးခြားမှုကို စစ်ပါ။",
            )}
          </p>
          <ul>
            {report.review.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
          <a href={"/admin/operations/release?app=" + report.id}>
            {t("Download verification report", "အစီရင်ခံစာ ဒေါင်းရန်")}
          </a>
        </div>
      )}
    </>
  );
}
