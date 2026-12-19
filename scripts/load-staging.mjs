#!/usr/bin/env node
/**
 * Staging load test for the trap counter.
 *
 * Staging keys visitors on CF-Connecting-IP. Cloudflare sets that header, so
 * X-Forwarded-For is ignored and every request from one machine is one daily
 * visitor. This script does not add a visitor bypass.
 *
 * Usage:
 *   BASE_URL=https://down-the-chimney-staging.petter-rudwall.workers.dev \
 *     node scripts/load-staging.mjs
 *
 * Optional:
 *   REQUESTS=2000 CONCURRENCY=10 PATH=/santa-admin
 *
 * For a comparable write measurement, staging delays and the per-minute rate
 * limit must be raised for that lab run only, then restored. This script does
 * not change Worker vars.
 */

const base = process.env.BASE_URL || "https://down-the-chimney-staging.petter-rudwall.workers.dev";
const requests = Number(process.env.REQUESTS || 2000);
const concurrency = Number(process.env.CONCURRENCY || 10);
const path = process.env.PATH_NAME || "/santa-admin";
const ua =
  process.env.USER_AGENT ||
  "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; GPTBot/1.4; +https://openai.com/gptbot";

if (!Number.isFinite(requests) || requests < 1) {
  console.error("REQUESTS must be a positive number");
  process.exit(1);
}
if (base.includes("down-the-chimney.") && !base.includes("staging")) {
  console.error("Refusing to load-test a non-staging host.");
  process.exit(1);
}

async function hit(urlPath) {
  const response = await fetch(base + urlPath, {
    headers: { "user-agent": ua },
    redirect: "manual",
  });
  await response.arrayBuffer();
  return response.status;
}

async function readStats() {
  const response = await fetch(base + "/api/stats", {
    headers: {
      "user-agent":
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
    },
  });
  return response.json();
}

async function main() {
  console.log(`Load test against ${base}`);
  console.log(
    "Staging visitor hashes use CF-Connecting-IP. Many simulated visitors from one machine are not possible without a production-reachable bypass, so this run measures one visitor.",
  );

  const before = await readStats();
  const writesBefore = before.lab_writes || {};
  console.log("lab_writes before", writesBefore);

  const statuses = new Map();
  let next = 0;
  async function worker() {
    while (next < requests) {
      next += 1;
      const status = await hit(path);
      statuses.set(status, (statuses.get(status) || 0) + 1);
    }
  }
  const started = Date.now();
  await Promise.all(Array.from({ length: concurrency }, () => worker()));
  const elapsedMs = Date.now() - started;

  console.log("HTTP statuses", Object.fromEntries(statuses));
  console.log(`elapsed_ms ${elapsedMs}`);

  await new Promise((resolve) => setTimeout(resolve, 21000));
  const after = await readStats();
  const writesAfter = after.lab_writes || {};
  const ok = statuses.get(200) || 0;
  const doWrites =
    (writesAfter.do_sql_rows_written || 0) - (writesBefore.do_sql_rows_written || 0);
  const d1Writes =
    (writesAfter.d1_rows_written || 0) - (writesBefore.d1_rows_written || 0);
  const alarms =
    (writesAfter.set_alarm_calls || 0) - (writesBefore.set_alarm_calls || 0);

  console.log("lab_writes after", writesAfter);
  console.log(
    JSON.stringify(
      {
        measured_on: "staging",
        http_200: ok,
        requests,
        unique_visitors_expected: 1,
        do_sql_rows_written: doWrites,
        do_sql_rows_written_per_request: requests ? doWrites / requests : 0,
        set_alarm_calls: alarms,
        d1_rows_written: d1Writes,
        d1_rows_written_per_request: requests ? d1Writes / requests : 0,
        stats: {
          source: after.source,
          visitor: after.tiers?.visitor?.count,
          naughty: after.tiers?.naughty?.count,
          trap_status: after.trap_status,
        },
        note: "Compare HTTP 200s with D1 events stored for requests that should store an event. Unique counts stay at 1 on a single-IP staging run.",
      },
      null,
      2,
    ),
  );
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
