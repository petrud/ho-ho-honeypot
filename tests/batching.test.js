import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

describe("counter write batching", () => {
  it("batches Durable Object flushes instead of writing D1 once per request", () => {
    const trap = readFileSync(
      new URL("../src/worker/trap-state.js", import.meta.url),
      "utf8",
    );
    const flush = readFileSync(
      new URL("../src/worker/flush.js", import.meta.url),
      "utf8",
    );
    assert.match(trap, /export const FLUSH_AFTER = ([2-9]|\d{2,})/);
    assert.equal(trap.includes("pending_events"), true);
    assert.equal(trap.includes("pending_agg"), true);
    assert.equal(flush.includes("INSERT INTO events"), true);
    assert.equal(flush.includes("value = value + excluded.value"), true);
    assert.equal(flush.includes("INSERT INTO applied_flushes"), true);
  });
});
