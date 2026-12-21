import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { homePage, llmsTxt, robotsTxt, sitemapXml } from "../src/worker/html.js";
import worker from "../src/worker/index.js";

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
    assert.equal(robots.includes("Disallow: /chimney/"), true);
    assert.equal(robots.includes("Disallow: /santa-admin"), true);
    assert.equal(robots.includes("Sitemap:"), true);
  });

  it("lists only / and /about in the sitemap, using the request host", async () => {
    const origin = "https://preview.example";
    const xml = sitemapXml(origin);
    assert.equal(xml.includes(`<loc>${origin}/</loc>`), true);
    assert.equal(xml.includes(`<loc>${origin}/about</loc>`), true);
    assert.equal(xml.includes("/chimney"), false);
    assert.equal(xml.includes("/santa-admin"), false);
    assert.equal((xml.match(/<loc>/g) || []).length, 2);

    const sitemap = await worker.fetch(new Request(`${origin}/sitemap.xml`), {});
    const robotsResponse = await worker.fetch(new Request(`${origin}/robots.txt`), {});
    const sitemapBody = await sitemap.text();
    const robotsBody = await robotsResponse.text();
    assert.equal(sitemap.status, 200);
    assert.equal(sitemap.headers.get("content-type").includes("xml"), true);
    assert.equal(sitemapBody, xml);
    assert.equal(robotsBody, robotsTxt(origin));
    assert.equal(robotsBody.includes(`Sitemap: ${origin}/sitemap.xml`), true);
    assert.equal(robotsBody.includes("/chimney/"), true);
    assert.equal(robotsBody.includes("/santa-admin"), true);
  });

  it("runs the Worker first for trap routes in production and all routes on staging", () => {
    assert.match(
      wrangler,
      /\[assets\][\s\S]*run_worker_first = \["\/", "\/index.html", "\/about", "\/about\/", "\/about\/index.html", "\/title", "\/title\/", "\/title\/index.html", "\/robots.txt", "\/sitemap.xml", "\/557b341a-e23a-42aa-9c2c-c33897594123.txt", "\/llms.txt", "\/chimney\/\*", "\/santa-admin", "\/api\/stats", "\/.env", "\/wp-login.php", "\/wp-admin", "\/wp-admin\/", "\/phpmyadmin", "\/phpmyadmin\/", "\/.git\/config", "\/admin", "\/admin\/"\]/,
    );
    assert.match(wrangler, /\[env\.staging\.assets\][\s\S]*run_worker_first = true/);
  });

  it("keeps a static about page without a How it works link", () => {
    const about = readFileSync(new URL("../src/site/about/index.html", import.meta.url), "utf8");
    const backend = readFileSync(new URL("../src/site/backend/index.html", import.meta.url), "utf8");
    assert.equal(about.includes("This is a bait page."), true);
    assert.equal(about.includes('href="/how/"'), false);
    assert.equal(about.includes("/chimney/"), false);
    assert.equal(backend.includes("How to read this page"), false);
    assert.equal(backend.includes('href="/how/"'), false);
  });

  it("serves the IndexNow key file and keeps trap paths out of discovery", async () => {
    const { INDEXNOW_KEY, INDEXNOW_KEY_PATH } = await import("../src/worker/indexnow.js");
    const keyFile = readFileSync(
      new URL(`../src/site/${INDEXNOW_KEY}.txt`, import.meta.url),
      "utf8",
    );
    assert.equal(INDEXNOW_KEY.length >= 8 && INDEXNOW_KEY.length <= 128, true);
    assert.match(INDEXNOW_KEY, /^[A-Za-z0-9-]+$/);
    assert.equal(keyFile.trim(), INDEXNOW_KEY);

    const origin = "https://preview.example";
    const response = await worker.fetch(new Request(`${origin}${INDEXNOW_KEY_PATH}`), {});
    assert.equal(response.status, 200);
    assert.equal((await response.text()).trim(), INDEXNOW_KEY);

    const sitemap = await (await worker.fetch(new Request(`${origin}/sitemap.xml`), {})).text();
    assert.equal(sitemap.includes("/chimney"), false);
    assert.equal(sitemap.includes("/santa-admin"), false);
    assert.equal(sitemap.includes(INDEXNOW_KEY), false);

    const refused = spawnSync(process.execPath, ["scripts/indexnow-submit.mjs"], {
      cwd: fileURLToPath(new URL("..", import.meta.url)),
      env: { ...process.env, BASE_URL: "https://down-the-chimney-staging.example" },
      encoding: "utf8",
    });
    assert.equal(refused.status, 1);
    assert.equal(refused.stderr.includes("non-production"), true);
  });

  it("adds bait-neutral Open Graph tags on / and /about using the request host", async () => {
    const about = readFileSync(new URL("../src/site/about/index.html", import.meta.url), "utf8");
    const homeDescription =
      "A Christmas game where you steer Santa down a chimney, with a live counter on the start screen.";
    const aboutDescription =
      "A short note about this page. The names, files and keys mentioned here are made up.";
    for (const text of [homeDescription, aboutDescription]) {
      assert.equal(/\b(honeypot|trap|bot)s?\b/i.test(text), false);
    }
    assert.equal(home.includes(homeDescription), true);
    assert.equal(about.includes(aboutDescription), true);
    assert.equal(home.includes('content="/og.png"'), true);
    assert.equal(about.includes('content="/og.png"'), true);
    const og = readFileSync(new URL("../src/site/og.png", import.meta.url));
    assert.equal(og.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])), true);
    assert.equal(og.length > 0, true);

    const origin = "https://preview.example";
    const env = {
      ASSETS: {
        async fetch(request) {
          const path = new URL(request.url).pathname;
          const body = path.startsWith("/about") ? about : home;
          return new Response(body, {
            headers: { "content-type": "text/html; charset=utf-8" },
          });
        },
      },
    };

    const homeResponse = await worker.fetch(new Request(`${origin}/`), env);
    const aboutResponse = await worker.fetch(new Request(`${origin}/about`), env);
    const homeBody = await homeResponse.text();
    const aboutBody = await aboutResponse.text();

    assert.equal(homeBody.includes(`content="${homeDescription}"`), true);
    assert.equal(homeBody.includes('property="og:title" content="Ho Ho Honeypot"'), true);
    assert.equal(homeBody.includes(`property="og:url" content="${origin}/"`), true);
    assert.equal(homeBody.includes(`property="og:image" content="${origin}/og.png"`), true);
    assert.equal(homeBody.includes('property="og:image:width" content="1024"'), true);
    assert.equal(homeBody.includes('property="og:image:height" content="528"'), true);
    assert.equal(homeBody.includes('name="twitter:card" content="summary_large_image"'), true);
    assert.equal(homeBody.includes('href="/chimney/1"'), true);

    assert.equal(aboutBody.includes(`content="${aboutDescription}"`), true);
    assert.equal(aboutBody.includes('property="og:title" content="About this page"'), true);
    assert.equal(aboutBody.includes(`property="og:url" content="${origin}/about"`), true);
    assert.equal(aboutBody.includes(`property="og:image" content="${origin}/og.png"`), true);
    assert.equal(aboutBody.includes("/chimney/"), false);
  });

  it("ships a Santa-face favicon and links it from the home page", () => {
    const ico = readFileSync(new URL("../src/site/favicon.ico", import.meta.url));
    const png = readFileSync(new URL("../src/site/favicon.png", import.meta.url));
    const apple = readFileSync(new URL("../src/site/apple-touch-icon.png", import.meta.url));
    assert.equal(ico.length > 0, true);
    assert.equal(png.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])), true);
    assert.equal(apple.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])), true);
    assert.equal(home.includes('href="/favicon.ico"'), true);
    assert.equal(home.includes('href="/favicon.png"'), true);
    assert.equal(home.includes('href="/apple-touch-icon.png"'), true);
  });

  it("sets noindex only in the staging environment config", () => {
    const productionVars = wrangler.split("[env.staging]")[0];
    const stagingVars = wrangler.split("[env.staging.vars]")[1] || "";
    assert.equal(productionVars.includes("NOINDEX"), false);
    assert.equal(stagingVars.includes('NOINDEX = "true"'), true);
    assert.equal(robots.includes("noindex"), false);
  });
});
