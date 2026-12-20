import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { formatStats, formatWaveTable, summariseWave } from "../report.mjs";

describe("wave report", () => {
  it("summarises visitors, pages per visitor, and errors", () => {
    const summary = summariseWave([
      { pages: 4, errors: 0 },
      { pages: 2, errors: 1 },
    ]);
    assert.deepEqual(summary, {
      visitors: 2,
      pages: 6,
      pagesPerVisitor: 3,
      errors: 1,
    });
  });

  it("prints the visitor label in the table", () => {
    const table = formatWaveTable([
      {
        label: "w1-01-obey-GPTBot",
        behaviour: "obey",
        pages: 3,
        errors: 0,
      },
    ]);
    assert.equal(table.includes("w1-01-obey-GPTBot"), true);
    assert.equal(table.includes("pages/visitor 3.00"), true);
  });

  it("prints stats counts or counting starts soon", () => {
    assert.equal(formatStats(null), "counting starts soon");
    const text = formatStats({
      source: "lab",
      trap_status: "open",
      updated_at: "2026-12-20T00:00:00.000Z",
      curious_humans: 1,
      tiers: {
        visitor: { count: 2 },
        naughty: { count: 2 },
        thief: { count: 0 },
      },
    });
    assert.equal(text.includes("bots that fell in 2"), true);
    assert.equal(text.includes("curious humans 1"), true);
  });
});
