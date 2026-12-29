import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { config, extraction, source } from "../lib/imports/schema";
import { parseCaption } from "../lib/imports/parser";
import { client, openai } from "../lib/imports/provider";
test("170 synthetic Myanmar sales captions against independent expected fields", () => {
  const fixture = (n: string) =>
    JSON.parse(readFileSync("tests/fixtures/imports/" + n + ".json", "utf8"));
  const captions: string[] = fixture("captions"),
    expected = fixture("expected");
  const totals = Array(8).fill(0);
  const begin = performance.now();
  for (const [i, caption] of captions.entries()) {
    const p = parseCaption(caption).items[0];
    const [price, old, currency, category, variants, conflict] = expected[i];
    const factual = [
      p.brand,
      p.model,
      p.material,
      p.volume,
      p.weight,
      p.pack,
      p.style,
    ].every((v) => !v);
    const ok = [
      p.price === price,
      p.original === old,
      p.currency === currency,
      p.category === category,
      JSON.stringify(p.variants.map((x) => x.price).filter(Boolean)) ===
        JSON.stringify(variants),
      p.conflicts.includes("price") === conflict,
      p.missing.includes("price") === (price === null),
      factual,
    ];
    ok.forEach((v, k) => (totals[k] += Number(v)));
  }
  console.log(
    "Deterministic parser price, original, currency, category, option prices, conflict, missing, empty unsupported fields",
    totals,
    "ms",
    performance.now() - begin,
  );
  assert.equal(totals[0], captions.length);
  assert.equal(totals[1], captions.length);
  assert.equal(totals[5], captions.length);
});
test("No price inferred from ranges, model numbers, installment amounts, delivery fees or captions with missing prices", () => {
  for (const input of [
    "Delivery fee 3000 Ks",
    "Phone 09123456789",
    "2025-01-02",
    "Model X720",
    "12 installments 5000 MMK",
    "35k–50k",
    "၃၀၀၀၀ - ၅၀၀၀၀ ကျပ်",
    "5 pcs for 10k",
    "ဈေးမပါ",
  ])
    assert.equal(parseCaption(input).items[0].price, null, input);
  const fashion = parseCaption(
    "Korea Design အသစ်လေးပါ\n၃၅၀၀၀ ကျပ်\nBlack White Pink S M L XL",
  );
  assert.equal(fashion.items[0].variants.length, 12);
  assert.equal(fashion.items[0].price, 35000);
  assert.throws(() =>
    source.parse({
      caption: "",
      media: [],
      reference: "https://facebook.com.attacker.invalid",
      consent: true,
    }),
  );
  assert.throws(() => extraction.parse({ ...fashion, publish: true }));
});
test("Official SDK with simulated HTTP handles partial speech failure, redaction and strict monetary evidence", async () => {
  let calls = 0;
  const api = client(config.parse({}), "fixture", async (url, options) => {
    if (String(url) === "data:,") return new Response("");
    calls++;
    if (String(url).endsWith("transcriptions"))
      return Response.json({ error: { message: "offline" } }, { status: 503 });
    assert(String(url).endsWith("/responses"));
    const request = JSON.parse(String(options?.body));
    assert.equal(request.store, false);
    assert.equal(request.text.format.strict, true);
    assert(!JSON.stringify(request.input).includes("09123456789"));
    assert.equal(request.input[0].content[1].type, "input_image");
    const output = parseCaption("Dress 45k");
    output.items[0].brand = "Invented";
    return Response.json({
      object: "response",
      status: "completed",
      output: [
        {
          type: "message",
          role: "assistant",
          content: [{ type: "output_text", text: JSON.stringify(output) }],
        },
      ],
      usage: { total_tokens: 88 },
    });
  });
  const out = await openai(api).extract(
    config.parse({ audio: true }),
    "Dress\n09123456789",
    {
      images: [Buffer.from("fake")],
      audio: Buffer.from("audio"),
      frames: 1,
      seconds: 2,
      partial: false,
    },
  );
  assert.equal(calls, 2);
  assert(out.partial);
  assert.equal(out.result.items[0].price, null);
  assert.equal(out.result.items[0].brand, "");
  assert.equal(out.tokens, 88);
});
