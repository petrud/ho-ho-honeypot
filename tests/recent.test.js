import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createTrapHarness, makeEvent } from "./do-harness.js";
import { publicRecentEvent } from "../src/worker/counter.js";
import worker from "../src/worker/index.js";

const IP_LIKE = /\b\d{1,3}(?:\.\d{1,3}){3}\b/;
const HASH_LIKE = /\b[a-f0-9]{16,}\b/i;

function walkStrings(value, visit) {
  if (typeof value === "string") visit(value);
  else if (Array.isArray(value)) value.forEach((item) => walkStrings(item, visit));
  else if (value && typeof value === "object") {
    Object.values(value).forEach((item) => walkStrings(item, visit));
  }
}

describe("recent stats events", () => {
  it("returns the last wild events without lab rows or private fields", async () => {
    const harness = await createTrapHarness({ env: { SOURCE: "wild" } });
    await harness.trap.record(
      makeEvent({
        id: "lab-1",
        timestamp: "2026-12-20T10:00:00.000Z",
        ua_family: "GPTBot",
        floor: 1,
        visitor_hash: "aabbccddeeff00112233445566778899",
        visitor: true,
        source: "lab",
      }),
    );
    await harness.trap.record({
      ...makeEvent({
        id: "wild-1",
        timestamp: "2026-12-20T10:01:00.000Z",
        tier: "visitor",
        ua_family: "GPTBot",
        floor: 4,
        visitor_hash: "11223344556677889900aabbccddeeff",
        visitor: true,
      }),
      source: "wild",
      path: "/chimney/4",
    });
    await harness.trap.flush();
    const stats = await harness.trap.stats({
      dailyCap: 150000,
      hourlyCap: 18750,
      campaignCap: 800000,
    });
    const recent = (stats.recent || []).map(publicRecentEvent);
    assert.equal(recent.length, 1);
    assert.equal(recent[0].ua_family, "self-identified as GPTBot");
    assert.equal(recent[0].floor, 4);
    assert.equal(recent[0].floor_label, "deepest floor 4");
    assert.equal(recent[0].time, "2026-12-20T10:01:00.000Z");
    walkStrings(recent, (text) => {
      assert.equal(IP_LIKE.test(text), false);
      assert.equal(HASH_LIKE.test(text), false);
      assert.equal(text.includes("/chimney/"), false);
    });
    assert.equal(JSON.stringify(recent).includes("visitor_hash"), false);
    assert.equal(JSON.stringify(recent).includes("11223344556677889900aabbccddeeff"), false);
  });

  it("never lets a wild Worker stats response include lab events", async () => {
    const env = {
      SOURCE: "wild",
      STATS_CACHE_SECONDS: "20",
      TRAP_STATE: {
        idFromName() {
          return "global";
        },
        get() {
          return {
            async stats() {
              return {
                visitor: 1,
                naughty: 0,
                thief: 0,
                curious: 0,
                probe: 0,
                user_initiated_thief: 0,
                updated_at: "2026-12-20T10:01:00.000Z",
                deepest: [],
                trap_status: "open",
                reopens_at: null,
                counts_complete: true,
                recent: [
                  {
                    timestamp: "2026-12-20T10:01:00.000Z",
                    tier: "visitor",
                    ua_family: "GPTBot",
                    floor: 2,
                    source: "wild",
                  },
                ],
              };
            },
          };
        },
      },
    };
    const response = await worker.fetch(
      new Request("https://example.test/api/stats"),
      env,
    );
    const body = await response.json();
    assert.equal(response.status, 200);
    assert.equal(body.source, "wild");
    assert.equal(Array.isArray(body.recent), true);
    assert.equal(body.recent.length, 1);
    assert.equal(body.recent[0].ua_family, "self-identified as GPTBot");
    assert.equal(body.recent[0].floor_label, "deepest floor 2");
    assert.equal(Array.isArray(body.families), true);
    walkStrings(body.recent, (text) => {
      assert.equal(IP_LIKE.test(text), false);
      assert.equal(HASH_LIKE.test(text), false);
    });
  });

  it("replaces a null recent tier with a plain label", () => {
    const admin = publicRecentEvent({
      timestamp: "2026-12-20T10:02:00.000Z",
      tier: null,
      ua_family: "ChatGPT-User",
      floor: null,
    });
    const floor = publicRecentEvent({
      timestamp: "2026-12-20T10:03:00.000Z",
      tier: null,
      ua_family: "unknown",
      floor: 3,
    });
    assert.equal(admin.tier, "opened the admin page");
    assert.equal(floor.tier, "opened a floor");
    assert.equal(floor.floor_label, "deepest floor 3");
  });
});
