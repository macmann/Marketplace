"use client";
import { useState, useEffect, useRef } from "react";
import { api, money, translate } from "./actions";
type Line = { product: string; variant: string; quantity: number };
type Item = Line & {
  name: string;
  label: string;
  total: number;
  available: boolean;
  priceChanged: boolean;
};
type Method = {
  id: string;
  name: string;
  pickup: boolean;
  methods: string[];
  type: string;
  fee: number;
  instructions: string;
  account: string;
  holder: string;
  bank: string;
  qr: string;
};
type Group = {
  store: string;
  seller: string;
  items: Item[];
  subtotal: number;
  unavailable: boolean;
  guest: boolean;
  mergeDeferred: boolean;
  account?: { name: string; phone: string };
  config: {
    delivery: Method[];
    payments: Method[];
    terms: string;
    guest: boolean;
  };
};
type Quote = {
  store: string;
  seller: string;
  quote: string;
  total: number;
  subtotal: number;
  fee: number;
  items: Item[];
  delivery: Method;
  payment: Method;
  terms: string;
  contact: string;
};
type Child = {
  seller?: string;
  id: string;
  ref: string;
  payment: string;
  fulfilment: string;
  state: string;
  snapshot: Quote;
  error: string;
  timeline?: { created: string; action: string; note?: string }[];
  actions?: string[];
  readOnly?: boolean;
  revision: number;
};
type Result = { status: string; operation: string; children: Child[] };
type Choice = {
  store: string;
  delivery: string;
  payment: string;
  quote?: string;
};
type Options = {
  my: boolean;
  buy?: Line;
  orders?: boolean;
  operation?: string;
};
const states: Record<string, string> = {
  success: "အောင်မြင်သည်",
  partial: "တချို့သာ အောင်မြင်သည်",
  failed: "မအောင်မြင်ပါ",
  pending: "စောင့်ဆိုင်းနေသည်",
  confirmed: "အတည်ပြုပြီး",
  cancelled: "ပယ်ဖျက်ပြီး",
  completed: "ပြီးဆုံးပြီ",
  expired: "သက်တမ်းကုန်ပြီ",
  rejected: "ငြင်းပယ်ထားသည်",
  unpaid: "ငွေမချေရသေး",
  awaiting: "ငွေလွှဲရန်",
  submitted: "ပြေစာတင်ပြီး",
  paid: "ငွေချေပြီး",
  declined: "ပြေစာငြင်းပယ်ထားသည်",
  refundPending: "ငွေပြန်အမ်းရန်",
  refunded: "ငွေပြန်အမ်းပြီး",
  unfulfilled: "မပို့ရသေး",
  preparing: "ပြင်ဆင်နေသည်",
  dispatched: "ပို့ဆောင်နေသည်",
  ready: "ယူရန်အဆင်သင့်",
  delivered: "ပို့ပြီး",
  collected: "ယူပြီး",
  returned: "ပြန်ပေးပြီး",
};
const pending = "zs-open-checkout";
function allowed(group: Group, delivery: Method) {
  return group.config.payments.filter(
    (m) =>
      (!m.methods.length || m.methods.includes(delivery.id)) &&
      (m.type !== "cod" || !delivery.pickup) &&
      (m.type !== "pickup" || delivery.pickup),
  );
}
export default function Checkout({ my, buy, orders, operation }: Options) {
  const t = translate(my);
  const status = (s: string) => (my ? states[s] || s : s);
  const [groups, cart] = useState<Group[]>([]),
    [choices, select] = useState<Choice[]>([]),
    [quotes, review] = useState<Quote[]>([]),
    [customer, edit] = useState<Record<string, string>>({
      name: "",
      phone: "",
      address: "",
      region: "",
      town: "",
      notes: "",
    }),
    [result, report] = useState<Result>(),
    [history, list] = useState<
      {
        operation: string;
        created: string;
        expected: number;
        placed: number;
        delivered: number;
        sellers: string;
        total: string;
      }[]
    >([]),
    [page, turn] = useState(0),
    [busy, wait] = useState(true),
    [error, warn] = useState(""),
    [focus, detail] = useState<Child>(),
    [qr, image] = useState(""),
    [lost, retry] = useState(""),
    lock = useRef(false);
  async function task(fn: () => Promise<void>) {
    if (lock.current) return;
    lock.current = true;
    wait(true);
    warn("");
    try {
      await fn();
    } catch (e) {
      const code = e instanceof Error ? e.message : "";
      warn(
        (
          {
            login: t("Sign in to order.", "အကောင့်ဝင်ပါ"),
            location: t(
              "Check the delivery address and service area.",
              "ပို့ဆောင်ရမည့် လိပ်စာစစ်ပါ",
            ),
            changed: t(
              "Prices or options changed. Review again.",
              "ဈေးနှုန်းပြောင်းသွားပါသည်။ ထပ်စစ်ပါ။",
            ),
            unavailable: t(
              "A product is no longer available. Check the cart.",
              "လက်ကျန်စစ်ပါ",
            ),
            method: t(
              "Choose a compatible payment and delivery method.",
              "ငွေပေးချေမှု ပြန်ရွေးပါ",
            ),
            disabled: t(
              "Checkout unavailable. You may need to sign in.",
              "အကောင့်ဝင်ပါ",
            ),
            missing: t("No receipt found for this account.", "အော်ဒါမတွေ့ပါ"),
          } as Record<string, string>
        )[code] ||
          t(
            "Check your details or connection and try again.",
            "အချက်အလက်စစ်ပြီး ထပ်စမ်းပါ",
          ),
      );
    } finally {
      lock.current = false;
      wait(false);
    }
  }
  async function load(preserve = false) {
    const rows: Group[] = await api({ action: "cart", buy });
    cart(rows);
    review([]);
    const account = rows.find((g) => g.account)?.account;
    if (account)
      edit((c) => ({
        ...c,
        name: c.name || account.name || "",
        phone: c.phone || account.phone || "",
      }));
    select(
      rows.flatMap((g) => {
        if (
          g.unavailable ||
          !g.items.every((i) => i.available) ||
          (g.guest && !g.config.guest)
        )
          return [];
        if (preserve && groups.some((old) => old.store === g.store)) {
          const existing = choices.find((c) => c.store === g.store);
          if (!existing) return [];
          const method = g.config.delivery.find(
            (d) => d.id === existing.delivery,
          );
          if (
            method &&
            allowed(g, method).some((p) => p.id === existing.payment)
          )
            return [existing];
        }
        const d = g.config.delivery.find((d) => allowed(g, d).length);
        return d
          ? [{ store: g.store, delivery: d.id, payment: allowed(g, d)[0].id }]
          : [];
      }),
    );
  }
  async function recover(key: string, resume = false) {
    const r = await api({ action: resume ? "resume" : "recover" }, key).catch(
      (e) => {
        if (e.message === "missing" && key === lost) {
          localStorage.removeItem(pending);
          retry("");
        }
        throw e;
      },
    );
    report(r);
    detail(undefined);
    retry("");
    if (localStorage.getItem(pending) === key) localStorage.removeItem(pending);
  }
  useEffect(() => {
    void task(async () => {
      if (operation) return recover(operation);
      if (orders) {
        list(await api({ action: "history", page }));
        return;
      }
      retry(localStorage.getItem(pending) || "");
      await load(true);
    });
  }, [page, operation, orders]);
  async function open(id: string) {
    image("");
    const o = await api({ action: "detail", id });
    detail(o);
    if (o.snapshot.payment.qr && ["awaiting", "declined"].includes(o.payment))
      image((await api({ action: "qr", id })).image);
  }
  useEffect(() => {
    if (result || quotes.length || error)
      window.scrollTo({ top: 0, behavior: "instant" });
  }, [result, quotes, focus, error]);
  const delivery = choices.some(
    (c) =>
      !groups
        .find((g) => g.store === c.store)
        ?.config.delivery.find((d) => d.id === c.delivery)?.pickup,
  );
  const data = {
    customer: delivery
      ? customer
      : { ...customer, address: "", town: "", region: "" },
    groups: choices,
    buy,
  };
  const heading =
    orders || result
      ? t("My orders", "အော်ဒါများ")
      : buy
        ? t("Buy now", "ဝယ်မည်")
        : t("Your cart", "ဈေးခြင်း");
  const summary = (q: Quote) => (
    <>
      <h2>{q.seller}</h2>
      {q.items.map((i) => (
        <p key={i.variant}>
          {i.quantity} × {i.name} {i.label} · {money(i.total)}
        </p>
      ))}
      <p>
        {q.delivery.name} · {money(q.fee)}
      </p>
      <strong>
        {q.payment.name} · {money(q.total)}
      </strong>
      <p>{q.terms}</p>
    </>
  );
  const order = (o: Child) => {
    const q = o.snapshot,
      p = q.payment;
    return (
      <article className="mz-panel" key={o.id}>
        <b>{o.ref}</b>
        {summary(q)}
        <p>
          {status(o.state)} · {status(o.payment)} · {status(o.fulfilment)}
        </p>
        <p>
          {q.delivery.instructions} {q.contact}
        </p>
        {focus && o.timeline && (
          <details open>
            <summary>{t("Order timeline", "အော်ဒါမှတ်တမ်း")}</summary>
            <ol>
              {o.timeline.map((event, i) => (
                <li key={i}>
                  {new Date(event.created).toLocaleString()} · {event.action}{" "}
                  {event.note}
                </li>
              ))}
            </ol>
          </details>
        )}
        {o.payment === "declined" && (
          <p>
            {t(
              "Please replace your payment evidence.",
              "ငွေလွှဲပြေစာ ပြန်တင်ပါ။",
            )}
          </p>
        )}
        {["awaiting", "declined"].includes(o.payment) && (
          <>
            <h3>
              {t("Pay directly to", "တိုက်ရိုက်ပေးချေရန်")} {q.seller}
            </h3>
            <p>
              {p.bank} {p.holder} {p.account} {p.instructions}
            </p>
            {qr && focus && (
              <img width="220" src={"data:image/webp;base64," + qr} alt="QR" />
            )}
          </>
        )}
        <div className="mz-row">
          <button onClick={() => task(() => open(o.id))}>
            {focus
              ? t("Refresh", "ပြန်စစ်ရန်")
              : t("Order details", "အော်ဒါအသေးစိတ်")}
          </button>
          {focus && !o.readOnly && (
            <button
              onClick={() =>
                task(async () => {
                  await api({ action: "reorder", id: o.id });
                  location.assign("/shop/cart");
                })
              }
            >
              {t("Reorder at current prices", "လက်ရှိဈေးဖြင့် ထပ်မှာရန်")}
            </button>
          )}
          {o.actions?.map((operation) =>
            operation === "submitEvidence" ? (
              <label key={operation}>
                {t("Upload payment proof", "ငွေလွှဲပြေစာတင်ရန်")}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f)
                      void task(async () => {
                        if (f.size > 4200000) throw Error();
                        const reader = new FileReader();
                        const image = await new Promise<string>(
                          (resolve, reject) => {
                            reader.onload = () =>
                              resolve(String(reader.result).split(",")[1]);
                            reader.onerror = reject;
                            reader.readAsDataURL(f);
                          },
                        );
                        await api({
                          action: "change",
                          operation,
                          id: o.id,
                          revision: o.revision,
                          image,
                        });
                        await open(o.id);
                      });
                  }}
                />
              </label>
            ) : (
              <button
                key={operation}
                onClick={() => {
                  if (confirm(t("Request cancellation?", "ပယ်ဖျက်မလား")))
                    void task(async () => {
                      await api({
                        action: "change",
                        operation,
                        id: o.id,
                        revision: o.revision,
                      });
                      await open(o.id);
                    });
                }}
              >
                {operation === "cancel"
                  ? t("Cancel", "ပယ်ဖျက်ရန်")
                  : t("Request cancellation", "ပယ်ဖျက်ခွင့်တောင်းရန်")}
              </button>
            ),
          )}
        </div>
      </article>
    );
  };
  return (
    <section>
      <h1>{heading}</h1>
      <a href="/shop">← {t("Continue shopping", "ဆက်ဝယ်ရန်")}</a>
      {error && (
        <p role="alert">
          {error} · <a href="/login">{t("Sign in", "အကောင့်ဝင်ရန်")}</a>
        </p>
      )}
      {busy && <p role="status">…</p>}
      <fieldset className="mz-field" disabled={busy}>
        {lost && (
          <div className="mz-panel">
            <p>
              {t(
                "An earlier confirmation may have succeeded. Check before ordering again.",
                "ယခင်အော်ဒါကို အရင်စစ်ပါ။",
              )}
            </p>
            <button onClick={() => task(() => recover(lost))}>
              {t("Recover receipt", "အော်ဒါပြန်ရှာရန်")}
            </button>
          </div>
        )}
        {focus && result ? (
          <>
            <button onClick={() => task(() => recover(result.operation))}>
              ← {t("All receipts", "ပြေစာများ")}
            </button>
            {order(focus)}
          </>
        ) : result ? (
          <>
            <h2>
              {result.status === "success"
                ? t("Orders placed", "အော်ဒါတင်ပြီးပါပြီ")
                : t("Checkout incomplete", "မပြီးဆုံးသေးပါ")}{" "}
              · {status(result.status)}
            </h2>
            <p>
              {t(
                "Each shop collects payment and fulfils its own order.",
                "ဆိုင်တစ်ဆိုင်ချင်းစီမှ ငွေလက်ခံပြီး ပို့ဆောင်ပါမည်။",
              )}
            </p>
            {result.children.some((o) => o.id) && (
              <strong>
                {t("Total for orders placed", "အောင်မြင်သောအော်ဒါ စုစုပေါင်း")}{" "}
                ·{" "}
                {money(
                  result.children.reduce(
                    (sum, o) => sum + (o.snapshot?.total || 0),
                    0,
                  ),
                )}
              </strong>
            )}
            <p>
              {t("Delivered or collected", "ပို့ပြီး သို့မဟုတ် ယူပြီး")} ·{" "}
              {
                result.children.filter((o) =>
                  ["delivered", "collected"].includes(o.fulfilment),
                ).length
              }{" "}
              / {result.children.length}
            </p>
            {result.children.map((o, i) =>
              o.id ? (
                order(o)
              ) : (
                <p key={i}>
                  {o.seller} · {t("Order not placed", "အော်ဒါမတင်ရသေးပါ")} ·{" "}
                  {o.error || "pending"}
                </p>
              ),
            )}
            {result.status !== "success" && (
              <>
                <button
                  onClick={() => task(() => recover(result.operation, true))}
                >
                  {t("Retry remaining shops", "ကျန်ဆိုင်များ ထပ်စမ်းရန်")}
                </button>{" "}
                <a href="/shop/cart">{t("Correct cart", "ဈေးခြင်းပြင်ရန်")}</a>
              </>
            )}
          </>
        ) : orders ? (
          <>
            {!history.length && !busy && (
              <p>{t("No orders yet", "အော်ဒါမရှိသေးပါ")}</p>
            )}
            {history.slice(0, 20).map((h) => (
              <a
                className="mz-panel"
                key={h.operation}
                href={"/shop/orders?receipt=" + h.operation}
              >
                {new Date(h.created).toLocaleString()} ·{" "}
                {h.operation.slice(0, 8)} →{" "}
                <h3>{h.sellers || t("Incomplete", "မပြီးဆုံးသေးပါ")}</h3>
                {money(h.total)} · {t("Placed", "မှာပြီး")} {h.placed}/
                {h.expected} ·{" "}
                {t("Delivered or collected", "ပို့ပြီး သို့မဟုတ် ယူပြီး")}{" "}
                {h.delivered}/{h.expected}
              </a>
            ))}
            {page > 0 && <button onClick={() => turn(page - 1)}>←</button>}
            {history.length > 20 && (
              <button onClick={() => turn(page + 1)}>→</button>
            )}
          </>
        ) : quotes.length ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void task(async () => {
                const key = crypto.randomUUID();
                localStorage.setItem(pending, key);
                retry(key);
                try {
                  const r = await api(
                    {
                      ...data,
                      action: "submit",
                      consent: true,
                      groups: choices.map((c, i) => ({
                        ...c,
                        quote: quotes[i].quote,
                      })),
                    },
                    key,
                  );
                  report(r);
                  localStorage.removeItem(pending);
                  retry("");
                } catch (e) {
                  if (
                    e instanceof Error &&
                    [
                      "changed",
                      "location",
                      "unavailable",
                      "method",
                      "login",
                    ].includes(e.message)
                  ) {
                    localStorage.removeItem(pending);
                    retry("");
                    await load(true);
                  }
                  review([]);
                  throw e;
                }
              });
            }}
          >
            <h2>{t("Review orders", "အော်ဒါစစ်ရန်")}</h2>
            <p>
              {customer.name} · {customer.phone}{" "}
              {delivery &&
                [customer.address, customer.town, customer.region].join(", ")}
            </p>
            {quotes.map((q) => (
              <article className="mz-panel" key={q.store}>
                {summary(q)}
              </article>
            ))}
            <h2>
              {t("Combined total", "စုစုပေါင်း")} ·{" "}
              {money(quotes.reduce((n, q) => n + q.total, 0))}
            </h2>
            <label>
              <input required type="checkbox" />{" "}
              {t(
                "I accept each shop’s terms and will pay each shop separately.",
                "ဆိုင်တိုင်း၏ စည်းကမ်းကို သဘောတူပြီး သီးခြားပေးချေပါမည်။",
              )}
            </label>
            <div className="mz-row">
              <button type="button" onClick={() => review([])}>
                {t("Edit", "ပြင်ရန်")}
              </button>
              <button disabled={!!lost} className="mz-cta">
                {t("Confirm orders", "အော်ဒါတင်ရန်")}
              </button>
            </div>
          </form>
        ) : groups.length ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void task(async () =>
                review(await api({ ...data, action: "quote" })),
              );
            }}
          >
            <p>
              {t(
                "Select shops to check out. Each shop handles payment and delivery separately.",
                "ဆိုင်များရွေးပါ။ ဆိုင်အလိုက် သီးခြားငွေပေးချေရပါမည်။",
              )}
            </p>
            {groups.map((g) => {
              const c = choices.find((x) => x.store === g.store);
              const options =
                g.config?.delivery.filter((d) => allowed(g, d).length) || [];
              const d = options.find((o) => o.id === c?.delivery) || options[0];
              const change = (v?: Choice) =>
                select([
                  ...choices.filter((x) => x.store !== g.store),
                  ...(v ? [v] : []),
                ]);
              return (
                <article className="mz-panel" key={g.store}>
                  <div className="mz-row">
                    <label>
                      <input
                        type="checkbox"
                        checked={!!c}
                        disabled={
                          !d ||
                          !g.items?.every((i) => i.available) ||
                          (g.guest && !g.config.guest)
                        }
                        onChange={(e) =>
                          change(
                            e.target.checked
                              ? {
                                  store: g.store,
                                  delivery: d.id,
                                  payment: allowed(g, d)[0].id,
                                }
                              : undefined,
                          )
                        }
                      />{" "}
                      <strong>
                        {g.seller || t("Shop unavailable", "ဆိုင်မရနိုင်ပါ")}
                      </strong>
                    </label>
                    {!buy && (
                      <button
                        type="button"
                        onClick={() =>
                          task(async () => {
                            await api({ action: "clear", store: g.store });
                            await load(true);
                          })
                        }
                      >
                        {t("Remove shop", "ဆိုင်ဖယ်ရန်")}
                      </button>
                    )}
                  </div>
                  {g.items?.map((i) => (
                    <div className="mz-row" key={i.variant}>
                      <span>
                        {i.name} {i.label} ·{" "}
                        {i.available
                          ? money(i.total)
                          : t("Unavailable", "မရနိုင်ပါ")}{" "}
                        {i.priceChanged &&
                          t("Price changed", "ဈေးပြောင်းထားသည်")}
                      </span>
                      {buy ? (
                        <span>× {i.quantity}</span>
                      ) : (
                        <>
                          <b>× {i.quantity}</b>
                          {[-1, 1, 0].map((n) => (
                            <button
                              type="button"
                              key={n}
                              disabled={
                                n === 1 && (!i.available || i.quantity >= 99)
                              }
                              onClick={() =>
                                task(async () => {
                                  await api({
                                    action: "set",
                                    product: i.product,
                                    variant: i.variant,
                                    store: g.store,
                                    quantity: n ? i.quantity + n : 0,
                                  });
                                  await load(true);
                                })
                              }
                            >
                              {n === 1
                                ? "+"
                                : n === -1
                                  ? "−"
                                  : t("Remove", "ဖယ်ရန်")}
                            </button>
                          ))}
                        </>
                      )}
                    </div>
                  ))}
                  {g.mergeDeferred && (
                    <p>
                      {t(
                        "Guest cart exceeds the limit and remains separate.",
                        "ဧည့်သည်ဈေးခြင်း သီးခြားရှိနေသည်။",
                      )}
                    </p>
                  )}
                  {g.guest && !g.config.guest ? (
                    <a href="/login">
                      {t("Sign in to order", "အကောင့်ဝင်ရန်")}
                    </a>
                  ) : !d ? (
                    <p>{t("Checkout unavailable", "အော်ဒါမရနိုင်ပါ")}</p>
                  ) : null}
                  {g.items && (
                    <b>
                      {t("Subtotal", "ပစ္စည်းတန်ဖိုး")} · {money(g.subtotal)}
                    </b>
                  )}
                  {c && (
                    <div className="mz-fields">
                      <label>
                        {t("Delivery", "ပို့ဆောင်မှု")}
                        <select
                          value={c.delivery}
                          onChange={(e) => {
                            const opt = options.find(
                              (o) => o.id === e.target.value,
                            )!;
                            change({
                              ...c,
                              delivery: opt.id,
                              payment: allowed(g, opt)[0].id,
                            });
                          }}
                        >
                          {options.map((o) => (
                            <option key={o.id} value={o.id}>
                              {o.name}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label>
                        {t("Payment", "ငွေပေးချေမှု")}
                        <select
                          value={c.payment}
                          onChange={(e) =>
                            change({ ...c, payment: e.target.value })
                          }
                        >
                          {allowed(g, d).map((o) => (
                            <option key={o.id} value={o.id}>
                              {o.name}
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>
                  )}
                </article>
              );
            })}
            <h2>
              {t("Selected subtotal", "ရွေးထားသော တန်ဖိုး")} ·{" "}
              {money(
                groups.reduce(
                  (n, g) =>
                    n +
                    (choices.some((c) => c.store === g.store) ? g.subtotal : 0),
                  0,
                ),
              )}
            </h2>
            {!!choices.length && (
              <>
                <div className="mz-fields">
                  {Object.entries({
                    name: t("Full name", "အမည်"),
                    phone: t("Phone", "ဖုန်း"),
                    ...(delivery
                      ? {
                          region: t("Region", "တိုင်း"),
                          town: t("Township", "မြို့နယ်"),
                          address: t("Address", "လိပ်စာ"),
                        }
                      : {}),
                    notes: t("Notes (optional)", "မှတ်ချက်"),
                  }).map(([k, label]) => (
                    <label key={k}>
                      {label}
                      <input
                        required={k !== "notes"}
                        name={k}
                        type={k === "phone" ? "tel" : "text"}
                        maxLength={500}
                        value={customer[k]}
                        onChange={(e) =>
                          edit({ ...customer, [k]: e.target.value })
                        }
                      />
                    </label>
                  ))}
                </div>
                <button className="mz-cta">
                  {t("Review total", "စုစုပေါင်းစစ်ရန်")}
                </button>
              </>
            )}
          </form>
        ) : (
          !busy &&
          !error && (
            <p>{t("Your cart is empty.", "ဈေးခြင်းထဲ ပစ္စည်းမရှိသေးပါ။")}</p>
          )
        )}
      </fieldset>
    </section>
  );
}
