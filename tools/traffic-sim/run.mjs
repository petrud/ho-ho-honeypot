#!/usr/bin/env node
import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  browserProfile,
  loadBotList,
  visitorBehaviour,
  visitorLabel,
  visitorProfile,
} from "./agents.mjs";
import { assertAllowedBaseUrl, isLocalHostname } from "./guard.mjs";
import { formatStats, formatWaveTable } from "./report.mjs";
import { runVisitor, sleep } from "./visitor.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));

function parseArgs(argv) {
  const out = { config: join(HERE, "config.json"), local: false };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    const next = argv[i + 1];
    if (arg === "--config" && next) {
      out.config = next;
      i += 1;
    } else if (arg === "--base-url" && next) {
      out.baseUrl = next;
      i += 1;
    } else if (arg === "--waves" && next) {
      out.waves = Number(next);
      i += 1;
    } else if (arg === "--visitors" && next) {
      out.visitorsPerWave = Number(next);
      i += 1;
    } else if (arg === "--concurrency" && next) {
      out.concurrency = Number(next);
      i += 1;
    } else if (arg === "--local") {
      out.local = true;
    }
  }
  return out;
}

function requirePositive(name, value) {
  if (!Number.isFinite(value) || value < 1) {
    throw new Error(`${name} must be a positive number`);
  }
}

async function loadConfig(path) {
  return JSON.parse(await readFile(path, "utf8"));
}

async function fetchStats(origin) {
  const response = await fetch(new URL("/api/stats", origin), {
    headers: {
      "user-agent":
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
    },
  });
  if (!response.ok) {
    throw new Error(`/api/stats ${response.status}`);
  }
  return response.json();
}

async function runPool(items, concurrency, worker) {
  const results = new Array(items.length);
  let next = 0;
  async function loop() {
    while (next < items.length) {
      const index = next;
      next += 1;
      results[index] = await worker(items[index], index);
    }
  }
  const n = Math.max(1, Math.min(concurrency, items.length));
  await Promise.all(Array.from({ length: n }, () => loop()));
  return results;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const fileConfig = await loadConfig(args.config);
  const config = {
    ...fileConfig,
    baseUrl: args.baseUrl || fileConfig.baseUrl,
    waves: args.waves ?? fileConfig.waves,
    visitorsPerWave: args.visitorsPerWave ?? fileConfig.visitorsPerWave,
    concurrency: args.concurrency ?? fileConfig.concurrency,
  };

  requirePositive("waves", config.waves);
  requirePositive("visitorsPerWave", config.visitorsPerWave);
  requirePositive("concurrency", config.concurrency);

  const preview = new URL(config.baseUrl);
  if (isLocalHostname(preview.hostname) && !args.local) {
    throw new Error("Localhost is allowed only for the local plumbing run (pass --local)");
  }
  const allowLocalhost = Boolean(args.local);
  const base = assertAllowedBaseUrl(config.baseUrl, {
    stagingHostname: config.stagingHostname,
    allowLocalhost,
  });

  console.log(`Target hostname: ${base.hostname}`);
  if (!allowLocalhost) {
    if (!base.hostname.includes("staging")) {
      throw new Error(`Refusing hostname that does not contain staging: ${base.hostname}`);
    }
    console.log(`Confirmed: hostname contains "staging"`);
  }

  const { crawlers } = await loadBotList();

  const trapGapMs = Number(config.trapGapMs) || 0;
  const trapPerMin = trapGapMs > 0 ? Math.floor(60000 / trapGapMs) : "unlimited";
  console.log(`Traffic sim against ${base.origin}`);
  console.log(
    `waves ${config.waves}, visitors/wave ${config.visitorsPerWave}, concurrency ${config.concurrency}`,
  );
  console.log(
    `trap pacing ${trapGapMs} ms between trap requests per visitor (~${trapPerMin}/min), under the 30/min visitor limit`,
  );
  if (allowLocalhost) {
    console.log("Local plumbing run: localhost allowed for this process only.");
  }

  for (let wave = 1; wave <= config.waves; wave += 1) {
    console.log(`\nWave ${wave}/${config.waves}`);
    const jobs = Array.from({ length: config.visitorsPerWave }, (_, index) => {
      const behaviour = visitorBehaviour(index);
      const profile =
        behaviour === "browser-trap"
          ? browserProfile()
          : visitorProfile(index, config.visitorsPerWave, crawlers);
      const label = visitorLabel(wave, index, profile, behaviour);
      return {
        profile,
        behaviour,
        label,
        testVisitorId: label,
      };
    });

    const results = await runPool(jobs, config.concurrency, (job) =>
      runVisitor({
        origin: base.origin,
        label: job.label,
        profile: job.profile,
        behaviour: job.behaviour,
        testVisitorId: job.testVisitorId,
        delayMs: config.requestDelayMs,
        trapGapMs: config.trapGapMs,
        minFloors: config.minFloors,
        maxFloors: config.maxFloors,
      }),
    );

    console.log(formatWaveTable(results));

    const waitMs = Number(config.statsWaitMs) || 0;
    if (waitMs > 0) {
      console.log(`Waiting ${waitMs} ms for /api/stats cache`);
      await sleep(waitMs);
    }

    try {
      const stats = await fetchStats(base.origin);
      console.log("GET /api/stats");
      console.log(formatStats(stats));
      if (Array.isArray(stats.recent)) {
        console.log("recent:");
        console.log(JSON.stringify(stats.recent, null, 2));
      }
      console.log(JSON.stringify(stats, null, 2));
    } catch (error) {
      console.log("GET /api/stats");
      console.log("counting starts soon");
      console.log(error.message);
    }

    if (wave < config.waves && config.pauseBetweenWavesMs > 0) {
      console.log(`Pausing ${config.pauseBetweenWavesMs} ms before the next wave`);
      await sleep(config.pauseBetweenWavesMs);
    }
  }
}

main().catch((error) => {
  console.error(error.message || error);
  process.exit(1);
});
