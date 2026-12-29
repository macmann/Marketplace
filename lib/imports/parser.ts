import { extraction, type Item } from "./schema";
export const digits = (s: string) =>
  s
    .replace(/[၀-၉]/g, (d) => String(d.charCodeAt(0) - 4160))
    .replace(/(\d),(?=\d{3}(?!\d))/g, "$1");
const currency = /ကျပ်|ks\b|mmk|သောင်း|သိန်း|\dk\b/i;
const blocked =
  /delivery|shipping|deposit|instal+ment|wholesale|phone\s*[:+]\s*\d|discount|off\b|ပို့ခ|စရံ|အရစ်ကျ|လက်ကား|ဖုန်း|လျှော့|ပို့ဆောင်ခ|\d+\s*(?:pcs|ခု|ထည်)\s*(?:for|ဝယ်|ယူ)/i;
function parseOne(raw: string): Item {
  const normalized = digits(raw),
    prices: number[] = [],
    old: number[] = [],
    variants: Item["variants"] = [],
    evidence: Item["evidence"] = [];
  let ambiguous = false;
  for (const part of normalized.split(
    /\n|;|[|]|,(?!\d)|(?=delivery|shipping|deposit|ပို့ခ|စရံ)/i,
  )) {
    const line = part.trim();
    if (blocked.test(line)) continue;
    if (/(?:USD|THB|CNY|[$€£])|(?:\d+\s*(?:to|–|-)\s*\d+)/i.test(line)) {
      ambiguous = true;
      continue;
    }
    const storage = line.match(/\b(\d+\s*(?:GB|TB))\b/i)?.[1];
    const clean = line.replace(
      /\b\d+\s*(GB|TB|ml|kg|cm)\b|\d+[\/-]\d+[\/-]\d+|(?:\+?959|09)\d{7,10}/gi,
      "",
    );
    if (/\d\s*k?\s*(?:-|–|~|to|မှ)\s*\d/i.test(clean)) ambiguous = true;
    if (/\d+[.,]\d+\s*(?:ks|mmk|ကျပ်)/i.test(clean)) {
      ambiguous = true;
      continue;
    }
    const matches = [
      ...clean.matchAll(
        /(\d+(?:\.\d+)?)\s*(သိန်း(?:\s*\d+\s*သောင်း)?|သောင်းခွဲ|သောင်း|k\b)?\s*(ကျပ်|ks\b|mmk)?/gi,
      ),
    ];
    for (const m of matches) {
      const prefix = clean.slice(0, m.index),
        original = /(?:အရင်ဈေး|အရင်စျေး|original|was|old)\s*:?\s*$/i.test(
          prefix,
        );
      if (
        !m[2] &&
        !m[3] &&
        !original &&
        !/(?:price|now|MMK|ဈေး|စျေး|အခု)\s*[:=]?\s*$/i.test(prefix) &&
        !(storage && +m[1] >= 1000)
      )
        continue;
      const u = m[2] || "",
        value =
          +m[1] *
            (u.startsWith("သိန်း")
              ? 100000
              : u.startsWith("သောင်း")
                ? 10000
                : u
                  ? 1000
                  : 1) +
          (u.includes("ခွဲ") ? 5000 : Number(u.match(/\d+/)?.[0] || 0) * 10000);
      if (!Number.isSafeInteger(value) || value < 1 || value > 999999999999)
        continue;
      (original ? old : prices).push(value);
      if (storage && !original) variants.push({ label: storage, price: value });
      evidence.push({
        field: original ? "original" : "price",
        origin: "caption",
        quote: m[0].trim().slice(0, 120),
        confidence: 0.95,
      });
    }
  }
  const colour = [
      ...new Set(
        normalized.match(
          /\b(?:black|white|pink|blue|red|green|gold|yellow|purple)\b|အနက်|အဖြူ|အနီ/gi,
        ) || [],
      ),
    ],
    size = [...new Set(normalized.match(/\b(?:XS|S|M|L|XL|XXL)\b/g) || [])];
  const mapped =
    variants.length > 1 &&
    variants.length === prices.length &&
    new Set(variants.map((v) => v.label)).size === variants.length;
  if (!variants.length)
    for (const c of colour.length ? colour : [""])
      for (const t of size.length ? size : [""])
        if (c || t) variants.push({ label: (c + " " + t).trim(), price: null });
  const conflict =
    ambiguous ||
    (!mapped && new Set(prices).size > 1) ||
    old.length > 1 ||
    !!(old[0] && prices[0] && old[0] <= prices[0]);
  const price = conflict
    ? null
    : mapped
      ? Math.min(...prices)
      : prices[0] || null;
  const first = raw
    .trim()
    .split("\n")[0]
    .split(
      /[၀-၉\d]+(?:[,\d၀-၉]*)(?:\s*ကျပ်|\s*Ks|\s*MMK|k\b|\s*သောင်း|\s*သိန်း)/i,
    )[0]
    .trim();
  const name = /အရင်|price|^was |delivery|^original|^ဈေး|^စျေး|^\d+$/i.test(
    first,
  )
    ? ""
    : first.slice(0, 120);
  return {
    name,
    originalName: name,
    description: "",
    short: "",
    price,
    original: price && old[0] > price ? old[0] : null,
    currency: prices.length || currency.test(raw) ? "MMK" : "unknown",
    category: /dress|shirt|fashion|korea design|အင်္ကျီ/i.test(raw)
      ? "Fashion"
      : /phone|GB|laptop/i.test(raw)
        ? "Electronics"
        : /serum|cream|lipstick/i.test(raw)
          ? "Beauty"
          : "",
    brand: "",
    colour: colour.slice(0, 10),
    size,
    material: "",
    style: "",
    weight: "",
    volume: "",
    pack: "",
    model: "",
    attributes: [],
    variants: variants.slice(0, 40),
    tags: (raw.match(/#[\p{L}\p{M}\d]+/gu) || [])
      .slice(0, 12)
      .map((v) => v.slice(0, 120)),
    cover: null,
    collection: "",
    language: /[က-၏]/.test(raw)
      ? /[a-z]/i.test(raw)
        ? "mixed"
        : "my"
      : raw
        ? "en"
        : "unknown",
    missing: [
      ...(!name ? ["name"] : []),
      ...(!price ? ["price"] : []),
      "availability",
    ],
    conflicts: conflict ? ["price"] : [],
    evidence: evidence.slice(0, 40),
  };
}
export function parseCaption(raw: string, max = 4) {
  const rows = raw
    .split("\n")
    .filter(
      (l) =>
        currency.test(digits(l)) &&
        !blocked.test(l) &&
        !/(GB|TB|အရင်|အခု|original|now)/i.test(l) &&
        parseOne(l).name,
    );
  const items =
    rows.length > 1 ? rows.slice(0, max).map(parseOne) : [parseOne(raw)];
  return extraction.parse({
    version: 1,
    relationship:
      items.length > 1
        ? "multiple"
        : items[0].variants.length
          ? "variants"
          : "single",
    items,
  });
}
