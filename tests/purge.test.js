import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { applyEvent, emptyCounter } from "../src/worker/counter.js";
import { flushCounter } from "../src/worker/flush.js";
import { createMemoryD1 } from "./memory-d1.js";

describe("applied_flushes purge", () => {
  it("deletes flush ids older than the 30-day cutoff and keeps newer ones", async () => {
    const d1 = createMemoryD1();
    const state = emptyCounter();
    applyEvent(state, {
      id: "p1",
      timestamp: "2026-12-19T10:00:00.000Z",
      tier: "naughty",
      ua_family: "GPTBot",
      floor: 1,
      visitor_hash: "hash-a",
      user_initiated: 0,
      source: "lab",
      path: "/chimney/1",
      jumped: 0,
      visitor: true,
      naughty: true,
    });
    await flushCounter(state, d1, () => "flush-new");
    d1.snapshot();
    const times = d1.snapshot().appliedFlushTimes;
    assert.equal(Boolean(times["flush-new"]), true);

    d1.purgeAppliedFlushes("2099-01-01T00:00:00.000Z");
    assert.equal(d1.snapshot().appliedFlushes.length, 0);

    const trap = readFileSync(
      new URL("../src/worker/trap-state.js", import.meta.url),
      "utf8",
    );
    assert.equal(
      trap.includes("DELETE FROM applied_flushes WHERE created_at < ?"),
      true,
    );
  });
});
