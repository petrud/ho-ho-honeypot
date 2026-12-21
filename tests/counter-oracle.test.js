import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  applyEvent,
  emptyCounter,
  publicStats,
  statsFromState,
} from "../src/worker/counter.js";
import { flushCounter } from "../src/worker/flush.js";
import { createMemoryD1 } from "./memory-d1.js";
import { applyOracleEvent, emptyOracle, oracleStats } from "./oracle.js";

function event(overrides) {
  return {
    id: overrides.id,
    timestamp: overrides.timestamp,
    tier: overrides.tier || null,
    ua_family: overrides.ua_family || "GPTBot",
    floor: overrides.floor ?? null,
    visitor_hash: overrides.visitor_hash,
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

function mixedSequence() {
  const events = [];
  let n = 0;
  const add = (overrides) => {
    n += 1;
    events.push(event({ id: `e${n}`, ...overrides }));
  };

  // Day 1: crawler descent, jump, fetcher, human, thief, 429, closed.
  for (let floor = 1; floor <= 12; floor += 1) {
    add({
      timestamp: `2026-12-19T10:${String(floor).padStart(2, "0")}:00.000Z`,
      visitor_hash: "crawler-a",
      visitor: true,
      naughty: true,
      floor,
      path: `/chimney/${floor}`,
      tier: "naughty",
    });
  }
  add({
    timestamp: "2026-12-19T10:13:00.000Z",
    visitor_hash: "crawler-a",
    visitor: true,
    naughty: true,
    floor: 40,
    jumped: true,
    path: "/chimney/40",
    tier: "naughty",
  });
  add({
    timestamp: "2026-12-19T10:14:00.000Z",
    visitor_hash: "crawler-a",
    visitor: true,
    naughty: true,
    floor: 2,
    path: "/chimney/2",
    tier: "naughty",
  });
  add({
    timestamp: "2026-12-19T11:00:00.000Z",
    visitor_hash: "fetcher-b",
    ua_family: "ChatGPT-User",
    visitor: true,
    user_initiated: true,
    floor: 1,
    tier: "visitor",
  });
  add({
    timestamp: "2026-12-19T11:01:00.000Z",
    visitor_hash: "fetcher-b",
    ua_family: "ChatGPT-User",
    visitor: true,
    user_initiated: true,
    floor: 2,
    path: "/chimney/2",
    tier: "visitor",
  });
  add({
    timestamp: "2026-12-19T11:05:00.000Z",
    visitor_hash: "human-c",
    ua_family: "browser",
    curious: true,
    floor: 1,
    tier: "curious",
  });
  add({
    timestamp: "2026-12-19T11:06:00.000Z",
    visitor_hash: "human-c",
    ua_family: "browser",
    curious: true,
    floor: 1,
    tier: "curious",
  });
  add({
    timestamp: "2026-12-19T12:00:00.000Z",
    visitor_hash: "crawler-a",
    thief: true,
    naughty: true,
    path: "/santa-admin",
    tier: "thief",
  });
  add({
    timestamp: "2026-12-19T12:01:00.000Z",
    visitor_hash: "fetcher-b",
    ua_family: "ChatGPT-User",
    thief: true,
    visitor: true,
    user_initiated: true,
    path: "/santa-admin",
    tier: "thief",
  });
  add({
    timestamp: "2026-12-19T12:10:00.000Z",
    visitor_hash: "crawler-d",
    visitor: true,
    naughty: true,
    floor: 1,
    tier: "naughty",
  });
  add({
    timestamp: "2026-12-19T12:11:00.000Z",
    visitor_hash: "crawler-d",
    visitor: true,
    naughty: true,
    floor: 8,
    jumped: true,
    path: "/chimney/8",
    tier: "naughty",
  });
  for (let i = 0; i < 3; i += 1) {
    add({
      timestamp: `2026-12-19T12:2${i}:00.000Z`,
      visitor_hash: "crawler-d",
      naughty: true,
      rate_limited: true,
      floor: 2,
      path: "/chimney/2",
      tier: "naughty",
    });
  }
  add({
    timestamp: "2026-12-19T12:30:00.000Z",
    visitor_hash: "crawler-d",
    naughty: true,
    closed: true,
    floor: 3,
    path: "/chimney/3",
    tier: "naughty",
  });
  add({
    timestamp: "2026-12-19T12:31:00.000Z",
    visitor_hash: "crawler-d",
    naughty: true,
    closed: true,
    floor: 4,
    path: "/chimney/4",
    tier: "naughty",
  });

  // UTC day boundary: same hashes count again on the new day.
  add({
    timestamp: "2026-12-20T00:01:00.000Z",
    visitor_hash: "crawler-a",
    visitor: true,
    naughty: true,
    floor: 1,
    tier: "naughty",
  });
  add({
    timestamp: "2026-12-20T00:02:00.000Z",
    visitor_hash: "crawler-a",
    visitor: true,
    naughty: true,
    floor: 2,
    path: "/chimney/2",
    tier: "naughty",
  });
  add({
    timestamp: "2026-12-20T00:03:00.000Z",
    visitor_hash: "fetcher-b",
    ua_family: "ChatGPT-User",
    visitor: true,
    user_initiated: true,
    floor: 3,
    path: "/chimney/3",
    tier: "visitor",
  });
  add({
    timestamp: "2026-12-20T00:04:00.000Z",
    visitor_hash: "human-c",
    ua_family: "browser",
    curious: true,
    floor: 1,
    tier: "curious",
  });
  add({
    timestamp: "2026-12-20T00:05:00.000Z",
    visitor_hash: "thief-e",
    ua_family: "ClaudeBot",
    thief: true,
    naughty: true,
    path: "/santa-admin",
    tier: "thief",
  });

  return events;
}

function comparable(stats) {
  const copy = structuredClone(stats);
  delete copy.updated_at;
  return copy;
}

async function runNew(events) {
  const d1 = createMemoryD1();
  const state = emptyCounter();
  let flushN = 0;
  for (const item of events) {
    applyEvent(state, item);
    if (state.pendingEvents.length >= 8) {
      flushN += 1;
      await flushCounter(state, d1, () => `flush-${flushN}`);
    }
  }
  if (state.pendingEvents.length) {
    flushN += 1;
    await flushCounter(state, d1, () => `flush-${flushN}`);
  }
  return {
    live: publicStats(statsFromState(state), "lab"),
    stored: d1.snapshot(),
  };
}

function runOracle(events) {
  const state = emptyOracle();
  for (const item of events) applyOracleEvent(state, item);
  return publicStats(oracleStats(state), "lab");
}

describe("old and new counter logic", () => {
  it("keeps public numbers identical across a mixed two-day sequence", async () => {
    const events = mixedSequence();
    const oracle = runOracle(events);
    const next = await runNew(events);
    assert.deepEqual(comparable(next.live), comparable(oracle));
    assert.equal(next.stored.aggregates.visitor, oracle.tiers.visitor.count);
    assert.equal(next.stored.aggregates.naughty, oracle.tiers.naughty.count);
    assert.equal(next.stored.aggregates.thief, oracle.tiers.thief.count);
    assert.equal(next.stored.aggregates.curious, oracle.curious_humans);
    assert.equal(
      next.stored.aggregates.user_initiated_thief,
      oracle.user_initiated_thieves,
    );
    assert.equal(next.stored.aggregates.closed_attempts, oracle.closed_attempts);
    assert.equal(next.stored.aggregates.rate_limited, oracle.rate_limited);
    assert.equal(next.stored.uaStats.GPTBot.deepest_floor, 12);
    assert.equal(next.stored.uaStats["ChatGPT-User"].deepest_floor, 3);
    assert.equal(next.stored.events.length, events.length);
  });

  it("counts every visitor and naughty request, even from the same hash", () => {
    const state = emptyCounter();
    applyEvent(
      state,
      event({
        id: "u1",
        timestamp: "2026-12-19T10:00:00.000Z",
        visitor_hash: "same",
        visitor: true,
        naughty: true,
        floor: 1,
      }),
    );
    applyEvent(
      state,
      event({
        id: "u2",
        timestamp: "2026-12-19T10:01:00.000Z",
        visitor_hash: "same",
        ua_family: "ClaudeBot",
        visitor: true,
        naughty: true,
        floor: 1,
      }),
    );
    assert.equal(state.aggregates.visitor, 2);
    assert.equal(state.aggregates.naughty, 2);
    applyEvent(
      state,
      event({
        id: "u3",
        timestamp: "2026-12-20T00:00:01.000Z",
        visitor_hash: "same",
        visitor: true,
        naughty: true,
        floor: 1,
      }),
    );
    assert.equal(state.aggregates.visitor, 3);
    assert.equal(state.aggregates.naughty, 3);
  });

  it("still counts a thief only once per daily visitor hash", () => {
    const state = emptyCounter();
    applyEvent(
      state,
      event({
        id: "t1",
        timestamp: "2026-12-19T12:00:00.000Z",
        visitor_hash: "same",
        thief: true,
        naughty: true,
        path: "/santa-admin",
      }),
    );
    applyEvent(
      state,
      event({
        id: "t2",
        timestamp: "2026-12-19T12:01:00.000Z",
        visitor_hash: "same",
        thief: true,
        naughty: true,
        path: "/santa-admin",
      }),
    );
    assert.equal(state.aggregates.thief, 1);
    assert.equal(state.aggregates.naughty, 2);
  });

  it("raises the deepest floor with max() from sequential descents only", () => {
    const state = emptyCounter();
    applyEvent(
      state,
      event({
        id: "d1",
        timestamp: "2026-12-19T10:00:00.000Z",
        visitor_hash: "deep",
        visitor: true,
        naughty: true,
        floor: 1,
      }),
    );
    applyEvent(
      state,
      event({
        id: "d2",
        timestamp: "2026-12-19T10:01:00.000Z",
        visitor_hash: "deep",
        visitor: true,
        naughty: true,
        floor: 5,
      }),
    );
    applyEvent(
      state,
      event({
        id: "d3",
        timestamp: "2026-12-19T10:02:00.000Z",
        visitor_hash: "deep",
        visitor: true,
        naughty: true,
        floor: 40,
        jumped: true,
      }),
    );
    applyEvent(
      state,
      event({
        id: "d4",
        timestamp: "2026-12-19T10:03:00.000Z",
        visitor_hash: "deep",
        visitor: true,
        naughty: true,
        floor: 3,
      }),
    );
    assert.equal(state.uaStats.GPTBot.deepest_floor, 5);
    assert.equal(state.pendingUa.GPTBot.deepest_floor, 5);
  });
});
