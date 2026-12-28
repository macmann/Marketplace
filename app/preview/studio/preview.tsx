"use client";
import { useEffect, useState } from "react";
import type { Design } from "@/lib/studio/design";
import { Phone } from "../../admin/app-studio/phone";
export default function Preview() {
  const [snapshot, set] = useState<Design | null | undefined>();
  useEffect(() => {
    let alive = true;
    async function verify() {
      try {
        const res = await fetch("/api/studio/share", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ token: location.hash.slice(1) }),
        });
        const data = res.ok ? await res.json() : null;
        if (alive) set(data);
      } catch {
        if (alive) set(null);
      }
    }
    verify();
    const timer = setInterval(verify, 30000);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, []);
  return (
    <div className="zs">
      {snapshot ? (
        <Phone d={snapshot} shared />
      ) : (
        <div className="zs-canvas zs-full">
          {snapshot === null
            ? "This preview is no longer available. · နမူနာကို ကြည့်၍မရတော့ပါ။"
            : "…"}
        </div>
      )}
    </div>
  );
}
