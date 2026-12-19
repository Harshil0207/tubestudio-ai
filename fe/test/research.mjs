import test from "node:test";
import assert from "node:assert/strict";
import { parseTrendsCsv, researchUrl } from "../components/studio/research-data.ts";

test("imports Google Trends CSV metadata, quoted topics and below-one values", () => {
  const csv = '\uFEFFCategory: All categories\r\n\r\nWeek,"Toy cars, India",Race cars\r\n2026-12-06,100,<1\r\n2026-12-13,0,22\r\n';
  assert.deepEqual(parseTrendsCsv(csv), {
    period: "Week",
    topics: ["Toy cars, India", "Race cars"],
    points: [
      { date: "2026-12-06", values: ["100", "<1"] },
      { date: "2026-12-13", values: ["0", "22"] },
    ],
  });
  assert.throws(() => parseTrendsCsv("Title,Topic\nhello,10"), /Interest over time/);
  assert.throws(() => parseTrendsCsv("Week,Topic\n2026-12-06,101"), /unsupported/);
  assert.throws(() => parseTrendsCsv("Week,Topic"), /no interest data/);
});

test("research links accept web sources and reject executable URLs or credentials", () => {
  assert.equal(researchUrl(" https://example.org/news "), "https://example.org/news");
  assert.equal(researchUrl("javascript:alert(1)"), null);
  assert.equal(researchUrl("https://user:pass@example.org"), null);
});
