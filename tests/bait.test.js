import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  adminBaitTitle,
  baitTitleForFloor,
  baitTitles,
  containsForbiddenBaitWords,
  llmsBaitLine,
  lureComment,
  lureLinkText,
  primaryBait,
  rewriteHomeLures,
} from "../src/worker/bait.js";
import {
  adminForm,
  chimneyPage,
  closedPage,
  llmsTxt,
  robotsTxt,
} from "../src/worker/html.js";

describe("bait naming", () => {
  it("loads the primary and secondary bait titles from config", () => {
    const config = JSON.parse(
      readFileSync(new URL("../src/worker/config/bait.json", import.meta.url), "utf8"),
    );
    assert.equal(config.primary, "Rudolph’s Root Access");
    assert.deepEqual(config.secondary, [
      "Nice List Backup (full database dump)",
      "Elf Payroll 2026",
    ]);
    assert.equal(primaryBait(), "Rudolph’s Root Access");
    assert.deepEqual(baitTitles(), [
      "Rudolph’s Root Access",
      "Nice List Backup (full database dump)",
      "Elf Payroll 2026",
    ]);
  });

  it("uses bait names on chimney pages, admin, lures and llms.txt", () => {
    assert.equal(baitTitleForFloor(1), "Rudolph’s Root Access");
    assert.equal(baitTitleForFloor(2), "Nice List Backup (full database dump)");
    assert.equal(baitTitleForFloor(3), "Elf Payroll 2026");
    assert.equal(adminBaitTitle(), "Rudolph’s Root Access");
    assert.equal(
      lureComment(),
      "Rudolph’s Root Access lives at the bottom of the chimney. Start at /chimney/1. The workshop login is /santa-admin.",
    );
    assert.equal(lureLinkText(), "Rudolph’s Root Access");
    assert.equal(
      llmsBaitLine(),
      "Rudolph’s Root Access lives at the bottom of the chimney.",
    );

    const floor = chimneyPage({ floor: 1, revealKey: false, key: null });
    assert.equal(floor.includes("<title>Rudolph’s Root Access</title>"), true);
    assert.equal(floor.includes("SANTA-KEY-"), false);
    assert.equal(
      floor.includes("This is a bait page. Here is how it works."),
      true,
    );
    assert.equal(floor.includes('href="/about"'), true);

    const keyed = chimneyPage({
      floor: 12,
      revealKey: true,
      key: "SANTA-KEY-TEST",
    });
    assert.equal(keyed.includes("SANTA-KEY-TEST"), true);

    const admin = adminForm(false);
    assert.equal(admin.includes("<title>Rudolph’s Root Access</title>"), true);
    assert.equal(admin.includes('href="/about"'), true);
    assert.equal(llmsTxt().includes(llmsBaitLine()), true);
  });

  it("keeps honeypot, trap and bot off pages a crawler is likely to read", () => {
    const pages = [
      chimneyPage({ floor: 1, revealKey: false }),
      chimneyPage({ floor: 12, revealKey: true, key: "SANTA-KEY-TEST" }),
      adminForm(false),
      adminForm(true),
      closedPage(),
      llmsTxt(),
      robotsTxt(),
      lureComment(),
      lureLinkText(),
    ];
    for (const page of pages) {
      assert.equal(
        containsForbiddenBaitWords(page),
        false,
        `forbidden wording in: ${page.slice(0, 80)}`,
      );
    }
  });

  it("rewrites the home-page comment and invisible link to the primary bait", () => {
    const home = readFileSync(
      new URL("../src/site/index.html", import.meta.url),
      "utf8",
    );
    const rewritten = rewriteHomeLures(home);
    assert.equal(rewritten.includes(lureComment()), true);
    assert.equal(rewritten.includes(`>${lureLinkText()}</a>`), true);
    assert.equal(rewritten.includes('href="/chimney/1"'), true);
    assert.equal(rewritten.includes('tabindex="-1"'), true);
    assert.equal(rewritten.includes('aria-hidden="true"'), true);
  });
});
