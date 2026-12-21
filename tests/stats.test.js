import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { publicStats } from "../src/worker/counter.js";
import { evaluateCaps } from "../src/worker/caps.js";
import worker from "../src/worker/index.js";

describe("/api/stats cap fields", () => {
  it("includes trap_status, reopen time and counts_complete", () => {
    const open = publicStats(
      {
        visitor: 1,
        naughty: 1,
        thief: 0,
        curious: 0,
        user_initiated_thief: 0,
        closed_attempts: 0,
        rate_limited: 0,
        updated_at: "2026-12-19T10:00:00.000Z",
        deepest: [],
        trap_status: "open",
        reopens_at: null,
        counts_complete: true,
      },
      "lab",
    );
    assert.equal(open.trap_status, "open");
    assert.equal(open.reopens_at, null);
    assert.equal(open.counts_complete, true);

    const capped = evaluateCaps({
      hourlyCount: 10,
      dailyCount: 10,
      campaignCount: 10,
      hourlyCap: 10,
      dailyCap: 100,
      campaignCap: 100,
      now: Date.parse("2026-12-19T10:15:00.000Z"),
    });
    const closed = publicStats(
      {
        visitor: 1,
        naughty: 1,
        thief: 0,
        curious: 0,
        user_initiated_thief: 0,
        closed_attempts: 0,
        rate_limited: 0,
        updated_at: "2026-12-19T10:15:00.000Z",
        deepest: [],
        trap_status: capped.status,
        reopens_at: capped.reopens_at,
        counts_complete: capped.ok,
      },
      "lab",
    );
    assert.equal(closed.trap_status, "closed");
    assert.equal(closed.reopens_at, "2026-12-19T11:00:00.000Z");
    assert.equal(closed.counts_complete, false);
  });

  it("returns 200 JSON when the trap is closed for the daily cap", async () => {
    const env = {
      SOURCE: "lab",
      STATS_CACHE_SECONDS: "20",
      TRAP_STATE: {
        idFromName() {
          return "global";
        },
        get() {
          return {
            async stats() {
              return {
                visitor: 4,
                naughty: 2,
                thief: 1,
                curious: 0,
                probe: 0,
                user_initiated_thief: 0,
                closed_attempts: 3,
                rate_limited: 0,
                updated_at: "2026-12-20T18:00:00.000Z",
                deepest: [],
                trap_status: "daily_cap",
                reopens_at: "2026-12-21T00:00:00.000Z",
                counts_complete: false,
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
    assert.equal(response.headers.get("content-type").includes("application/json"), true);
    assert.equal(body.trap_status, "closed");
    assert.equal(body.reopens_at, "2026-12-21T00:00:00.000Z");
    assert.equal(body.tiers.visitor.count, 4);
  });

  it("keeps lab and wild stats in separate caches", async () => {
    const store = new Map();
    const previous = globalThis.caches;
    globalThis.caches = {
      default: {
        async match(request) {
          const hit = store.get(request.url);
          return hit ? hit.clone() : undefined;
        },
        async put(request, response) {
          store.set(request.url, response);
        },
      },
    };

    const envFor = (source, visitor) => ({
      SOURCE: source,
      STATS_CACHE_SECONDS: "20",
      TRAP_STATE: {
        idFromName() {
          return "global";
        },
        get() {
          return {
            async stats() {
              return {
                visitor,
                naughty: 0,
                thief: 0,
                curious: 0,
                probe: 0,
                user_initiated_thief: 0,
                updated_at: "2026-12-20T18:00:00.000Z",
                deepest: [],
                trap_status: "open",
                reopens_at: null,
                counts_complete: true,
              };
            },
          };
        },
      },
    });

    try {
      const lab = await worker.fetch(
        new Request("https://example.test/api/stats"),
        envFor("lab", 2),
      );
      const wild = await worker.fetch(
        new Request("https://example.test/api/stats"),
        envFor("wild", 0),
      );
      const labBody = await lab.json();
      const wildBody = await wild.json();
      assert.equal(labBody.source, "lab");
      assert.equal(labBody.tiers.visitor.count, 2);
      assert.equal(wildBody.source, "wild");
      assert.equal(wildBody.tiers.visitor.count, 0);
      assert.equal(store.size, 2);
    } finally {
      if (previous === undefined) delete globalThis.caches;
      else globalThis.caches = previous;
    }
  });
});
