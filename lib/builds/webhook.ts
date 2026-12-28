import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { query } from "../db";
const payload = z.object({
  repository: z.object({ full_name: z.literal("macmann/Marketplace") }),
  workflow_run: z.object({
    id: z.int().positive(),
    path: z.literal(".github/workflows/android-white-label-build.yml"),
    head_sha: z.string().regex(/^[0-9a-f]{40}$/),
    event: z.literal("workflow_dispatch"),
    display_title: z.string().startsWith("android-"),
    status: z.enum(["queued", "in_progress", "completed"]),
  }),
});
export function notification(body: Buffer, signature: string, secret: string) {
  if (
    !secret ||
    !/^sha256=[a-f0-9]{64}$/.test(signature) ||
    !timingSafeEqual(
      createHmac("sha256", secret).update(body).digest(),
      Buffer.from(signature.slice(7), "hex"),
    )
  )
    throw Error("Invalid signature");
  const { workflow_run: r } = payload.parse(JSON.parse(body.toString()));
  return {
    id: r.id,
    build: z.uuid().parse(r.display_title.slice(8)),
    source: r.head_sha,
    progress: { queued: 1, in_progress: 2, completed: 3 }[r.status],
  };
}
// A verified notification is only a progress hint. Poll and verify the actual artifact independently.
export async function receive(body: Buffer, signature: string) {
  const event = notification(
    body,
    signature,
    process.env.BUILD_WEBHOOK_SECRET ?? "",
  );
  await query(
    `UPDATE android_runs r SET progress=$1 FROM android_builds b
 WHERE b.id=r.build AND b.status='RUNNING' AND r.progress<$1 AND r.run_id=$2 AND b.id=$3 AND b.manifest->>'source'=$4`,
    [event.progress, event.id, event.build, event.source],
  );
}
