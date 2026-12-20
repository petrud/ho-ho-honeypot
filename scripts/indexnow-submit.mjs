#!/usr/bin/env node
/**
 * Submit the public pages to IndexNow.
 *
 * Run this yourself after the production host is live:
 *   BASE_URL=https://hohohoneypot.site node scripts/indexnow-submit.mjs
 *
 * The script posts only / and /about. It does not submit trap paths.
 * Staging, localhost, and other non-production hosts are refused.
 */

import { readFileSync } from "node:fs";

const key = JSON.parse(
  readFileSync(new URL("../src/worker/config/indexnow.json", import.meta.url), "utf8"),
).key;

const base = process.env.BASE_URL;
if (!base) {
  console.error("Set BASE_URL to the live production origin, for example https://hohohoneypot.site");
  process.exit(1);
}

let origin;
try {
  origin = new URL(base).origin;
} catch {
  console.error("BASE_URL must be an absolute URL.");
  process.exit(1);
}

const host = new URL(origin).hostname;
if (
  origin.startsWith("http://") ||
  host === "localhost" ||
  host === "127.0.0.1" ||
  host.includes("staging") ||
  host.endsWith(".workers.dev")
) {
  console.error("Refusing to submit IndexNow URLs for a non-production host.");
  process.exit(1);
}

const keyLocation = `${origin}/${key}.txt`;
const urlList = [`${origin}/`, `${origin}/about`];

const keyResponse = await fetch(keyLocation);
const keyBody = (await keyResponse.text()).trim();
if (!keyResponse.ok || keyBody !== key) {
  console.error(`Key file is not ready at ${keyLocation}`);
  process.exit(1);
}

const response = await fetch("https://api.indexnow.org/indexnow", {
  method: "POST",
  headers: { "content-type": "application/json; charset=utf-8" },
  body: JSON.stringify({
    host,
    key,
    keyLocation,
    urlList,
  }),
});

const body = await response.text();
console.log(`IndexNow ${response.status} ${response.statusText}`.trim());
if (body) console.log(body);
if (response.status !== 200 && response.status !== 202) process.exit(1);
