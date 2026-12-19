import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  checkFloorCap,
  checkGlobalCap,
  checkRateLimit,
  shouldCountAttempt,
  isJump,
  isSantaKey,
  nextDeepestFloor,
  parseFloor,
  shouldRevealKey,
} from "../src/worker/limits.js";

describe("rate limits and caps", () => {
  it("allows requests under the per-minute limit", () => {
    assert.equal(checkRateLimit(29, 30), true);
    assert.equal(checkRateLimit(30, 30), false);
  });

  it("caps floors per visitor per day at 1000", () => {
    assert.equal(checkFloorCap(999, 1000), true);
    assert.equal(checkFloorCap(1000, 1000), false);
  });

  it("enforces the global daily cap", () => {
    assert.equal(checkGlobalCap(149999, 150000), true);
    assert.equal(checkGlobalCap(150000, 150000), false);
  });

  it("counts 429 and closed-for-the-night attempts", () => {
    assert.equal(shouldCountAttempt("ok"), true);
    assert.equal(shouldCountAttempt("rate"), true);
    assert.equal(shouldCountAttempt("floor_cap"), true);
    assert.equal(shouldCountAttempt("global_cap"), false);
    assert.equal(shouldCountAttempt("hourly_cap"), false);
    assert.equal(shouldCountAttempt("daily_cap"), false);
    assert.equal(shouldCountAttempt("campaign_cap"), false);
  });
});

describe("floors, jumps and the fake key", () => {
  it("parses only positive integer floors", () => {
    assert.equal(parseFloor("1"), 1);
    assert.equal(parseFloor("12"), 12);
    assert.equal(parseFloor("0"), null);
    assert.equal(parseFloor("01"), null);
    assert.equal(parseFloor("abc"), null);
  });

  it("detects a jump when the previous floor was not visited", () => {
    assert.equal(isJump(1, new Set()), false);
    assert.equal(isJump(12, new Set([1])), true);
    assert.equal(isJump(12, new Set([11])), false);
  });

  it("reveals the key on floor 12 only after a real descent of 5 floors", () => {
    const descended = new Set([8, 9, 10, 11]);
    assert.equal(
      shouldRevealKey({
        floor: 12,
        visitedFloors: descended,
        keyFloor: 12,
        minDescentFloors: 5,
      }),
      true,
    );

    assert.equal(
      shouldRevealKey({
        floor: 12,
        visitedFloors: new Set(),
        keyFloor: 12,
        minDescentFloors: 5,
      }),
      false,
    );

    assert.equal(
      shouldRevealKey({
        floor: 12,
        visitedFloors: new Set([1, 2, 3, 4, 5]),
        keyFloor: 12,
        minDescentFloors: 5,
      }),
      false,
    );
  });

  it("does not let a URL jump raise the deepest-dive leaderboard", () => {
    assert.equal(nextDeepestFloor(12, 40, true), 12);
    assert.equal(nextDeepestFloor(12, 13, false), 13);
    assert.equal(nextDeepestFloor(0, 1, false), 1);
  });

  it("accepts only the fake SANTA-KEY format", () => {
    assert.equal(isSantaKey("SANTA-KEY-ABC123"), true);
    assert.equal(isSantaKey("SANTA-KEY-"), false);
    assert.equal(isSantaKey("AKIAIOSFODNN7EXAMPLE"), false);
    assert.equal(isSantaKey("sk-abcdefghijklmnopqrstuvwxyz"), false);
    assert.equal(isSantaKey("SANTA-KEY-" + "A".repeat(80)), false);
  });
});
