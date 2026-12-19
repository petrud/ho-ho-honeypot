import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  createClosedHourTracker,
  evaluateCaps,
  hourlyCapFromDaily,
  nextUtcDayIso,
  nextUtcHourIso,
  noteClosedAttempt,
} from "../src/worker/caps.js";
import { isGlobalCapReason, shouldCountAttempt } from "../src/worker/limits.js";

function memoryTrap() {
  return {
    hourly: 0,
    daily: 0,
    campaign: 0,
    closedHours: new Map(),
    d1Writes: 0,
    doWrites: 0,
    events: 0,
  };
}

function check(trap, caps, now) {
  const decision = evaluateCaps({
    hourlyCount: trap.hourly,
    dailyCount: trap.daily,
    campaignCount: trap.campaign,
    hourlyCap: caps.hourlyCap,
    dailyCap: caps.dailyCap,
    campaignCap: caps.campaignCap,
    now,
  });
  if (!decision.ok) {
    const hour = new Date(now).toISOString().slice(0, 13);
    if (!trap.closedHours.has(hour)) {
      trap.closedHours.set(hour, 1);
      trap.doWrites += 1;
    }
  }
  return decision;
}

function admit(trap, caps, now) {
  const decision = check(trap, caps, now);
  if (!decision.ok) return decision;
  trap.hourly += 1;
  trap.daily += 1;
  trap.campaign += 1;
  trap.doWrites += 3;
  trap.events += 1;
  trap.d1Writes += 3;
  return decision;
}

const caps = { hourlyCap: 2, dailyCap: 5, campaignCap: 8 };
const t0 = Date.parse("2026-12-19T10:15:00.000Z");

describe("campaign, daily and hourly caps", () => {
  it("defaults the hourly cap to the daily cap divided by 8, rounded", () => {
    assert.equal(hourlyCapFromDaily(150000), 18750);
  });

  it("stays open under all caps", () => {
    const trap = memoryTrap();
    const decision = admit(trap, caps, t0);
    assert.equal(decision.ok, true);
    assert.equal(decision.status, "open");
    assert.equal(trap.campaign, 1);
    assert.equal(trap.d1Writes, 3);
  });

  it("closes on the hourly cap and reopens next UTC hour", () => {
    const trap = memoryTrap();
    admit(trap, caps, t0);
    admit(trap, caps, t0);
    const decision = admit(trap, caps, t0);
    assert.equal(decision.ok, false);
    assert.equal(decision.status, "hourly_cap");
    assert.equal(decision.reopens_at, nextUtcHourIso(t0));
    assert.equal(trap.events, 2);
    assert.equal(trap.d1Writes, 6);
  });

  it("closes on the daily cap and reopens next UTC day", () => {
    const trap = memoryTrap();
    const wideHour = { hourlyCap: 100, dailyCap: 2, campaignCap: 100 };
    admit(trap, wideHour, t0);
    admit(trap, wideHour, t0);
    const decision = admit(trap, wideHour, t0);
    assert.equal(decision.status, "daily_cap");
    assert.equal(decision.reopens_at, nextUtcDayIso(t0));
  });

  it("closes on the campaign cap while the day is still under its cap", () => {
    const trap = memoryTrap();
    const campaignFirst = { hourlyCap: 100, dailyCap: 100, campaignCap: 2 };
    admit(trap, campaignFirst, t0);
    admit(trap, campaignFirst, t0);
    const decision = admit(trap, campaignFirst, t0);
    assert.equal(decision.status, "campaign_cap");
    assert.equal(decision.reopens_at, null);
    assert.equal(trap.daily < campaignFirst.dailyCap, true);
  });

  it("writes nothing to D1 after a cap, and writes the closed counter once per hour", () => {
    const trap = memoryTrap();
    admit(trap, caps, t0);
    admit(trap, caps, t0);
    const d1Before = trap.d1Writes;
    const eventsBefore = trap.events;
    admit(trap, caps, t0);
    admit(trap, caps, t0);
    admit(trap, caps, t0);
    assert.equal(trap.d1Writes, d1Before);
    assert.equal(trap.events, eventsBefore);
    assert.equal(trap.closedHours.size, 1);
    const writesAfterFirstClose = trap.doWrites;
    admit(trap, caps, t0);
    assert.equal(trap.doWrites, writesAfterFirstClose);
  });

  it("does not count a global cap hit as a stored event", () => {
    assert.equal(shouldCountAttempt("hourly_cap"), false);
    assert.equal(shouldCountAttempt("daily_cap"), false);
    assert.equal(shouldCountAttempt("campaign_cap"), false);
    assert.equal(isGlobalCapReason("hourly_cap"), true);
  });

  it("persists one closed-attempt counter per hour in the tracker", () => {
    const tracker = createClosedHourTracker();
    const first = noteClosedAttempt(tracker, "2026-12-19T10");
    const second = noteClosedAttempt(tracker, "2026-12-19T10");
    const nextHour = noteClosedAttempt(tracker, "2026-12-19T11");
    assert.equal(first.persist, true);
    assert.equal(second.persist, false);
    assert.equal(nextHour.persist, true);
    assert.equal(tracker.writes, 2);
  });
});
