import { stagingOnly } from "../lib/staging";
import { issues } from "../lib/platform-checks";

stagingOnly();
if (issues().length)
  throw Error("Invalid staging configuration. Run staging-check.");
// Use the same transaction, advisory lock and checksums as db:migrate.
await import("./migrate");
