import { query } from "../db";
import { transaction } from "../commerce/stores";
import { identity, publishStore } from "../commerce/applications";
import { ensure } from "../commerce/profile";
import { mobileCommand } from "../mobile/operator";
import { config, defaults } from "../orders/model";
import { buildCommand } from "../builds/service";
import { studioEnvironment, registered } from "../builds/environment";
import { generateKey } from "./vault";
export async function advance() {
  if (
    process.env.FACTORY_ENABLED !== "true" ||
    process.env.STUDIO_HOSTED !== "true"
  )
    return;
  studioEnvironment();
  if (
    (
      await query(
        "SELECT pause_builds FROM operations_policy ORDER BY revision DESC LIMIT 1",
      )
    )[0]?.pause_builds
  )
    return false;
  const [job] =
    await query(`UPDATE factory_jobs SET lease=gen_random_uuid(),until_at=now()+interval '3 minutes'
 WHERE id=(SELECT j.id FROM factory_jobs j LEFT JOIN merchant_applications m ON m.id=j.id LEFT JOIN android_builds b ON b.id=j.build
 WHERE (j.until_at IS NULL OR j.until_at<now()) AND ((j.state='INVITED' AND m.applicant IS NOT NULL)
 OR j.state IN ('APPLICATION','SIGNING','REQUEST') OR (j.state='BUILDING' AND b.status IN ('SUCCEEDED','FAILED','CANCELLED')))
 ORDER BY j.updated LIMIT 1 FOR UPDATE OF j SKIP LOCKED) RETURNING *`);
  if (!job) return false;
  const { actor, id, slug, spec, app, store, lease } = job,
    pkg = "online.zaysine.shops." + slug;
  try {
    let key: Awaited<ReturnType<typeof generateKey>> | undefined;
    if (job.state === "SIGNING") {
      const known = JSON.parse(process.env.ANDROID_SIGNERS || "[]").some(
        (x: { app: string }) => x.app === app,
      );
      if (known) registered(app, pkg, "MERCHANT_PREVIEW");
      else if (
        !(await query("SELECT FROM factory_signers WHERE app=$1", [app])).length
      ) {
        ensure(
          !(await query("SELECT FROM android_builds WHERE app=$1", [app]))
            .length,
        );
        key = await generateKey({
          app,
          store,
          package: pkg,
          origin: process.env.APP_URL!,
        });
      }
    }
    await transaction(actor, async (db, audit) => {
      await identity(db, actor, true);
      const rows = async (sql: string, ...values: unknown[]) =>
        (await db.query(sql, values)).rows;
      ensure(
        (
          await rows(
            "SELECT FROM factory_jobs WHERE id=$1 AND lease=$2 FOR UPDATE",
            id,
            lease,
          )
        ).length,
      );
      let state = "APPLICATION";
      if (job.state === "INVITED") {
        const [m] = await rows(
          "SELECT * FROM merchant_applications WHERE id=$1 AND status='SUBMITTED' AND applicant IS NOT NULL AND hostname=$2 AND owner_email=$3 FOR UPDATE",
          id,
          slug + "." + studioEnvironment(),
          spec.email,
        );
        ensure(m);
        for (const next of ["UNDER_REVIEW", "APPROVED"]) {
          await rows(
            "INSERT INTO merchant_reviews(application,reviewer,revision,previous,decision,feedback,internal_note) VALUES($1,$2,$3,$4,$5,'','Factory authorization')",
            id,
            actor,
            m.revision,
            m.status,
            next,
          );
          await rows(
            "UPDATE merchant_applications SET status=$2,revision=revision+1,reserved_until='infinity' WHERE id=$1",
            id,
            next,
          );
          m.revision++;
          m.status = next;
        }
        const sid = await publishStore(actor, id, m.revision, db, audit);
        await rows(
          "UPDATE factory_jobs SET store=$2,owner_id=$3 WHERE id=$1",
          id,
          sid,
          m.applicant,
        );
        await rows(
          "UPDATE stores SET marketplace_visible=$2,catalogue_opt_in=CASE WHEN $2 THEN now() END WHERE id=$1",
          sid,
          spec.mall,
        );
        const pickup = spec.pickup,
          common = {
            id: "cash",
            name: pickup ? "Cash at pickup" : "Cash on delivery",
            enabled: true,
            instructions: "",
          };
        const settings = config.parse({
          ...defaults,
          delivery: [
            {
              ...common,
              name: pickup ? "Pickup" : "Delivery",
              pickup,
              fee: 0,
              free: 0,
              regions: [],
              towns: [],
              rates: {},
            },
          ],
          payments: [
            {
              ...common,
              type: pickup ? "pickup" : "cod",
              holder: "",
              account: "",
              bank: "",
              qr: null,
              methods: [],
              evidence: false,
              minutes: 60,
            },
          ],
        });
        await rows("INSERT INTO order_settings VALUES($1,1,$2)", sid, settings);
      } else if (job.state === "APPLICATION") {
        const mobile = (input: unknown) =>
          mobileCommand(actor, input, db, audit);
        const [existing] = await rows(
          "SELECT * FROM mobile_applications WHERE identifier=$1 AND platform='ANDROID' FOR UPDATE",
          pkg,
        );
        let aid;
        if (existing) {
          ensure(
            existing.store_id === store &&
              existing.status === "ACTIVE" &&
              !existing.maintenance,
          );
          aid = existing.id;
        } else {
          const result = await mobile({
            action: "register",
            name: spec.display,
            platform: "ANDROID",
            channel: "PRODUCTION",
            audience: "CUSTOMER",
            identifier: pkg,
            storeId: store,
          });
          ensure("id" in result);
          aid = result.id;
          const draft = await mobile({
            action: "draft",
            id: aid,
            template: spec.template,
          });
          ensure("revision" in draft);
          await mobile({
            action: "publish",
            id: aid,
            revision: draft.revision,
          });
          await mobile({ action: "status", id: aid, status: "ACTIVE" });
        }
        await rows("UPDATE factory_jobs SET app=$2 WHERE id=$1", id, aid);
        state = "SIGNING";
      } else if (job.state === "SIGNING") {
        if (key) {
          ensure(
            !(await rows("SELECT FROM android_builds WHERE app=$1", app))
              .length,
          );
          await rows(
            "INSERT INTO factory_signers(app,store,package,origin,certificate,sealed,expires) VALUES($1,$2,$3,$4,$5,$6,$7)",
            app,
            store,
            pkg,
            process.env.APP_URL,
            key.certificate,
            key.sealed,
            key.expires,
          );
          await audit(store, "preview.register", app, {
            certificate: key.certificate,
          });
        }
        state = "REQUEST";
      } else if (job.state === "REQUEST") {
        const [design] = await rows(
          "SELECT published FROM studio_projects WHERE app=$1",
          app,
        );
        const result = await buildCommand(
          actor,
          {
            action: "request",
            app,
            key: job.request_key,
            versionName:
              design?.published?.versionName ??
              (
                await rows(
                  "SELECT manifest->>'versionName' AS name FROM android_builds WHERE app=$1 ORDER BY version DESC LIMIT 1",
                  app,
                )
              )[0]?.name ??
              "1.0.0",
            outputs: ["APK", "AAB"],
            secondary: design?.published?.secondary ?? spec.secondary,
          },
          db,
          audit,
        );
        ensure("id" in result);
        await rows(
          "UPDATE factory_jobs SET build=$2 WHERE id=$1",
          id,
          result.id,
        );
        state = "BUILDING";
      } else {
        const [b] = await rows(
          "SELECT status FROM android_builds WHERE id=$1 AND app=$2",
          job.build,
          app,
        );
        ensure(b.status === "SUCCEEDED");
        state = (
          await rows(
            "SELECT FROM merchant_releases WHERE status='CURRENT' AND origin=$1",
            process.env.APP_URL,
          )
        ).length
          ? "READY"
          : "PARTIALLY_READY";
      }
      await rows(
        "UPDATE factory_jobs SET state=$2,lease=null,until_at=null,updated=now(),ready=CASE WHEN $2 IN ('READY','PARTIALLY_READY') THEN now() ELSE ready END WHERE id=$1",
        id,
        state,
      );
    });
  } catch {
    await query(
      "UPDATE factory_jobs SET state='FAILED',failure=state,lease=null,until_at=null,updated=now() WHERE id=$1 AND lease=$2",
      [id, lease],
    );
  }
  return true;
}
