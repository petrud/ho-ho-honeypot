import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { applyEvent, emptyCounter, statsFromState } from "../src/worker/counter.js";
import { isProbePath } from "../src/worker/probe.js";
import { probeNotFoundPage } from "../src/worker/html.js";
import { containsForbiddenBaitWords } from "../src/worker/bait.js";

describe("scanner probes", () => {
  it("matches the listed scanner paths only", () => {
    for (const path of [
      "/.env",
      "/wp-login.php",
      "/wp-admin",
      "/wp-admin/",
      "/phpmyadmin",
      "/phpmyadmin/",
      "/.git/config",
      "/admin",
      "/admin/",
    ]) {
      assert.equal(isProbePath(path), true, path);
    }
    assert.equal(isProbePath("/"), false);
    assert.equal(isProbePath("/chimney/1"), false);
    assert.equal(isProbePath("/santa-admin"), false);
  });

  it("counts probes separately from visitor, naughty and thief", () => {
    const state = emptyCounter();
    applyEvent(state, {
      id: "p1",
      timestamp: "2026-12-20T10:00:00.000Z",
      tier: "probe",
      ua_family: "unknown-bot",
      floor: null,
      visitor_hash: "hash-probe",
      user_initiated: false,
      source: "lab",
      path: "/.env",
      jumped: false,
      visitor: false,
      naughty: false,
      thief: false,
      curious: false,
      probe: true,
    });
    const stats = statsFromState(state);
    assert.equal(stats.probe, 1);
    assert.equal(stats.visitor, 0);
    assert.equal(stats.naughty, 0);
    assert.equal(stats.thief, 0);
  });

  it("answers with a plain 404 page", () => {
    const page = probeNotFoundPage();
    assert.equal(page.includes("Nothing here"), true);
    assert.equal(page.includes("That page does not exist."), true);
    assert.equal(containsForbiddenBaitWords(page), false);
  });
});
