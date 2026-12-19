import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { publicStats, statsFromState } from "../src/worker/counter.js";
import { applyOracleEvent, emptyOracle, oracleStats } from "./oracle.js";
import {
  createTrapHarness,
  makeEvent,
  pendingCount,
  restartTrap,
} from "./do-harness.js";

function comparable(stats) {
  const copy = { ...stats };
  delete copy.updated_at;
  delete copy.trap_status;
  delete copy.reopens_at;
  delete copy.counts_complete;
  delete copy.write_stats;
  return copy;
}

function oracleFor(events) {
  const state = emptyOracle();
  for (const event of events) applyOracleEvent(state, event);
  return publicStats(oracleStats(state), "lab");
}

function crawlerEvents(count, start = 1) {
  return Array.from({ length: count }, (_, index) => {
    const n = start + index;
    return makeEvent({
      id: `evt-${n}`,
      visitor: true,
      naughty: true,
      floor: ((n - 1) % 12) + 1,
      visitor_hash: "hash-a",
    });
  });
}

async function drain(trap) {
  for (let i = 0; i < 8; i += 1) {
    await trap.flush();
    if (pendingCount(trap.ctx?.storage?.sql || { exec: () => ({ toArray: () => [{ n: 0 }] }) }) === 0) {
      break;
    }
  }
}

async function publicFromTrap(trap) {
  const raw = await trap.stats({
    hourlyCap: 1000,
    dailyCap: 1000,
    campaignCap: 1000,
  });
  return publicStats(raw, "lab");
}

describe("flush race", () => {
  it("keeps an event recorded during a slow flush", async () => {
    let release;
    const gate = new Promise((resolve) => {
      release = resolve;
    });
    let entered;
    const enteredBatch = new Promise((resolve) => {
      entered = resolve;
    });
    let batches = 0;
    const harness = await createTrapHarness({
      hooks: {
        async beforeBatch() {
          batches += 1;
          if (batches === 1) {
            entered();
            await gate;
          }
        },
      },
    });
    const events = crawlerEvents(9);
    for (const event of events.slice(0, 7)) await harness.trap.record(event);
    const flushing = harness.trap.record(events[7]);
    await enteredBatch;
    await harness.trap.record(events[8]);
    release();
    await flushing;
    await harness.trap.flush();
    await harness.trap.flush();

    const stored = harness.memory.snapshot().events.map((row) => row.id).sort();
    assert.deepEqual(stored, events.map((row) => row.id).sort());
    assert.equal(new Set(stored).size, events.length);
    assert.equal(pendingCount(harness.sql), 0);
    assert.deepEqual(
      comparable(await publicFromTrap(harness.trap)),
      comparable(oracleFor(events)),
    );
  });

  it("retries a failed flush without losing a concurrent record", async () => {
    let release;
    const gate = new Promise((resolve) => {
      release = resolve;
    });
    let entered;
    const enteredBatch = new Promise((resolve) => {
      entered = resolve;
    });
    let failNext = true;
    let batches = 0;
    const harness = await createTrapHarness({
      hooks: {
        async beforeBatch() {
          batches += 1;
          if (batches === 1) {
            entered();
            await gate;
          }
          if (failNext) {
            failNext = false;
            throw new Error("flush failed before commit");
          }
        },
      },
    });
    const events = crawlerEvents(9);
    for (const event of events.slice(0, 7)) await harness.trap.record(event);
    const flushing = harness.trap.record(events[7]).catch((error) => error);
    await enteredBatch;
    await harness.trap.record(events[8]).catch((error) => error);
    release();
    await flushing;
    await harness.trap.flush();
    await harness.trap.flush();

    const stored = harness.memory.snapshot().events.map((row) => row.id).sort();
    assert.deepEqual(stored, events.map((row) => row.id).sort());
    assert.equal(pendingCount(harness.sql), 0);
    assert.deepEqual(
      comparable(await publicFromTrap(harness.trap)),
      comparable(oracleFor(events)),
    );
  });

  it("does not lose events when two flushes overlap", async () => {
    let release;
    const gate = new Promise((resolve) => {
      release = resolve;
    });
    let entered;
    const enteredBatch = new Promise((resolve) => {
      entered = resolve;
    });
    let batches = 0;
    const harness = await createTrapHarness({
      hooks: {
        async beforeBatch() {
          batches += 1;
          if (batches === 1) {
            entered();
            await gate;
          }
        },
      },
    });
    const events = crawlerEvents(9);
    for (const event of events.slice(0, 7)) await harness.trap.record(event);
    const firstFlush = harness.trap.record(events[7]);
    await enteredBatch;
    const second = harness.trap.flush();
    await harness.trap.record(events[8]);
    release();
    await firstFlush;
    await second;
    await harness.trap.flush();
    await harness.trap.flush();

    const stored = harness.memory.snapshot().events.map((row) => row.id).sort();
    assert.deepEqual(stored, events.map((row) => row.id).sort());
    assert.equal(new Set(stored).size, events.length);
    assert.equal(pendingCount(harness.sql), 0);
    assert.deepEqual(
      comparable(await publicFromTrap(harness.trap)),
      comparable(oracleFor(events)),
    );
  });

  it("does not double-count after D1 commits and pending clear fails", async () => {
    let crashOnce = true;
    const harness = await createTrapHarness({
      hooks: {
        async afterBatch() {
          if (crashOnce) {
            crashOnce = false;
            throw new Error("crashed after D1 commit");
          }
        },
      },
    });
    const events = crawlerEvents(8);
    for (const event of events) {
      try {
        await harness.trap.record(event);
      } catch {
        // The crash is simulated after the D1 batch commits.
      }
    }
    await restartTrap(harness);
    await harness.trap.flush();
    await harness.trap.flush();

    const stored = harness.memory.snapshot().events.map((row) => row.id).sort();
    assert.deepEqual(stored, events.map((row) => row.id).sort());
    assert.equal(new Set(stored).size, events.length);
    assert.equal(harness.memory.snapshot().aggregates.visitor, 1);
    assert.equal(pendingCount(harness.sql), 0);
    assert.deepEqual(
      comparable(await publicFromTrap(harness.trap)),
      comparable(oracleFor(events)),
    );
  });

  it("recovers the same counts after eviction between record and flush", async () => {
    const harness = await createTrapHarness();
    const events = crawlerEvents(3);
    for (const event of events) await harness.trap.record(event);
    const before = comparable(
      publicStats(statsFromState(harness.trap.loadCounter()), "lab"),
    );
    await restartTrap(harness);
    const afterRestart = comparable(
      publicStats(statsFromState(harness.trap.loadCounter()), "lab"),
    );
    assert.deepEqual(afterRestart, before);
    await harness.trap.flush();
    assert.equal(pendingCount(harness.sql), 0);
    assert.deepEqual(
      comparable(await publicFromTrap(harness.trap)),
      comparable(oracleFor(events)),
    );
    assert.equal(harness.memory.snapshot().events.length, events.length);
  });

  it("drains the pending queue after traffic stops, including after a failed flush", async () => {
    let failNext = true;
    const harness = await createTrapHarness({
      hooks: {
        async beforeBatch() {
          if (failNext) {
            failNext = false;
            throw new Error("first flush failed");
          }
        },
      },
    });
    const events = crawlerEvents(8);
    try {
      for (const event of events) await harness.trap.record(event);
    } catch {
      // The first flush is allowed to fail.
    }
    await harness.trap.alarm();
    await harness.trap.flush();
    assert.equal(pendingCount(harness.sql), 0);
    assert.equal(harness.memory.snapshot().events.length, events.length);
    assert.deepEqual(
      comparable(await publicFromTrap(harness.trap)),
      comparable(oracleFor(events)),
    );
  });

  it("reuses the same flush id for the same snapshot range across retries", async () => {
    const seen = [];
    const harness = await createTrapHarness({
      hooks: {
        async beforeBatch(statements) {
          const flushInsert = statements.find((statement) =>
            String(statement.sql || statement._sql).includes("applied_flushes"),
          );
          seen.push(flushInsert?.binds?.[0] || flushInsert?._binds?.[0]);
        },
      },
    });
    const events = crawlerEvents(8);
    for (const event of events.slice(0, 7)) await harness.trap.record(event);
    harness.memory.setFailMode("before-commit");
    try {
      await harness.trap.record(events[7]);
    } catch {
      // Retry below.
    }
    harness.memory.setFailMode(null);
    await harness.trap.flush();
    await harness.trap.flush();
    assert.equal(seen.length >= 2, true);
    assert.equal(seen[0], seen[1]);
    assert.equal(harness.memory.snapshot().events.length, events.length);
    assert.equal(pendingCount(harness.sql), 0);
    assert.deepEqual(
      comparable(await publicFromTrap(harness.trap)),
      comparable(oracleFor(events)),
    );
  });
});
