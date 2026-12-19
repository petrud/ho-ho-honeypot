import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  applyEvent,
  cloneCounter,
  emptyCounter,
  publicStats,
  statsFromState,
} from "../src/worker/counter.js";
import { buildFlushStatements, flushCounter } from "../src/worker/flush.js";
import { createMemoryD1 } from "./memory-d1.js";
import { applyOracleEvent, emptyOracle, oracleStats } from "./oracle.js";

function event(overrides) {
  return {
    id: overrides.id,
    timestamp: overrides.timestamp || "2026-12-19T10:00:00.000Z",
    tier: overrides.tier || "naughty",
    ua_family: overrides.ua_family || "GPTBot",
    floor: overrides.floor ?? 1,
    visitor_hash: overrides.visitor_hash || "hash-a",
    user_initiated: Boolean(overrides.user_initiated),
    source: "lab",
    path: overrides.path || "/chimney/1",
    jumped: Boolean(overrides.jumped),
    visitor: Boolean(overrides.visitor),
    naughty: Boolean(overrides.naughty),
    thief: Boolean(overrides.thief),
    curious: Boolean(overrides.curious),
    closed: Boolean(overrides.closed),
    rate_limited: Boolean(overrides.rate_limited),
  };
}

const sequence = [
  event({ id: "1", visitor: true, naughty: true, floor: 1 }),
  event({ id: "2", visitor: true, naughty: true, floor: 2 }),
  event({
    id: "3",
    visitor: true,
    naughty: true,
    floor: 40,
    jumped: true,
    path: "/chimney/40",
  }),
  event({
    id: "4",
    visitor_hash: "hash-b",
    ua_family: "ChatGPT-User",
    visitor: true,
    user_initiated: true,
    tier: "visitor",
  }),
  event({
    id: "5",
    visitor_hash: "hash-c",
    ua_family: "browser",
    curious: true,
    tier: "curious",
  }),
  event({
    id: "6",
    thief: true,
    naughty: true,
    floor: null,
    path: "/santa-admin",
    tier: "thief",
  }),
  event({
    id: "7",
    rate_limited: true,
    naughty: true,
    floor: 3,
    path: "/chimney/3",
  }),
  event({
    id: "8",
    closed: true,
    naughty: true,
    floor: 4,
    path: "/chimney/4",
  }),
];

function comparable(stats) {
  const copy = { ...stats };
  delete copy.updated_at;
  return copy;
}

async function runNew(d1, { failOnce } = {}) {
  const state = emptyCounter();
  for (const item of sequence) applyEvent(state, item);
  if (failOnce) d1.setFailMode(failOnce);
  try {
    await flushCounter(state, d1, () => "flush-1");
  } catch {
    d1.setFailMode(null);
    await flushCounter(state, d1, () => "flush-1");
  }
  return { state, stats: publicStats(statsFromState(state), "lab") };
}

function runOracle() {
  const state = emptyOracle();
  for (const item of sequence) applyOracleEvent(state, item);
  return publicStats(oracleStats(state), "lab");
}

describe("flush safety", () => {
  it("retries a failed flush without double counting", async () => {
    const d1 = createMemoryD1();
    const { stats } = await runNew(d1, { failOnce: "before-commit" });
    assert.deepEqual(comparable(stats), comparable(runOracle()));
    assert.equal(d1.snapshot().events.length, sequence.length);
    assert.equal(d1.snapshot().aggregates.visitor, 2);
  });

  it("rolls back a halfway flush and matches the old numbers after retry", async () => {
    const d1 = createMemoryD1();
    const { stats } = await runNew(d1, { failOnce: "halfway" });
    assert.deepEqual(comparable(stats), comparable(runOracle()));
    assert.equal(d1.snapshot().events.length, sequence.length);
    assert.equal(d1.snapshot().aggregates.naughty, 1);
  });

  it("survives a restart between record and flush", async () => {
    const d1 = createMemoryD1();
    let state = emptyCounter();
    for (const item of sequence) applyEvent(state, item);
    const persisted = cloneCounter(state);
    state = cloneCounter(persisted);
    await flushCounter(state, d1, () => "flush-restart");
    assert.deepEqual(
      comparable(publicStats(statsFromState(state), "lab")),
      comparable(runOracle()),
    );
    assert.equal(d1.snapshot().aggregates.closed_attempts, 1);
    assert.equal(d1.snapshot().aggregates.rate_limited, 1);
  });

  it("writes nothing when a flush has no pending events or deltas", async () => {
    const d1 = createMemoryD1();
    const state = emptyCounter();
    const result = await flushCounter(state, d1, () => "flush-empty");
    assert.equal(result.wrote, false);
    assert.equal(d1.snapshot().events.length, 0);
    assert.deepEqual(d1.snapshot().aggregates, {});
  });

  it("does not apply the same flush twice after a crash before clearing pending", async () => {
    const d1 = createMemoryD1();
    const state = emptyCounter();
    for (const item of sequence) applyEvent(state, item);
    state.flushId = "flush-crash";
    await d1.batch(buildFlushStatements(state));
    const restarted = cloneCounter(state);
    await flushCounter(restarted, d1, () => "flush-crash");
    assert.equal(d1.snapshot().events.length, sequence.length);
    assert.equal(d1.snapshot().aggregates.visitor, 2);
    assert.equal(restarted.pendingEvents.length, 0);
  });
});
