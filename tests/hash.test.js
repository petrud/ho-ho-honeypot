import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { dailySalt, visitorHash, visitorIdentity } from "../src/worker/hash.js";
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

  it("uses X-Test-Visitor only on staging lab requests", () => {
    const staging = new Request(
      "https://down-the-chimney-staging.petter-rudwall.workers.dev/chimney/1",
      {
        headers: {
          "CF-Connecting-IP": "203.0.113.10",
          "X-Test-Visitor": "w1-02-descend-GPTBot",
        },
      },
    );
    assert.equal(
      visitorIdentity(staging, { SOURCE: "lab" }),
      "test:w1-02-descend-GPTBot",
    );
  });

  it("hashes a production request by IP even when X-Test-Visitor is set", async () => {
    const request = new Request("https://hohohoneypot.site/chimney/1", {
      headers: {
        "CF-Connecting-IP": "203.0.113.10",
        "X-Test-Visitor": "w1-02-descend-GPTBot",
      },
    });
    const identity = visitorIdentity(request, { SOURCE: "wild" });
    assert.equal(identity, "203.0.113.10");
    const hashed = await visitorHash(identity, "test-secret", "2026-12-20");
    const byIp = await visitorHash("203.0.113.10", "test-secret", "2026-12-20");
    const byHeader = await visitorHash(
      "test:w1-02-descend-GPTBot",
      "test-secret",
      "2026-12-20",
    );
    assert.equal(hashed, byIp);
    assert.notEqual(hashed, byHeader);
  });

  it("ignores X-Test-Visitor when SOURCE is lab but the hostname is not staging", () => {
    const request = new Request("https://example.test/chimney/1", {
      headers: {
        "CF-Connecting-IP": "203.0.113.10",
        "X-Test-Visitor": "lab-1",
      },
    });
    assert.equal(visitorIdentity(request, { SOURCE: "lab" }), "203.0.113.10");
  });
});
