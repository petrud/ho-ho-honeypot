import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { publicStats } from "../src/worker/counter.js";
import { evaluateCaps } from "../src/worker/caps.js";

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
    assert.equal(closed.trap_status, "hourly_cap");
    assert.equal(closed.reopens_at, "2026-12-19T11:00:00.000Z");
    assert.equal(closed.counts_complete, false);
  });
});
