import { pool } from "../db";
import type { PoolClient } from "pg";
import { applicationSigner, hosted } from "../builds/environment";
export async function resolveSigner(
  app: string,
  pkg: string,
  db: PoolClient | typeof pool = pool,
) {
  if (hosted()) {
    const {
      rows: [row],
    } = await db.query(
      "SELECT package,origin,certificate,suspended,expires<=now() expired FROM factory_signers WHERE app=$1",
      [app],
    );
    if (row) {
      if (
        row.suspended ||
        row.expired ||
        row.package !== pkg ||
        row.origin !== process.env.APP_URL ||
        process.env.FACTORY_ENABLED !== "true"
      )
        throw Error("Unavailable signer");
      return {
        profile: "MERCHANT_PREVIEW" as const,
        certificate: row.certificate as string,
        managed: true as const,
      };
    }
  }
  return applicationSigner(app, pkg);
}
