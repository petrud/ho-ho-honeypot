import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import assert from "node:assert/strict";

const src = readFileSync(new URL("../src/site/backend/format.js", import.meta.url), "utf8");
const root = {};
new Function("root", src.replace("typeof window !== 'undefined' ? window : globalThis", "root"))(root);
const F = root.BACKEND_FORMAT;

describe("Bot’s-eye view freshness", () => {
  it("shows the last-event age when the feed is live and the last bot is old", () => {
    assert.equal(
      F.freshnessText({ now: 200000, updatedAt: 20000, failed: false }),
      "3 min ago",
    );
  });

  it("shows the closed chimney line instead of OFFLINE when stats are fresh", () => {
    assert.equal(
      F.freshnessText({
        now: 20000,
        updatedAt: 8000,
        failed: false,
        closed: true,
        reopensAt: "2026-12-21T00:00:00.000Z",
      }),
      "CHIMNEY CLOSED FOR THE NIGHT, REOPENS 21 DEC 2026, 00:00 UTC",
    );
  });

  it("marks a grown bar scale as rounded down", () => {
    assert.equal(F.scaleLabel(10), "EACH SQUARE = 10 BOTS, ROUNDED DOWN");
    assert.equal(F.repoVisible(""), false);
    assert.equal(F.labAllowed(""), false);
  });

  it("keeps scanner probes out of the empty wild check", () => {
    const parsed = F.parseStats({
      source: "wild",
      tiers: { visitor: { count: 2 }, naughty: { count: 0 }, thief: { count: 0 } },
      probes: 9,
    });
    assert.equal(parsed.probes, 9);
    assert.equal(parsed.visitor, 2);
    assert.equal(parsed.empty, false);
  });

  it("keeps OFFLINE for a failed fetch", () => {
    assert.equal(
      F.freshnessText({ now: 200000, updatedAt: 20000, failed: true, closed: true }),
      "OFFLINE, LAST UPDATE 3 MIN AGO",
    );
  });

  it("does not double the self-identified prefix on recent event labels", () => {
    const row = F.safeEvent({
      time: "2026-12-20T18:06:51.549Z",
      tier: "naughty",
      ua_family: "self-identified as GPTBot",
      floor: 26,
    });
    assert.equal(F.familyLabel(row), "self-identified as GPTBot");
  });

  it("ranks the top three bots by visits and by sequential floor", () => {
    const rows = [
      { ua_family: "ClaudeBot", visits: 12, floor: 8 },
      { ua_family: "GPTBot", visits: 40, floor: 7 },
      { ua_family: "PerplexityBot", visits: 18, floor: 9 },
      { ua_family: "unknown", visits: 3, floor: 2 },
    ];
    assert.deepEqual(
      F.topVisits(rows, 3).map((row) => row.ua_family),
      ["GPTBot", "PerplexityBot", "ClaudeBot"],
    );
    assert.deepEqual(
      F.topFloors(rows, 3).map((row) => row.ua_family),
      ["PerplexityBot", "ClaudeBot", "GPTBot"],
    );
    assert.equal(F.labName({ ua_family: "GPTBot" }), "OpenAI");
    assert.equal(F.labName({ ua_family: "ChatGPT-User" }), "OpenAI");
    assert.equal(F.labName({ ua_family: "unknown" }), "");
  });

  it("labels a null recent tier instead of leaving it empty", () => {
    const admin = F.safeEvent({
      time: "2026-12-20T18:06:51.549Z",
      tier: null,
      ua_family: "self-identified as ChatGPT-User",
      floor: null,
    });
    const floor = F.safeEvent({
      time: "2026-12-20T18:06:51.549Z",
      tier: null,
      ua_family: "self-identified as unknown",
      floor: 3,
    });
    assert.equal(admin.tier, "opened the admin page");
    assert.equal(floor.tier, "opened a floor");
  });
});
