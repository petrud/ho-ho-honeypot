import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { applyEvent, emptyCounter } from "../src/worker/counter.js";
import { applyOracleEvent, emptyOracle, oracleStats } from "./oracle.js";
import { publicStats, statsFromState } from "../src/worker/counter.js";

function event(n) {
  return {
    id: `v${n}`,
    timestamp: "2026-12-19T10:00:00.000Z",
    tier: "naughty",
    ua_family: "GPTBot",
    floor: 1,
    visitor_hash: `hash-${n}`,
    user_initiated: false,
    source: "lab",
    path: "/chimney/1",
    jumped: false,
    visitor: true,
    naughty: true,
    thief: false,
    curious: false,
    closed: false,
    rate_limited: false,
  };
}

describe("keyed daily uniques", () => {
  it("keeps public counts identical to the oracle with 20,000 visitor hashes", () => {
    const next = emptyCounter();
    const oracle = emptyOracle();
    const started = process.cpuUsage();
    const wall = process.hrtime.bigint();
    for (let i = 0; i < 20000; i += 1) {
      const item = event(i);
      applyEvent(next, item);
      applyOracleEvent(oracle, item);
    }
    const cpu = process.cpuUsage(started);
    const elapsedMs = Number(process.hrtime.bigint() - wall) / 1e6;
    const cpuMs = (cpu.user + cpu.system) / 1000;
    const live = publicStats(statsFromState(next), "lab");
    const old = publicStats(oracleStats(oracle), "lab");
    assert.equal(live.tiers.visitor.count, 20000);
    assert.equal(live.tiers.naughty.count, 20000);
    assert.equal(live.tiers.visitor.count, old.tiers.visitor.count);
    assert.equal(live.tiers.naughty.count, old.tiers.naughty.count);
    assert.equal(next.dailyUniques.size, 40000);
    assert.equal(next.newUniques.length, 40000);

    const repeatStarted = process.cpuUsage();
    applyEvent(next, event(0));
    const repeatCpu = process.cpuUsage(repeatStarted);
    const repeatCpuMs = (repeatCpu.user + repeatCpu.system) / 1000;
    assert.equal(next.aggregates.visitor, 20000);
    assert.equal(next.newUniques.length, 40000);

    console.log(
      JSON.stringify({
        visitors: 20000,
        unique_rows_written: next.newUniques.length,
        cpu_ms_total: Number(cpuMs.toFixed(3)),
        cpu_ms_per_request: Number((cpuMs / 20000).toFixed(4)),
        wall_ms_per_request: Number((elapsedMs / 20000).toFixed(4)),
        repeat_cpu_ms: Number(repeatCpuMs.toFixed(4)),
      }),
    );
  });
});
