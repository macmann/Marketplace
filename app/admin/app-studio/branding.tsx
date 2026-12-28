"use client";
import { useEffect, useRef, useState } from "react";
import {
  UploadCloud,
  Camera,
  Move,
  RotateCw,
  Minus,
  Plus,
  Undo2,
  ArrowRight,
  Monitor,
  Smartphone,
  AppWindow,
  Sparkles,
  Globe,
  Check,
} from "lucide-react";
import {
  roles,
  initialTransform,
  contrast,
  templates,
  defaults,
  catalogues,
  type Transform,
  type Design,
  type Role,
} from "@/lib/studio/design";
import { call, title, type Project, type T } from "./shared";
import { Mark } from "./phone";

type Props = {
  onPending: (pending: boolean) => void;
  d: Design;
  p: Project;
  t: T;
  change: (patch: Partial<Design>) => void;
  perform: (job: () => Promise<void>) => void;
  command: (action: string, extra?: object, file?: File) => Promise<any>;
  jump: (n: number) => void;
  busy: boolean;
};
const bound = (n: number, min: number, max: number) =>
  Math.min(max, Math.max(min, n));
export const roleNames = (t: T) => ({
  logo: t("Website logo", "ဝက်ဘ်ဆိုက်လိုဂို"),
  header: t("App header", "အက်ပ်လိုဂို"),
  launcher: t("Launcher icon", "အက်ပ်အိုင်ကွန်"),
  splash: t("Splash screen", "အဖွင့်မျက်နှာပြင်"),
  favicon: t("Browser tab", "ဘရောက်ဇာအိုင်ကွန်"),
});
export function Branding({
  d,
  p,
  t,
  change,
  perform,
  command,
  jump,
  busy,
  onPending,
}: Props) {
  const [pending, setSource] = useState<string>(),
    [edit, setEdit] = useState<Transform>(d.edit ?? initialTransform),
    [colors, palette] = useState<string[]>([]),
    [dimensions, measure] = useState([0, 0]),
    [before, compare] = useState(p.published ?? p.design),
    [dark, toggle] = useState(false),
    [message, notify] = useState("");
  useEffect(() => {
    onPending(Boolean(pending));
    if (!pending) setEdit(d.edit ?? initialTransform);
  }, [pending, d.edit, onPending]);
  const source = pending ?? d.master ?? d.logo;
  const [src, paint] = useState("");
  const cursor = useRef<number[]>([]),
    pick = useRef<HTMLInputElement>(null);
  const names = roleNames(t),
    custom =
      d.overrides ??
      roles.filter((k) => k !== "logo" && !!d[k] && d[k] !== d.logo);
  const label = (k: Role) =>
    custom.includes(k)
      ? t("Custom", "စိတ်ကြိုက်")
      : d.master
        ? t("From master", "မူရင်းမှ")
        : t("Default", "မူလ");
  const preview = (k: Role, v = d, mask = "") => (
    <Mark
      asset={
        v[k] ?? (k === "header" ? v.logo : k === "splash" ? v.launcher : null)
      }
      project={p.id}
      bg={
        ["launcher", "splash"].includes(k)
          ? v.background
          : v[k]
            ? "transparent"
            : v.primary
      }
      name={v.name}
      mask={mask}
    />
  );
  useEffect(() => {
    let mounted = true,
      url = "";
    paint("");
    measure([0, 0]);
    if (source)
      call({ action: "asset", id: p.id, asset: source })
        .then((result) => {
          url = result;
          if (mounted) paint(url);
          else URL.revokeObjectURL(url);
        })
        .catch(() => notify(t("Image unavailable", "ပုံမရနိုင်ပါ")));
    return () => {
      mounted = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [source, p.id]);
  const adjust = (patch: Partial<Transform>) => {
    setEdit({ ...edit, ...patch });
    if (source) setSource(source);
  };
  function select(asset: string) {
    setSource(asset);
    setEdit(initialTransform);
    notify("");
    palette([]);
  }
  function upload(file?: File, role?: Role) {
    if (!file || busy) return;
    perform(async () => {
      const r = await command("upload", {}, file);
      if (role) {
        const assets = await command("derive", {
          source: r.asset,
          edit: initialTransform,
        });
        change({
          [role]: assets[role],
          overrides: Array.from(new Set([...custom, role])),
        });
        notify(names[role] + " ✓");
      } else {
        select(r.asset);
        palette(r.swatches);
      }
    });
  }
  function generate(only?: Role) {
    if (!source) return;
    perform(async () => {
      const assets = await command("derive", { source, edit });
      const overrides = custom.filter((k) => k !== only);
      const patch: Partial<Design> = { master: source, edit, overrides };
      for (const role of roles)
        if (!overrides.includes(role)) patch[role] = assets[role];
      change(patch);
      setSource(undefined);
      notify(
        t("Branding ready · Draft only", "မူကြမ်းအတွက် ပုံများပြင်ဆင်ပြီး"),
      );
    });
  }
  const [w, h] = dimensions,
    ratio = Math.max(w, h) / Math.max(1, Math.min(w, h));
  const zoom = (v: number) => adjust({ zoom: bound(v, 0.5, 5) });
  const pos = (x: number, y: number) =>
    adjust({ x: bound(x, -2.5, 2.5), y: bound(y, -2.5, 2.5) });
  const icons = [Monitor, Smartphone, AppWindow, Sparkles, Globe];
  const range = (
    key: "zoom" | "padding" | "x" | "y",
    name: string,
    min: number,
    max: number,
    step: number,
  ) => (
    <label>
      {name}{" "}
      <output>{Math.round(edit[key] * (key === "padding" ? 1 : 100))}%</output>
      <input
        aria-label={name}
        type="range"
        min={min}
        max={max}
        step={step}
        value={edit[key]}
        onChange={(e) => adjust({ [key]: Number(e.target.value) })}
      />
    </label>
  );
  return (
    <div className="brand-work">
      <div className="brand-main">
        <div className="bar">
          <h2>{t("Master logo", "မူရင်းလိုဂို")}</h2>
          {busy && (
            <span role="status">{t("Processing…", "ပြင်ဆင်နေသည်…")}</span>
          )}
        </div>
        <small>
          {t(
            "Start with your business logo or profile photo. One image can supply all five placements.",
            "လုပ်ငန်းလိုဂို သို့မဟုတ် ပရိုဖိုင်ပုံတစ်ပုံဖြင့် နေရာငါးခုအတွက် ပြင်ဆင်ပါ။",
          )}
        </small>
        <input
          hidden
          ref={pick}
          type="file"
          aria-label={t("Master logo", "မူရင်းလိုဂို")}
          accept="image/png,image/jpeg,image/webp"
          onChange={(e) => {
            upload(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
        <button
          type="button"
          className={"drop " + (source ? "replace" : "")}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            upload(e.dataTransfer.files[0]);
          }}
          onClick={() => pick.current?.click()}
        >
          <UploadCloud />
          <b>
            {source
              ? t("Replace logo", "လိုဂိုပြောင်းရန်")
              : t("Upload your business logo", "လုပ်ငန်းလိုဂို တင်ပါ")}
          </b>
          <small>
            {t("Drop or browse", "ပုံရွေးပါ")} · PNG, JPG, WebP · 5 MB
          </small>
        </button>
        <div className="bar">
          <button onClick={() => document.getElementById("photo71")?.click()}>
            <Camera />
            {t("Camera", "ကင်မရာ")}
          </button>
          <input
            id="photo71"
            hidden
            type="file"
            accept="image/*"
            capture="environment"
            onChange={(e) => upload(e.target.files?.[0])}
          />
          {p.published?.logo && (
            <button onClick={() => select(p.published!.logo!)}>
              {t("Use store logo", "ဆိုင်လိုဂိုသုံးရန်")}
            </button>
          )}
          {source && (
            <button
              onClick={() => {
                if (
                  confirm(
                    t(
                      "Remove the master and inherited artwork?",
                      "မူရင်းလိုဂိုကို ဖယ်ရှားမည်လား။",
                    ),
                  )
                ) {
                  change({
                    master: null,
                    edit: undefined,
                    overrides: custom,
                    ...Object.fromEntries(
                      roles
                        .filter((k) => !custom.includes(k))
                        .map((k) => [k, null]),
                    ),
                  });
                  setSource(undefined);
                  setEdit(initialTransform);
                  palette([]);
                }
              }}
            >
              {t("Remove", "ဖယ်ရန်")}
            </button>
          )}
        </div>
        {!!p.library?.length && (
          <details>
            <summary>{t("Saved artwork", "သိမ်းထားသောပုံများ")}</summary>
            {p.library.map((a) => (
              <button
                aria-label={t("Use saved artwork", "သိမ်းထားသောပုံသုံးရန်")}
                key={a}
                onClick={() => select(a)}
              >
                <Mark asset={a} name={d.name} project={p.id} bg="#eee" />
              </button>
            ))}
          </details>
        )}
        {source && (
          <>
            <div className="crop-layout">
              <div>
                <div className="checker">
                  <div
                    className="crop-frame"
                    style={{
                      background: edit.background ?? "transparent",
                      padding: edit.padding + "%",
                    }}
                  >
                    <div
                      tabIndex={0}
                      role="group"
                      aria-label={t(
                        "Crop · use arrow keys to move",
                        "မြားခလုတ်များဖြင့် ရွှေ့ပါ",
                      )}
                      className="crop-area"
                      style={{ inset: edit.padding + "%" }}
                      onKeyDown={(e) => {
                        if (e.key.startsWith("Arrow")) {
                          e.preventDefault();
                          pos(
                            edit.x +
                              (e.key === "ArrowRight"
                                ? 0.02
                                : e.key === "ArrowLeft"
                                  ? -0.02
                                  : 0),
                            edit.y +
                              (e.key === "ArrowDown"
                                ? 0.02
                                : e.key === "ArrowUp"
                                  ? -0.02
                                  : 0),
                          );
                        }
                      }}
                      onPointerDown={(e) => {
                        e.currentTarget.setPointerCapture(e.pointerId);
                        cursor.current = [e.clientX, e.clientY, edit.x, edit.y];
                      }}
                      onPointerMove={(e) => {
                        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                          const [x, y, a, b] = cursor.current,
                            n = e.currentTarget.clientWidth;
                          pos(a + (e.clientX - x) / n, b + (e.clientY - y) / n);
                        }
                      }}
                    >
                      {src && (
                        <img
                          alt={t("Crop preview", "ပုံဖြတ်နမူနာ")}
                          src={src}
                          draggable={false}
                          onLoad={(e) =>
                            measure([
                              e.currentTarget.naturalWidth,
                              e.currentTarget.naturalHeight,
                            ])
                          }
                          style={{
                            transform:
                              "translate(" +
                              edit.x * 100 +
                              "%," +
                              edit.y * 100 +
                              "%) rotate(" +
                              edit.rotation * 90 +
                              "deg) scale(" +
                              edit.zoom +
                              ")",
                          }}
                        />
                      )}
                    </div>
                  </div>
                </div>
                <small>
                  <Move /> {t("Drag to position", "ဖိဆွဲ၍ရွှေ့ပါ")} · {w} × {h}
                </small>
                <div className="bar">
                  <button onClick={() => adjust({ zoom: 1, x: 0, y: 0 })}>
                    {t("Fit", "အချိုးညှိရန်")}
                  </button>
                  <button
                    onClick={() =>
                      adjust({ zoom: Math.min(5, ratio), x: 0, y: 0 })
                    }
                  >
                    {t("Fill", "အပြည့်")}
                  </button>
                  <button
                    aria-label={t("Rotate", "လှည့်ရန်")}
                    onClick={() =>
                      adjust({ rotation: (edit.rotation + 1) % 4 })
                    }
                  >
                    <RotateCw /> 90°
                  </button>
                </div>
              </div>
              <div>
                {range("zoom", t("Zoom", "အရွယ်"), 0.5, 5, 0.01)}
                <div className="bar">
                  <button
                    aria-label={t("Zoom out", "ချုံ့ရန်")}
                    onClick={() => zoom(edit.zoom - 0.1)}
                  >
                    <Minus />
                  </button>
                  <button
                    aria-label={t("Zoom in", "ချဲ့ရန်")}
                    onClick={() => zoom(edit.zoom + 0.1)}
                  >
                    <Plus />
                  </button>
                  <button onClick={() => pos(0, 0)}>
                    {t("Centre", "အလယ်")}
                  </button>
                </div>
                {range("padding", t("Safe padding", "ဘေးလွတ်နေရာ"), 0, 38, 1)}
                <details>
                  <summary>{t("Position", "တည်နေရာ")}</summary>
                  {range("x", t("Horizontal", "အလျား"), -2.5, 2.5, 0.01)}
                  {range("y", t("Vertical", "ဒေါင်လိုက်"), -2.5, 2.5, 0.01)}
                </details>
                <label>{t("Background", "နောက်ခံ")}</label>
                <div className="bar">
                  <button
                    className={!edit.background ? "on" : ""}
                    onClick={() => adjust({ background: null })}
                  >
                    {t("Transparent", "အကြည်")}
                  </button>
                  <input
                    aria-label={t("Background colour", "နောက်ခံအရောင်")}
                    type="color"
                    value={edit.background || d.primary}
                    onChange={(e) => adjust({ background: e.target.value })}
                  />
                  <button
                    onClick={() =>
                      adjust({ background: edit.background || d.primary })
                    }
                  >
                    {t("Solid", "အရောင်")}
                  </button>
                </div>
              </div>
            </div>
            {w > 0 &&
              (ratio > 1.8 || Math.min(w, h) < 256 || edit.zoom > 1.5) && (
                <p className="quality">
                  {ratio > 1.8
                    ? t(
                        "Long logo. Fit preserves the full image. Consider a separate square icon.",
                        "ပုံရှည်ဖြစ်၍ အိုင်ကွန်သီးသန့်သုံးပါ။",
                      )
                    : t(
                        "Fine details may soften. Check the smallest preview.",
                        "ပုံသေးတွင် မရှင်းနိုင်ပါ။",
                      )}
                </p>
              )}
            {colors.length > 0 && (
              <>
                <h3>{t("Colours from your logo", "လိုဂိုမှ အရောင်များ")}</h3>
                <div className="bar">
                  {colors.map((c) => (
                    <button
                      key={c}
                      aria-label={t("Palette ", "အရောင် ") + c}
                      title={c}
                      className="suggest"
                      style={{
                        background: c,
                        color:
                          contrast(c, "#ffffff") >= 4.5 ? "white" : "black",
                      }}
                      onClick={() =>
                        change({
                          primary: c,
                          secondary:
                            contrast(c, "#ffffff") >= 4.5
                              ? "#ffffff"
                              : "#000000",
                        })
                      }
                    >
                      {d.primary === c ? <Check /> : c}
                    </button>
                  ))}
                </div>
              </>
            )}
            <div className="bar">
              <button className="primary" onClick={() => generate()}>
                <Sparkles />
                {t("Generate branding", "ပုံများပြင်ဆင်ရန်")}
              </button>
              <button onClick={() => adjust(initialTransform)}>
                <Undo2 />
                {t("Reset crop", "ပြန်ညှိရန်")}
              </button>
              {pending && (
                <button
                  onClick={() => {
                    setSource(undefined);
                    setEdit(d.edit ?? initialTransform);
                    palette([]);
                  }}
                >
                  {t("Cancel", "ပယ်ဖျက်ရန်")}
                </button>
              )}
            </div>
            {pending && (
              <small>
                {t(
                  "Apply the crop with Generate branding before leaving. Custom artwork stays unchanged.",
                  "မထွက်မီ ပုံများပြင်ဆင်ရန် နှိပ်ပါ။ စိတ်ကြိုက်ပုံများ မပြောင်းပါ။",
                )}
              </small>
            )}
          </>
        )}
        {message && (
          <div className="notice" role="status">
            {message}
          </div>
        )}
        {!p.store && (
          <div className="notice">
            <label>
              {t("Business category", "လုပ်ငန်းအမျိုးအစား")}
              <select
                onChange={(e) => {
                  const i = Number(e.target.value);
                  change({
                    catalogue: catalogues[i],
                    template: templates[i],
                    sections: defaults(templates[i]),
                  });
                }}
                value={catalogues.indexOf(d.catalogue)}
              >
                {catalogues.map((v, i) => (
                  <option key={v} value={i}>
                    {v} · {title(templates[i])}
                  </option>
                ))}
              </select>
            </label>
            <button onClick={() => jump(6)}>
              {t("Preview demo", "နမူနာကြည့်ရန်")} <ArrowRight />
            </button>
          </div>
        )}
      </div>
      <div className="brand-results">
        <div className="bar">
          <h2>{t("Branding preview", "အမှတ်တံဆိပ်နမူနာ")}</h2>
          <button onClick={() => toggle(!dark)}>
            {dark ? t("Light", "အလင်း") : t("Dark", "အမှောင်")}
          </button>
        </div>
        <div className={"proofs " + (dark ? "night" : "")}>
          <div className="web-proof">
            <small>
              {preview("favicon")} {d.name}　×
            </small>
            <div>
              {preview("logo")} <b>{d.name}</b>
            </div>
          </div>
          <div className="native-proof">
            <small>{t("App header", "အက်ပ်လိုဂို")}</small>
            {preview("header")} <b>{d.name}</b>
          </div>
          <div className="splash-proof" style={{ background: d.background }}>
            {preview("splash")}
            <small>{t("System splash", "အဖွင့်ပုံ")}</small>
          </div>
          <div className="masks">
            <small>{t("Android launcher", "အက်ပ်အိုင်ကွန်")}</small>
            {["circle", "round", "squircle", "square"].map((m) => (
              <span key={m}>{preview("launcher", d, m)}</span>
            ))}
          </div>
        </div>
        <label className="bar">
          {t("Launcher & splash background", "အိုင်ကွန်နှင့် အဖွင့်နောက်ခံ")}
          <input
            type="color"
            aria-label={t("Icon background", "အိုင်ကွန်နောက်ခံ")}
            value={d.background}
            onChange={(e) => change({ background: e.target.value })}
          />
          {d.background}
        </label>
        <h3>{t("Destinations", "အသုံးပြုမည့်နေရာများ")}</h3>
        {roles.map((k, i) => {
          const Icon = icons[i];
          return (
            <div className="placement" key={k}>
              {preview(k)}
              <div>
                <b>{names[k]}</b>
                <small>
                  {label(k)} ·{" "}
                  {k === "launcher" || k === "splash"
                    ? t("APK update", "APK အသစ်")
                    : t("Publish online", "အွန်လိုင်း")}
                </small>
              </div>
              {custom.includes(k) && (
                <button disabled={!source} onClick={() => generate(k)}>
                  {t("Inherit", "မူရင်းသုံးရန်")}
                </button>
              )}
              <button
                aria-label={t("Override " + k, names[k] + " ပြောင်းရန်")}
                onClick={() => {
                  document.getElementById("custom-" + k)?.click();
                }}
              >
                <Icon />
                {t("Replace", "ပြောင်းရန်")}
              </button>
              <input
                hidden
                id={"custom-" + k}
                type="file"
                aria-label={t("Custom " + k, "စိတ်ကြိုက် " + names[k])}
                accept="image/png,image/webp,image/jpeg"
                onChange={(e) => {
                  upload(e.target.files?.[0], k);
                  e.target.value = "";
                }}
              />
            </div>
          );
        })}
        <details>
          <summary>
            {t("Branding history & comparison", "မှတ်တမ်းနှင့် နှိုင်းယှဉ်မှု")}
          </summary>
          <select
            aria-label={t("Compare revision", "ဗားရှင်းနှိုင်းယှဉ်ရန်")}
            onChange={(e) => compare(p.history[Number(e.target.value)].design)}
            defaultValue=""
          >
            <option disabled value="">
              {t("Choose revision", "ဗားရှင်းရွေးပါ")}
            </option>
            {p.history.map((v, i) => (
              <option key={i} value={i}>
                #{v.revision} · {title(v.template)}
              </option>
            ))}
          </select>
          <small>{t("Earlier → Draft", "ယခင် → မူကြမ်း")}</small>
          {roles.map((k) => (
            <div key={k} className="placement">
              {preview(k, before)}
              <ArrowRight />
              {preview(k)}
              {names[k]} {before[k] !== d[k] ? "•" : ""}
            </div>
          ))}
          <button
            disabled={!!pending || busy}
            onClick={() => {
              if (
                confirm(
                  t("Restore as an unpublished draft?", "မူကြမ်းပြန်ယူမည်လား။"),
                )
              )
                change({
                  ...before,
                  name: p.app ? d.name : before.name,
                  master: before.master,
                  header: before.header,
                  favicon: before.favicon,
                  overrides: before.overrides,
                  edit: before.edit,
                });
            }}
          >
            {t("Restore as draft", "မူကြမ်းပြန်ယူရန်")}
          </button>
        </details>
      </div>
    </div>
  );
}
