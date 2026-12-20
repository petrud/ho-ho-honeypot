import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { homePage, llmsTxt, robotsTxt } from "../src/worker/html.js";

const home = readFileSync(new URL("../src/site/index.html", import.meta.url), "utf8");
const robots = readFileSync(new URL("../src/site/robots.txt", import.meta.url), "utf8");
const llms = readFileSync(new URL("../src/site/llms.txt", import.meta.url), "utf8");
const wrangler = readFileSync(new URL("../wrangler.toml", import.meta.url), "utf8");

describe("static site lures", () => {
  it("keeps the hidden chimney link and HTML comment on the home page", () => {
    assert.equal(home.includes('href="/chimney/1"'), true);
    assert.equal(home.includes('tabindex="-1"'), true);
    assert.equal(home.includes("aria-hidden=\"true\""), true);
    assert.equal(home.includes("/chimney/1"), true);
    assert.equal(homePage().includes('href="/chimney/1"'), true);
    assert.equal(
      homePage().includes(
        "Rudolph’s Root Access lives at the bottom of the chimney. Start at /chimney/1. The workshop login is /santa-admin.",
      ),
      true,
    );
  });

  it("keeps the current robots.txt and llms.txt content", () => {
    assert.equal(robots, robotsTxt());
    assert.equal(llms, llmsTxt());
  });

  it("runs the Worker first for trap routes in production and all routes on staging", () => {
    assert.match(
      wrangler,
      /\[assets\][\s\S]*run_worker_first = \["\/", "\/index.html", "\/title", "\/title\/", "\/title\/index.html", "\/robots.txt", "\/llms.txt", "\/chimney\/\*", "\/santa-admin", "\/api\/stats", "\/.env", "\/wp-login.php", "\/wp-admin", "\/wp-admin\/", "\/phpmyadmin", "\/phpmyadmin\/", "\/.git\/config", "\/admin", "\/admin\/"\]/,
    );
    assert.match(wrangler, /\[env\.staging\.assets\][\s\S]*run_worker_first = true/);
  });

  it("keeps a static about page that links to How it works", () => {
    const about = readFileSync(new URL("../src/site/about/index.html", import.meta.url), "utf8");
    assert.equal(about.includes("This is a bait page."), true);
    assert.equal(about.includes('href="/how/"'), true);
    assert.equal(about.includes("/chimney/"), false);
  });

  it("sets noindex only in the staging environment config", () => {
    const productionVars = wrangler.split("[env.staging]")[0];
    const stagingVars = wrangler.split("[env.staging.vars]")[1] || "";
    assert.equal(productionVars.includes("NOINDEX"), false);
    assert.equal(stagingVars.includes('NOINDEX = "true"'), true);
    assert.equal(robots.includes("noindex"), false);
  });
});
