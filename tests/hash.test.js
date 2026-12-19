import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { dailySalt, visitorHash } from "../src/worker/hash.js";
import { utcDay } from "../src/worker/limits.js";

describe("visitor hash", () => {
  it("uses the secret and the current UTC date", async () => {
    const secret = "test-secret";
    const ip = "203.0.113.10";
    const dayA = "2026-12-19";
    const dayB = "2026-12-20";

    const hashA = await visitorHash(ip, secret, dayA);
    const hashAagain = await visitorHash(ip, secret, dayA);
    const hashB = await visitorHash(ip, secret, dayB);
    const hashOtherSecret = await visitorHash(ip, "other-secret", dayA);
    const saltOnlySecret = await visitorHash(ip, secret, "");

    assert.equal(hashA, hashAagain);
    assert.notEqual(hashA, hashB);
    assert.notEqual(hashA, hashOtherSecret);
    assert.notEqual(hashA, saltOnlySecret);
    assert.equal(hashA.includes(ip), false);
  });

  it("derives a different daily salt when the UTC date changes", async () => {
    const secret = "test-secret";
    const saltToday = await dailySalt(secret, "2026-12-19");
    const saltTomorrow = await dailySalt(secret, "2026-12-20");
    assert.notEqual(saltToday, saltTomorrow);
  });

  it("formats the UTC day as YYYY-MM-DD", () => {
    assert.equal(utcDay(Date.UTC(2026, 11, 19, 23, 30)), "2026-12-19");
    assert.equal(utcDay(Date.UTC(2026, 11, 20, 0, 0)), "2026-12-20");
  });
});
