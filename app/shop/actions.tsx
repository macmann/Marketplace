"use client";
import { useEffect, useState } from "react";
export const money = (n: number | string) =>
  Number(n).toLocaleString("en-US") + " MMK";
export const translate = (my: boolean) => (en: string, bur: string) =>
  my ? bur : en;
// Serialize first visits so simultaneous saves and cart actions use one guest cookie.
let queue = Promise.resolve();
export function api(body: object, key: string = crypto.randomUUID()) {
  const request = queue.then(() => send(body, key));
  queue = request.then(
    () => {},
    () => {},
  );
  return request;
}
async function send(body: object, key: string) {
  const r = await fetch("/api/market", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...body, key }),
  });
  const v = await r.json();
  if (!r.ok) throw Error(v.error);
  return v.data;
}
export function Save({
  target,
  kind,
  saved,
  my,
  removeOnly = false,
}: {
  target: string;
  kind: string;
  saved: boolean;
  my: boolean;
  removeOnly?: boolean;
}) {
  const [on, set] = useState(saved),
    [error, fail] = useState(false),
    t = translate(my);
  return (
    <>
      <button
        type="button"
        aria-pressed={on}
        onClick={async () => {
          try {
            await api({ action: "mark", target, kind, remove: on });
            set(!on);
            fail(false);
            if (removeOnly) location.reload();
          } catch {
            fail(true);
          }
        }}
      >
        {removeOnly
          ? t("Remove", "ဖယ်ရန်")
          : on
            ? t("♥ Saved", "♥ သိမ်းပြီး")
            : t("♡ Save", "♡ သိမ်းရန်")}
      </button>
      {error && <span role="alert">{t("Unavailable", "မရနိုင်ပါ")}</span>}
    </>
  );
}
export function Clear({ my }: { my: boolean }) {
  return (
    <button
      onClick={async () => {
        await api({ action: "clearRecent" });
        location.reload();
      }}
    >
      {translate(my)("Clear history", "မှတ်တမ်းဖျက်ရန်")}
    </button>
  );
}
type Variant = {
  id: string;
  label: string;
  price: number;
  available: boolean;
  preorder: boolean;
  options: Record<string, string>;
};
export function Buy({
  id,
  variants,
  my,
  enabled,
}: {
  id: string;
  variants: Variant[];
  my: boolean;
  enabled: boolean;
}) {
  const [v, set] = useState(variants.find((v) => v.available) || variants[0]),
    [qty, count] = useState(1),
    [busy, wait] = useState(false),
    [message, say] = useState(""),
    t = translate(my);
  useEffect(() => {
    void api({ action: "mark", target: id, kind: "recent" }).catch(() => {});
  }, [id]);
  if (!v) return null;
  const line = { product: id, variant: v.id, quantity: qty };
  return (
    <div className="mz-buy">
      <strong className="mz-price">{money(v.price)}</strong>
      <div className="mz-row">
        {variants.map((o) => (
          <button
            type="button"
            key={o.id}
            aria-pressed={v.id === o.id}
            disabled={!o.available}
            onClick={() => set(o)}
          >
            {o.label ||
              Object.values(o.options).join(" / ") ||
              t("Standard", "ပုံမှန်")}{" "}
            · {money(o.price)}{" "}
            {!o.available
              ? t("Sold out", "ကုန်ပြီ")
              : o.preorder
                ? t("Preorder", "ကြိုမှာရန်")
                : ""}
          </button>
        ))}
      </div>
      {enabled && v.available && (
        <div className="mz-row">
          <label>
            {t("Qty", "အရေအတွက်")}{" "}
            <input
              type="number"
              min="1"
              max="99"
              value={qty}
              onChange={(e) => count(Number(e.target.value))}
            />
          </label>
          <button
            disabled={busy || qty < 1 || qty > 99}
            onClick={async () => {
              wait(true);
              try {
                await api({ action: "add", ...line });
                location.assign("/shop/cart");
              } catch {
                say(
                  t(
                    "Check availability and sign-in.",
                    "လက်ကျန်နှင့် အကောင့်စစ်ပါ",
                  ),
                );
                wait(false);
              }
            }}
          >
            {t("Add to cart", "ဈေးခြင်းထဲထည့်ရန်")}
          </button>
          <button
            className="mz-cta"
            disabled={busy || qty < 1 || qty > 99}
            onClick={() =>
              location.assign(
                "/shop/cart?" +
                  new URLSearchParams({ ...line, quantity: String(qty) }),
              )
            }
          >
            {t("Buy now", "ဝယ်မည်")}
          </button>
        </div>
      )}
      <div className="mz-row">
        <button
          onClick={async () => {
            try {
              if (navigator.share)
                await navigator.share({ url: location.href });
              else {
                await navigator.clipboard.writeText(location.href);
                say(t("Link copied", "လင့်ခ်ကူးပြီးပါပြီ"));
              }
            } catch {
              say(location.href);
            }
          }}
        >
          {t("Share", "မျှဝေရန်")} ↗
        </button>
        <span role="status">{message}</span>
      </div>
    </div>
  );
}
export function QuickAdd({
  id,
  variant,
  my,
}: {
  id: string;
  variant: string;
  my: boolean;
}) {
  const [state, set] = useState(""),
    t = translate(my);
  return (
    <button
      disabled={state === "busy"}
      onClick={async () => {
        set("busy");
        try {
          await api({ action: "add", product: id, variant, quantity: 1 });
          location.assign("/shop/cart");
        } catch {
          set("failed");
        }
      }}
    >
      {state === "failed"
        ? t("Check availability", "လက်ကျန်စစ်ပါ")
        : t("Add to cart", "ဈေးခြင်းထဲထည့်ရန်")}
    </button>
  );
}
