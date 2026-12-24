import { config } from "./host";
export function developmentOnly() {
  const db = new URL(process.env.DATABASE_URL!);
  if (
    process.env.NODE_ENV === "production" ||
    db.hostname !== "127.0.0.1" ||
    db.pathname !== "/wl_test" ||
    db.search ||
    config().root !== "localhost" ||
    !config().enabled
  )
    throw Error("Requires disposable loopback wl_test and localhost platform");
}
