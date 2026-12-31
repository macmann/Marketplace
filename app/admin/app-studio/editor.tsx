"use client";
import { Branding, roleNames } from "./branding";
import { contrast, roles } from "@/lib/studio/design";
import { useEffect, useRef, useState } from "react";
import { Undo2, Redo2, Upload, Lock, ArrowUp, ArrowDown } from "lucide-react";
import {
  catalogues,
  defaults,
  design,
  templates,
  type Design,
  type Section,
} from "@/lib/studio/design";
import {
  call,
  title,
  date,
  palettes,
  tints,
  type Project,
  type T,
} from "./shared";
import { Phone, Mark } from "./phone";
import { Gallery } from "./studio";
const outputs = { Both: ["APK", "AAB"], APK: ["APK"], AAB: ["AAB"] };

type Plan = {
  action: string;
  changedFields: string[];
  manifest: { versionCode: number; package: string };
};
export default function Editor({
  initial: p,
  t,
  preset,
}: {
  initial: Project;
  t: T;
  preset?: string;
}) {
  const [pending, onPending] = useState(false);
  const chosen = templates.find((v) => v === preset),
    demo = !p.store;
  const [d, set] = useState<Design>(
      chosen
        ? { ...p.design, template: chosen, sections: defaults(chosen) }
        : p.design,
    ),
    [step, jump] = useState(demo && p.step === 1 ? 3 : Math.max(2, p.step)),
    [past, history] = useState<Design[]>([]),
    [future, redo] = useState<Design[]>([]),
    [mode, show] = useState("home"),
    [error, fail] = useState(""),
    [status, mark] = useState<"" | "saved" | "saving" | "dirty">(""),
    [busy, lock] = useState(false),
    [format, choose] = useState<keyof typeof outputs>("Both"),
    [plan, review] = useState<Plan>(),
    [link, share] = useState(""),
    [live, expires] = useState(p.share),
    [note, notify] = useState(""),
    [converted, convert] = useState(p.onboarding);
  const revision = useRef(p.revision),
    saved = useRef(JSON.stringify([p.design, p.step])),
    chain = useRef(Promise.resolve()),
    key = useRef("");
  const steps = [
    "",
    t("Merchant", "ဆိုင်"),
    t("Identity", "အမည်"),
    t("Branding", "အမှတ်တံဆိပ်"),
    t("Template", "ပုံစံ"),
    t("Design", "ဒီဇိုင်း"),
    t("Preview", "နမူနာ"),
    t("Review", "ပြန်စစ်ရန်"),
  ];
  function change(patch: Partial<Design>) {
    history([...past.slice(-39), d]);
    redo([]);
    set({ ...d, ...patch });
    mark("dirty");
    review(undefined);
    key.current = "";
  }
  function save() {
    const snapshot = JSON.stringify([d, step]);
    const next = chain.current.then(async () => {
      if (saved.current !== snapshot) {
        if (!design.safeParse(d).success)
          throw Error("Check name, colours, version and section headings");
        mark("saving");
        const r = await call({
          action: "save",
          id: p.id,
          revision: revision.current,
          design: d,
          step,
        });
        revision.current = r.revision;
        saved.current = snapshot;
      }
      mark("saved");
      fail("");
    });
    chain.current = next.catch(() => {});
    return next;
  }
  const report = (e: Error) => {
    mark("");
    fail(
      e.message === "conflict" || e.message === "stale"
        ? t(
            "Another change was saved. Reload before continuing.",
            "ပြန်ဖွင့်ပါ။",
          )
        : e.message === "image"
          ? t(
              "Use a still PNG, JPEG or WebP up to 5 MB. Minimum 64 × 24 pixels in either orientation.",
              "PNG၊ JPEG သို့မဟုတ် WebP 5 MB အောက် ပုံကိုရွေးပါ။",
            )
          : e.message === "invalid"
            ? t(
                "Check the crop, file and build settings. Keep part of the logo inside the frame.",
                "ပုံ၊ ဖြတ်မည့်နေရာနှင့် ဆက်တင်များ စစ်ပါ။",
              )
            : e.message === "limit"
              ? t(
                  "Usage limit reached. Try later or review quotas.",
                  "အသုံးပြုမှုကန့်သတ်ချက် ပြည့်ပါပြီ။",
                )
              : e.message,
    );
  };
  useEffect(() => {
    const timer = setTimeout(() => save().catch(report), 700);
    const warn = (e: BeforeUnloadEvent) => {
      if (pending || saved.current !== JSON.stringify([d, step])) {
        e.preventDefault();
        e.returnValue = true;
      }
    };
    window.addEventListener("beforeunload", warn);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("beforeunload", warn);
    };
  }, [d, step, pending]);
  const command = (action: string, extra = {}, file?: File) =>
    call(
      { action, id: p.id, revision: revision.current, ...extra },
      false,
      file,
    );
  useEffect(() => {
    let valid = true;
    review(undefined);
    if (step === 7 && !demo)
      save()
        .then(() => command("plan", { outputs: outputs[format] }))
        .then((r) => {
          if (valid) review(r);
        })
        .catch(report);
    return () => {
      valid = false;
    };
  }, [step, d, format]);
  async function perform(fn: () => Promise<void>) {
    if (busy) return;
    lock(true);
    fail("");
    try {
      await save();
      await fn();
    } catch (e) {
      report(e as Error);
    } finally {
      lock(false);
    }
  }
  function color(field: "primary" | "secondary" | "background", name: string) {
    return (
      <label>
        {name}
        <div className="bar">
          <input
            aria-label={name + " picker"}
            type="color"
            value={d[field]}
            onChange={(e) => change({ [field]: e.target.value })}
          />
          <input
            aria-label={name}
            value={d[field]}
            maxLength={7}
            onChange={(e) => change({ [field]: e.target.value })}
          />
        </div>
      </label>
    );
  }
  const discard = () =>
    !pending ||
    confirm(
      t(
        "Discard the unfinished crop?",
        "မပြီးသေးသော ပုံဖြတ်ခြင်းကို ပယ်ဖျက်မလား။",
      ),
    );
  const leave = () => {
    if (discard()) location.hash = demo ? "demos" : "apps";
  };
  const goto = (n: number) => {
    if (n === step || !discard()) return;
    onPending(false);
    show("home");
    jump(n);
    document
      .querySelectorAll(".steps button")
      [n - 1]?.scrollIntoView({ inline: "center", block: "nearest" });
    window.scrollTo(0, 0);
  };
  const differences = (Object.keys(d) as (keyof Design)[]).filter(
    (k) =>
      ![
        "edit",
        "overrides",
        "master",
        "header",
        "favicon",
        "logo",
        "launcher",
        "splash",
      ].includes(k) &&
      p.published &&
      JSON.stringify(p.published[k]) !== JSON.stringify(d[k]),
  );
  const describe = (v: Design, k: keyof Design) =>
    k === "sections"
      ? v.sections.map((b) => b.type).join(" · ")
      : ["launcher", "logo", "splash"].includes(k)
        ? v[k]
          ? "Custom"
          : "Default"
        : String(v[k]);
  const decision =
    plan?.action === "REGISTER_SIGNER"
      ? t("Preview certificate required", "အကြို လက်မှတ်လိုသည်")
      : plan?.action === "REBUILD_REQUIRED"
        ? t("New Android build required", "အက်ပ်အသစ် တည်ဆောက်ရန်လိုသည်")
        : plan?.action === "PUBLISH_CONFIGURATION"
          ? t("Publish configuration only", "ဆက်တင်များသာ ထုတ်ဝေရန်")
          : plan?.action === "NO_CHANGE"
            ? t("No changes", "ပြောင်းလဲမှုမရှိပါ")
            : plan?.action;
  return (
    <div className="edit">
      <div className="bar tools">
        <button
          onClick={() =>
            perform(async () => {
              leave();
            })
          }
        >
          ← {demo ? t("Demos", "နမူနာများ") : p.merchant}
        </button>
        <b>{d.name}</b>
        <span role="status">
          {pending
            ? t(
                "Generate branding to save crop",
                "ပုံဖြတ်ခြင်း သိမ်းရန် ပုံများဖန်တီးပါ",
              )
            : {
                saved: t("Saved", "သိမ်းပြီး"),
                dirty: t("Unsaved", "မသိမ်းရသေးပါ"),
                saving: t("Saving…", "သိမ်းနေသည်"),
                "": "",
              }[status]}
        </span>
        <button
          aria-label={t("Undo", "ပြန်ဖျက်ရန်")}
          disabled={pending || !past.length || busy}
          onClick={() => {
            redo([...future, d]);
            set(past.at(-1)!);
            history(past.slice(0, -1));
          }}
        >
          <Undo2 />
        </button>
        <button
          aria-label={t("Redo", "ပြန်လုပ်ရန်")}
          disabled={pending || !future.length || busy}
          onClick={() => {
            history([...past, d]);
            set(future.at(-1)!);
            redo(future.slice(0, -1));
          }}
        >
          <Redo2 />
        </button>
        <button
          disabled={pending || busy}
          onClick={() => perform(async () => location.reload())}
        >
          {t("Save draft", "မူကြမ်းသိမ်းရန်")}
        </button>
      </div>
      <div className="steps">
        {steps.map(
          (v, i) =>
            i > 0 && (
              <button
                disabled={busy}
                className={i === step ? "on" : ""}
                key={i}
                onClick={() =>
                  i === 1
                    ? perform(async () => {
                        leave();
                      })
                    : goto(i)
                }
              >
                {i} · {v}
              </button>
            ),
        )}
      </div>
      {error && (
        <div role="alert">
          {error}{" "}
          <button onClick={() => location.reload()}>
            {t("Reload", "ပြန်ဖွင့်ရန်")}
          </button>
          <button onClick={leave}>
            {t("Discard local changes", "ပြင်ဆင်ချက်များ ပယ်ရန်")}
          </button>
        </div>
      )}
      <div className={step === 3 ? "branding-stage" : "split"}>
        <fieldset disabled={busy}>
          {step !== 3 && <h2>{steps[step]}</h2>}
          {step === 2 && (
            <>
              <label>
                {t("App name", "အက်ပ်အမည်")}
                <input
                  maxLength={48}
                  readOnly={!!p.app}
                  value={d.name}
                  onChange={(e) => change({ name: e.target.value })}
                />
              </label>
              {!demo && (
                <p>
                  <Lock /> online.zaysine.shops.{p.slug}
                  <br />
                  {t(
                    "Identity locks on first publication.",
                    "ထုတ်ဝေပြီးပါက အမည်ပြောင်း၍မရပါ။",
                  )}
                </p>
              )}
              <label>
                {t("Default language", "မူလဘာသာစကား")}
                <select
                  value={d.locale}
                  onChange={(e) =>
                    change({ locale: e.target.value as Design["locale"] })
                  }
                >
                  <option value="en">English</option>
                  <option value="my">မြန်မာ</option>
                </select>
              </label>
              <label>
                {t("Sample products", "နမူနာပစ္စည်း")}
                <select
                  value={d.catalogue}
                  onChange={(e) =>
                    change({ catalogue: e.target.value as Design["catalogue"] })
                  }
                >
                  {catalogues.map((v) => (
                    <option key={v}>{v}</option>
                  ))}
                </select>
              </label>
              {!demo && (
                <label>
                  {t("Android version", "Android ဗားရှင်း")}
                  <input
                    value={d.versionName}
                    onChange={(e) => change({ versionName: e.target.value })}
                  />
                </label>
              )}
              <details>
                <summary>{t("Draft history", "မူကြမ်းမှတ်တမ်း")}</summary>
                {p.history.map((v) => (
                  <button
                    key={v.revision}
                    onClick={() =>
                      perform(async () => {
                        await command("restore", { target: v.revision });
                        location.reload();
                      })
                    }
                  >
                    {t("Restore", "ပြန်ယူရန်")} #{v.revision} ·{" "}
                    {title(v.template)} · {date(v.created)}
                  </button>
                ))}
              </details>
            </>
          )}
          {step === 3 && (
            <Branding
              onPending={onPending}
              {...{ d, p, t, change, perform, command, busy }}
              jump={goto}
            />
          )}
          {step === 4 && (
            <Gallery
              value={d.template}
              t={t}
              choose={(v) =>
                change({
                  template: v,
                  sections: defaults(v),
                  catalogue: catalogues[templates.indexOf(v)],
                })
              }
            />
          )}
          {step === 5 && (
            <>
              <div className="bar">
                {palettes.map((v, i) => (
                  <button
                    aria-label={v}
                    key={v}
                    style={{ background: v }}
                    onClick={() => change({ primary: v, secondary: tints[i] })}
                  >
                    {d.primary === v ? "✓" : " "}
                  </button>
                ))}
              </div>
              {color("primary", t("Primary colour", "အဓိကအရောင်"))}
              {color("secondary", t("Secondary colour", "ဒုတိယအရောင်"))}
              {contrast(d.primary, d.secondary) < 4.5 && (
                <div className="notice">
                  {t("Low colour contrast", "အရောင်ကွာခြားမှုနည်းသည်")}{" "}
                  <button
                    onClick={() =>
                      change({
                        secondary:
                          contrast(d.primary, "#ffffff") >= 4.5
                            ? "#ffffff"
                            : "#000000",
                      })
                    }
                  >
                    {t("Improve contrast", "အရောင်ပြင်ရန်")}
                  </button>
                </div>
              )}
              <h3>{t("Homepage sections", "ပင်မစာမျက်နှာ")}</h3>
              <Blocks d={d} change={change} t={t} />
            </>
          )}
          {step === 6 && (
            <>
              <p>
                {t(
                  "Explore the sample shop. Use the expand button for presentation mode.",
                  "နမူနာဆိုင်ကို ကြည့်ရှုပါ။",
                )}
              </p>
              <div className="bar">
                {[
                  "home",
                  "detail",
                  "list",
                  "info",
                  "account",
                  "launcher",
                  "splash",
                ].map((v) => (
                  <button key={v} onClick={() => show(v)}>
                    {title(v)}
                  </button>
                ))}
              </div>
            </>
          )}
          {step === 7 && (
            <>
              <h3>{d.name}</h3>
              <p>
                {title(d.template)} · {d.locale} · {d.primary} ·{" "}
                {d.sections.filter((s) => s.visible !== false).length} sections
              </p>
              {demo ? (
                <>
                  <p>
                    {t("Sample only", "နမူနာသာ")} · {date(p.expires!)}
                  </p>
                  <button
                    className="primary"
                    onClick={() =>
                      perform(async () => {
                        let r = await command("share");
                        share(location.origin + "/preview/studio#" + r.token);
                        expires(r.expires);
                      })
                    }
                  >
                    {t("Create private link", "သီးသန့်လင့်ခ် ဖန်တီးရန်")}
                  </button>
                  {link && (
                    <>
                      <input readOnly value={link} />
                      <button
                        onClick={() => navigator.clipboard.writeText(link)}
                      >
                        {t("Copy", "ကူးရန်")}
                      </button>
                    </>
                  )}
                  {live && (
                    <p>
                      {t("Expires", "သက်တမ်းကုန်ချိန်")} {date(live)}{" "}
                      <button
                        onClick={() =>
                          perform(async () => {
                            await command("revoke");
                            share("");
                            expires(undefined);
                          })
                        }
                      >
                        {t("Revoke", "လင့်ခ်ပိတ်ရန်")}
                      </button>
                    </p>
                  )}
                  <hr />
                  {converted ? (
                    <a href={"/admin/merchants?id=" + converted}>
                      {t("Open onboarding", "ဆိုင်လျှောက်လွှာ ဖွင့်ရန်")}
                    </a>
                  ) : (
                    <button
                      onClick={() =>
                        perform(async () => {
                          convert((await command("convert")).onboarding);
                          share("");
                          expires(undefined);
                        })
                      }
                    >
                      {t("Start merchant onboarding", "ဆိုင်စာရင်းသွင်းရန်")}
                    </button>
                  )}
                  <button
                    onClick={() =>
                      perform(async () => {
                        if (
                          confirm(t("Archive demo?", "နမူနာကို သိမ်းထားမလား။"))
                        ) {
                          await command("archive");
                          leave();
                        }
                      })
                    }
                  >
                    {t("Archive", "သိမ်းထားရန်")}
                  </button>
                </>
              ) : (
                <>
                  <select
                    value={format}
                    onChange={(e) =>
                      choose(e.target.value as keyof typeof outputs)
                    }
                  >
                    <option value="Both">APK + AAB</option>
                    <option>APK</option>
                    <option>AAB</option>
                  </select>
                  <h3>{decision || "…"}</h3>
                  {plan && (
                    <div className="notice">
                      {plan.action === "REGISTER_SIGNER"
                        ? t(
                            "Publish the identity first. Register its certificate in the protected signing environment, then return to build.",
                            "အက်ပ်အမှတ်အသား ထုတ်ဝေပြီး လက်မှတ် သတ်မှတ်ပါ။",
                          )
                        : plan.action === "REBUILD_REQUIRED"
                          ? t(
                              "Publish together and install the new APK to change device artwork.",
                              "ပုံအသစ်မြင်ရရန် APK အသစ်ကို ထည့်သွင်းပါ။",
                            )
                          : t(
                              "Supported changes apply on the next configuration refresh.",
                              "နောက်တစ်ကြိမ် ဆက်တင်ရယူလျှင် ပြောင်းလဲပါမည်။",
                            )}
                    </div>
                  )}
                  {roles
                    .filter((k) => d[k] !== p.published?.[k])
                    .map((k) => (
                      <div key={k} className="placement">
                        <Mark
                          project={p.id}
                          asset={p.published?.[k]}
                          bg={p.published?.primary ?? "#eee"}
                          name={d.name}
                        />
                        →
                        <Mark
                          project={p.id}
                          asset={d[k]}
                          bg={d.primary}
                          name={d.name}
                        />
                        <div>
                          {roleNames(t)[k]}
                          <small>
                            {["launcher", "splash"].includes(k)
                              ? t("Native artwork", "အက်ပ်ပုံ")
                              : t("Online", "အွန်လိုင်း")}
                          </small>
                        </div>
                      </div>
                    ))}
                  {!!differences.length && p.published && (
                    <>
                      <div className="delta">
                        <b>{t("Field", "အချက်")}</b>
                        <b>{t("Published", "ထုတ်ဝေပြီး")}</b>
                        <b>{t("Draft", "မူကြမ်း")}</b>
                      </div>
                      {differences.map((k) => (
                        <div key={k} className="delta">
                          <b>{title(k)}</b>
                          <span>{describe(p.published!, k)}</span>
                          <span>{describe(d, k)}</span>
                        </div>
                      ))}
                    </>
                  )}
                  <details>
                    <summary>
                      {t(
                        "Changes since last build",
                        "နောက်ဆုံးတည်ဆောက်မှုမှ အပြောင်းအလဲ",
                      )}
                    </summary>
                    {plan?.changedFields.join(", ")}
                  </details>
                  <small>
                    {plan?.manifest.package} · {d.versionName} (
                    {plan?.manifest.versionCode})
                  </small>
                  <p>
                    {t(
                      "Publication updates the active store and app. Android downloads use development signing.",
                      "ထုတ်ဝေပါက ဆိုင်နှင့်အက်ပ်ကို ပြင်ဆင်ပါမည်။",
                    )}
                  </p>
                  {plan?.action === "REGISTER_SIGNER" &&
                    (p.app ? (
                      <a href={"/admin/operations?app=" + p.app + "#release"}>
                        {t("Review signing", "လက်မှတ်စစ်ရန်")}
                      </a>
                    ) : (
                      <button
                        className="primary"
                        onClick={() =>
                          perform(async () => {
                            if (
                              confirm(
                                t(
                                  "Publish store configuration and register this permanent application identity without building?",
                                  "အက်ပ်အမှတ်အသားကို မှတ်ပုံတင်ပြီး ဆိုင်ဆက်တင် ထုတ်ဝေမည်လား။",
                                ),
                              )
                            ) {
                              const result = await command("publish");
                              location.assign(
                                "/admin/operations?app=" +
                                  result.app +
                                  "#release",
                              );
                            }
                          })
                        }
                      >
                        {t(
                          "Register identity and publish configuration",
                          "အမှတ်အသား မှတ်ပုံတင်၍ ထုတ်ဝေရန်",
                        )}
                      </button>
                    ))}
                  {plan?.action === "PUBLISH_CONFIGURATION" && (
                    <button
                      className="primary"
                      onClick={() =>
                        perform(async () => {
                          if (confirm(t("Publish changes?", "ထုတ်ဝေမည်လား။"))) {
                            await command("publish");
                            leave();
                          }
                        })
                      }
                    >
                      {t("Publish configuration", "ထုတ်ဝေရန်")}
                    </button>
                  )}
                  {plan &&
                    ["REBUILD_REQUIRED", "NO_CHANGE"].includes(plan.action) && (
                      <button
                        className="primary"
                        onClick={() =>
                          perform(async () => {
                            if (
                              confirm(
                                t(
                                  "Publish and queue development build?",
                                  "ထုတ်ဝေပြီး တည်ဆောက်မည်လား။",
                                ),
                              )
                            ) {
                              key.current ||= crypto.randomUUID();
                              const r = await command("build", {
                                key: key.current,
                                outputs: outputs[format],
                                confirmed: true,
                              });
                              location.hash = "builds/" + r.id;
                            }
                          })
                        }
                      >
                        {t("Publish & build", "ထုတ်ဝေပြီးတည်ဆောက်ရန်")}
                      </button>
                    )}
                </>
              )}
            </>
          )}
          <div className="bar bottom">
            <button disabled={step === 2} onClick={() => goto(step - 1)}>
              ← {t("Back", "နောက်သို့")}
            </button>
            {step < 7 && (
              <button className="primary" onClick={() => goto(step + 1)}>
                {t("Continue", "ရှေ့သို့")} →
              </button>
            )}
          </div>
        </fieldset>
        {step !== 3 && <Phone project={p.id} d={d} mode={mode} />}
      </div>
    </div>
  );
}
function Blocks({
  d,
  change,
  t,
}: {
  d: Design;
  change: (v: Partial<Design>) => void;
  t: T;
}) {
  const drag = useRef(0),
    last = d.sections.length - 1;
  function move(i: number, j: number) {
    if (Math.min(i, j) < 1 || Math.max(i, j) >= last) return;
    const sections = d.sections.slice();
    sections.splice(j, 0, ...sections.splice(i, 1));
    change({ sections });
  }
  return (
    <>
      {d.sections.map((s, i) => {
        const update = (patch: Partial<Section>) =>
          change({
            sections: d.sections.map((a) => (a === s ? { ...a, ...patch } : a)),
          });
        const fixed = i === 0 || i === last;
        return (
          <div
            className="block"
            key={s.id}
            draggable={!fixed}
            onDragStart={() => (drag.current = i)}
            onDragOver={(e) => e.preventDefault()}
            onDrop={() => move(drag.current, i)}
          >
            <div className="bar">
              <b>{s.type}</b>
              {fixed ? (
                <Lock />
              ) : (
                <>
                  <button
                    disabled={i === 1}
                    aria-label={"Move up " + s.type}
                    onClick={() => move(i, i - 1)}
                  >
                    <ArrowUp />
                  </button>
                  <button
                    disabled={i === last - 1}
                    aria-label={"Move down " + s.type}
                    onClick={() => move(i, i + 1)}
                  >
                    <ArrowDown />
                  </button>
                  <button
                    onClick={() => update({ visible: s.visible === false })}
                  >
                    {s.visible === false
                      ? t("Show", "ပြရန်")
                      : t("Hide", "ဖျောက်ရန်")}
                  </button>
                  <button
                    aria-label={"Remove " + s.type}
                    onClick={() =>
                      change({ sections: d.sections.filter((a) => a !== s) })
                    }
                  >
                    ×
                  </button>
                </>
              )}
            </div>
            {["Products", "Feature"].includes(s.type) && (
              <details>
                <summary>{t("Content", "အကြောင်းအရာ")}</summary>
                {(["en", "my"] as const).map((lang) => (
                  <input
                    key={lang}
                    placeholder={lang}
                    value={s.heading?.[lang] ?? ""}
                    onChange={(e) =>
                      update({
                        heading: {
                          en: "Collection",
                          my: "စုစည်းမှု",
                          ...s.heading,
                          [lang]: e.target.value,
                        },
                      })
                    }
                  />
                ))}
                <select
                  value={s.source || "new"}
                  onChange={(e) =>
                    update({ source: e.target.value as Section["source"] })
                  }
                >
                  <option>new</option>
                  <option>offers</option>
                  <option>all</option>
                </select>
                {s.type === "Products" && (
                  <>
                    <select
                      value={s.variant || "grid"}
                      onChange={(e) =>
                        update({
                          variant: e.target.value as Section["variant"],
                        })
                      }
                    >
                      <option>grid</option>
                      <option>rail</option>
                      {d.template === "catalog.v1" && <option>list</option>}
                    </select>
                    <input
                      type="number"
                      min={1}
                      max={12}
                      value={s.maxItems ?? 4}
                      onChange={(e) =>
                        update({ maxItems: Number(e.target.value) })
                      }
                    />
                  </>
                )}
              </details>
            )}
          </div>
        );
      })}
      <select
        value=""
        disabled={last >= 9}
        onChange={(e) =>
          change({
            sections: [
              ...d.sections.slice(0, last),
              {
                type: e.target.value as Section["type"],
                id: "b" + crypto.randomUUID().slice(0, 12),
              },
              d.sections[last],
            ],
          })
        }
      >
        <option disabled value="">
          {t("+ Add section", "+ အပိုင်းထည့်ရန်")}
        </option>
        {["Feature", "Products", "Search", "Categories"]
          .filter(
            (v) => v === "Products" || !d.sections.some((s) => s.type === v),
          )
          .map((v) => (
            <option key={v}>{v}</option>
          ))}
      </select>
      <button onClick={() => change({ sections: defaults(d.template) })}>
        {t("Reset layout", "မူလပုံစံ ပြန်သုံးရန်")}
      </button>
    </>
  );
}
