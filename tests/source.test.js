import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createTrapHarness } from "./do-harness.js";

describe("wild source isolation", () => {
  it("keeps production on a separate wild database from staging lab", () => {
    const wrangler = readFileSync(new URL("../wrangler.toml", import.meta.url), "utf8");
    const production = wrangler.split("[env.staging]")[0];
    const staging = wrangler.split("[env.staging]")[1] || "";
    assert.equal(production.includes('SOURCE = "wild"'), true);
    assert.equal(production.includes('database_name = "chimney-wild"'), true);
    assert.equal(staging.includes('SOURCE = "lab"'), true);
    assert.equal(staging.includes('database_name = "chimney-lab"'), true);
    assert.equal(production.includes("chimney-lab"), false);
  });

  it("never counts lab rows on a wild Worker", async () => {
    const harness = await createTrapHarness({ env: { SOURCE: "wild" } });
    await harness.trap.record({
      id: "lab-1",
      timestamp: "2026-12-20T10:00:00.000Z",
      tier: "visitor",
      ua_family: "GPTBot",
      floor: 1,
      visitor_hash: "hash-lab",
      user_initiated: false,
      source: "lab",
      path: "/chimney/1",
      jumped: false,
      visitor: true,
      naughty: true,
    });
    await harness.trap.record({
      id: "wild-1",
      timestamp: "2026-12-20T10:01:00.000Z",
      tier: "visitor",
      ua_family: "GPTBot",
      floor: 2,
      visitor_hash: "hash-wild",
      user_initiated: false,
      source: "wild",
      path: "/chimney/2",
      jumped: false,
      visitor: true,
      naughty: true,
    });
    const stats = await harness.trap.stats({
      dailyCap: 150000,
      hourlyCap: 18750,
      campaignCap: 800000,
    });
    assert.equal(stats.visitor, 1);
    const stored = harness.memory.snapshot().events;
    assert.equal(stored.length, 1);
    assert.equal(stored[0].source, "wild");
    assert.equal(stored.some((row) => row.source === "lab"), false);
  });
});
