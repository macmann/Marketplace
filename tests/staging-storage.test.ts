import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";
import { storage } from "../lib/builds/storage";

test("R2-compatible artifact transport signs path-style requests and prevents replacement", async (t) => {
  const objects = new Map<string, Buffer>();
  const calls: string[] = [];
  const server = createServer(async (req, res) => {
    const path = req.url!.split("?")[0];
    const object = objects.get(path);
    calls.push(req.method!);
    if (
      !req.headers.authorization?.includes("/auto/s3/aws4_request") ||
      !path.startsWith("/private-builds/shop/")
    ) {
      res.writeHead(403).end();
      return;
    }
    if (req.method === "PUT") {
      const parts: Buffer[] = [];
      for await (const chunk of req) parts.push(chunk);
      if (req.headers["if-none-match"] !== "*" || object) {
        res.writeHead(412).end();
        return;
      }
      objects.set(path, Buffer.concat(parts));
      res.writeHead(200).end();
    } else if (req.method === "DELETE") {
      objects.delete(path);
      res.writeHead(204).end();
    } else if (object) {
      res.writeHead(200, { "Content-Length": object.length }).end(object);
    } else res.writeHead(404).end();
  });
  server.listen(0, "127.0.0.1");
  t.after(() => {
    server.close();
    server.closeAllConnections();
  });
  await once(server, "listening");
  const address = server.address();
  assert(address && typeof address === "object");
  Object.assign(process.env, {
    BUILD_STORAGE: "s3",
    BUILD_REGION: "auto",
    BUILD_BUCKET: "private-builds",
    BUILD_ENDPOINT: "http://127.0.0.1:" + address.port,
    BUILD_ACCESS_KEY: "test",
    BUILD_SECRET_KEY: "test-only",
    BUILD_PATH_STYLE: "true",
  });
  const bucket = storage();
  for (const key of ["shop/current.apk", "shop/current.aab"]) {
    const data = Buffer.from(key);
    await bucket.put(key, data);
    await assert.rejects(
      bucket.put(key, Buffer.from("overwrite")),
      (e: { $metadata?: { httpStatusCode: number } }) =>
        e.$metadata?.httpStatusCode === 412,
    );
    assert.equal(await bucket.size(key), data.length);
    assert.deepEqual(await bucket.get(key), data);
    await bucket.remove(key);
    assert(!objects.size);
  }
  assert.deepEqual(
    calls,
    Array(2).fill(["PUT", "PUT", "HEAD", "GET", "DELETE"]).flat(),
  );
});
