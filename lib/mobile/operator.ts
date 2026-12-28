import { z } from "zod";
import { transaction } from "../commerce/stores";
import { identity as actorIdentity } from "../commerce/applications";
import { liveStore, templateOf, type App } from "./configuration";
import {
  build,
  channel,
  platform,
  audience,
  id,
  registry,
  composition,
  versionOf,
  templateKeys,
  check,
} from "./contracts";
const revision = z.int().positive();
export const command = z.discriminatedUnion("action", [
  z.strictObject({
    action: z.literal("register"),
    platform,
    channel,
    audience,
    identifier: z.string().max(180),
    name: z.string().trim().min(1).max(48),
    storeId: id.optional(),
  }),
  z.strictObject({
    action: z.literal("status"),
    id,
    status: z.enum(["ACTIVE", "SUSPENDED", "RETIRED"]),
  }),
  z.strictObject({
    action: z.literal("builds"),
    id,
    minimum: build,
    latest: build,
  }),
  z.strictObject({ action: z.literal("maintenance"), id, value: z.boolean() }),
  z.strictObject({
    action: z.literal("draft"),
    id,
    template: z.enum(templateKeys),
    composition: composition.optional(),
  }),
  z.strictObject({ action: z.literal("recover"), id, revision }),
  z.strictObject({ action: z.literal("publish"), id, revision }),
  z.strictObject({ action: z.literal("history"), id }),
]);
export function operate(actor: string, input: unknown, fixtureId?: string) {
  const parsed = command.parse(input);
  return transaction(actor, (db, audit) =>
    applyCommand(actor, parsed, db, audit, fixtureId),
  );
}
type Work = Parameters<Parameters<typeof transaction>[1]>;
export async function mobileCommand(
  actor: string,
  input: unknown,
  db: Work[0],
  audit: Work[1],
  fixtureId?: string,
) {
  return applyCommand(actor, command.parse(input), db, audit, fixtureId);
}
async function applyCommand(
  actor: string,
  c: z.infer<typeof command>,
  db: Work[0],
  audit: Work[1],
  fixtureId?: string,
) {
  await actorIdentity(db, actor, true);
  if (c.action === "register") {
    check((c.audience === "CUSTOMER") === !!c.storeId, "INVALID_REQUEST");
    if (c.storeId) await liveStore(db, c.storeId);
    if (c.platform === "ANDROID")
      check(
        /^online\.zaysine\.(shops\.[a-z][a-z0-9_]{0,62}|merchant)(\.preview)?$/.test(
          c.identifier,
        ),
        "INVALID_REQUEST",
      );
    check(
      c.identifier.endsWith(".preview") === (c.channel === "PREVIEW"),
      "INVALID_REQUEST",
    );
    check(
      (c.audience === "MERCHANT") ===
        /^online\.zaysine\.merchant(\.preview)?$/.test(c.identifier),
      "INVALID_REQUEST",
    );
    const [app] = (
      await db.query(
        "INSERT INTO mobile_applications(id,store_id,audience,platform,channel,identifier,display_name,created_by) VALUES(coalesce($1::uuid,gen_random_uuid()),$2,$3,$4,$5,$6,$7,$8) RETURNING id",
        [
          fixtureId,
          c.storeId,
          c.audience,
          c.platform,
          c.channel,
          c.identifier,
          c.name,
          actor,
        ],
      )
    ).rows;
    await audit(c.storeId ?? null, "mobile.register", app.id, {
      identifier: c.identifier,
      platform: c.platform,
    });
    return { id: app.id as string };
  }
  const [a] = (
    await db.query<App>(
      "SELECT * FROM mobile_applications WHERE id=$1 FOR UPDATE",
      [c.id],
    )
  ).rows;
  check(a, "NOT_FOUND");
  if (c.action === "history") {
    await audit(a.store_id, "mobile.history", a.id);
    return {
      application: a,
      history: (
        await db.query(
          "SELECT * FROM mobile_configuration_revisions WHERE application_id=$1 ORDER BY revision DESC",
          [a.id],
        )
      ).rows,
    };
  }
  check(a.status !== "RETIRED", "APPLICATION_RETIRED");
  const [base] = (
    await db.query(
      "SELECT revision FROM mobile_configuration_revisions WHERE application_id=$1 AND status='PUBLISHED'",
      [a.id],
    )
  ).rows;
  const current = base?.revision ?? 0;
  let number: number | undefined;
  if (c.action === "status") {
    if (c.status === "ACTIVE") {
      check(base, "CONFIGURATION_UNAVAILABLE");
      if (a.store_id) await liveStore(db, a.store_id);
    }
    await db.query("UPDATE mobile_applications SET status=$2 WHERE id=$1", [
      a.id,
      c.status,
    ]);
  } else if (c.action === "builds") {
    await db.query(
      "UPDATE mobile_applications SET minimum_build=$2,latest_build=$3 WHERE id=$1",
      [a.id, c.minimum, c.latest],
    );
  } else if (c.action === "maintenance") {
    await db.query(
      "UPDATE mobile_applications SET maintenance=$2 WHERE id=$1",
      [a.id, c.value],
    );
  } else {
    const store = a.store_id ? await liveStore(db, a.store_id) : null;
    if (c.action !== "publish") {
      let selected;
      if (c.action === "recover") {
        const [old] = (
          await db.query(
            "SELECT layout FROM mobile_configuration_revisions WHERE application_id=$1 AND revision=$2 AND status='SUPERSEDED' AND schema_version IN (1,2)",
            [a.id, c.revision],
          )
        ).rows;
        check(old, "NOT_FOUND");
        selected = old.layout;
      } else
        selected = c.composition
          ? {
              templateId: registry[c.template].layout.templateId,
              templateVersion: 1,
              composition: c.composition,
            }
          : registry[c.template].layout;
      templateOf(selected);
      const [created] = (
        await db.query(
          `INSERT INTO mobile_configuration_revisions(application_id,revision,based_on,schema_version,layout,branding_revision,created_by)
 SELECT $1,coalesce(max(revision),0)+1,$2,$6,$3,$4,$5 FROM mobile_configuration_revisions WHERE application_id=$1 RETURNING revision`,
          [
            a.id,
            current,
            selected,
            store?.brand_revision,
            actor,
            versionOf(selected),
          ],
        )
      ).rows;
      number = created.revision;
    } else number = c.revision;
    if (c.action !== "draft") {
      const [draft] = (
        await db.query(
          "SELECT * FROM mobile_configuration_revisions WHERE application_id=$1 AND revision=$2 AND status='DRAFT' FOR UPDATE",
          [a.id, number],
        )
      ).rows;
      check(
        draft &&
          draft.based_on === current &&
          draft.schema_version === versionOf(draft.layout) &&
          draft.branding_revision === (store?.brand_revision ?? null),
        "CONFIGURATION_UNAVAILABLE",
      );
      templateOf(draft.layout);
      await db.query(
        "UPDATE mobile_configuration_revisions SET status='SUPERSEDED',superseded_at=now() WHERE application_id=$1 AND status='PUBLISHED'",
        [a.id],
      );
      await db.query(
        "UPDATE mobile_configuration_revisions SET status='PUBLISHED',published_at=now() WHERE application_id=$1 AND revision=$2",
        [a.id, number],
      );
    }
  }
  await audit(a.store_id, "mobile." + c.action, a.id, {
    ...c,
    newRevision: number,
  });
  return { id: a.id, revision: number };
}
