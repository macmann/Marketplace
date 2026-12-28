import { writeFile } from "node:fs/promises";
const app = new URL(process.env.APP_URL!);
const session = process.env.MARKET_SESSION;
if (
  !session ||
  (!/^https:$/.test(app.protocol) &&
    !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(app.origin))
)
  throw Error("Trusted origin and session required");
const response = await fetch(new URL("/api/admin/android", app), {
  method: "POST",
  headers: {
    Origin: app.origin,
    Cookie: "market_session=" + session,
    "Content-Type": "application/json",
  },
  body: JSON.stringify(JSON.parse(process.argv[2])),
  redirect: "error",
});
if (!response.ok) throw Error("Request denied: " + response.status);
if (response.headers.has("content-disposition"))
  await writeFile(
    process.argv[3],
    new Uint8Array(await response.arrayBuffer()),
    { flag: "wx", mode: 0o600 },
  );
else console.log(JSON.stringify(await response.json(), null, 2));
