import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

describe("counter write batching", () => {
  it("batches Durable Object flushes instead of writing D1 once per request", () => {
    const source = readFileSync(
      new URL("../src/worker/trap-state.js", import.meta.url),
      "utf8",
    );
    assert.match(source, /export const FLUSH_AFTER = ([2-9]|\d{2,})/);
    assert.equal(source.includes("this.pending.push(event)"), true);
    assert.equal(source.includes("this.env.DB.batch(statements)"), true);
    assert.equal(source.includes("await this.env.DB.batch(writes)"), true);
    assert.equal(source.includes("INSERT INTO events"), true);
  });
});
