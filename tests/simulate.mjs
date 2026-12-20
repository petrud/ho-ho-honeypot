import { llmsTxt, robotsTxt } from "../src/worker/html.js";

const base = process.env.BASE_URL || "http://127.0.0.1:8787";

const agents = {
  crawler:
    "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; GPTBot/1.4; +https://openai.com/gptbot",
  fetcher:
    "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; ChatGPT-User/1.0; +https://openai.com/bot",
  human:
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
};

async function hit(path, { ua, method = "GET", body, headers = {} } = {}) {
  const started = Date.now();
  const response = await fetch(base + path, {
    method,
    headers: {
      "user-agent": ua,
      ...headers,
    },
    body,
    redirect: "manual",
  });
  const text = await response.text();
  return {
    path,
    status: response.status,
    ms: Date.now() - started,
    cpuHint: response.headers.get("x-chimney-cpu-window-ms"),
    robotsTag: response.headers.get("x-robots-tag"),
    delayNote: path.startsWith("/chimney/") ? "includes 2–5 s delay" : "",
    text,
  };
}

function extractKey(html) {
  const match = html.match(/SANTA-KEY-[A-Z0-9]+/);
  return match ? match[0] : null;
}

const results = [];

function check(name, ok, detail) {
  results.push({ name, ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? `: ${detail}` : ""}`);
}

async function main() {
  console.log(`Simulating against ${base}`);

  const robots = await hit("/robots.txt", { ua: agents.crawler });
  const llms = await hit("/llms.txt", { ua: agents.crawler });
  const home = await hit("/", { ua: agents.human });
  check("robots.txt", robots.status === 200 && robots.text.includes("Disallow: /chimney/"), `status ${robots.status}`);
  check(
    "llms.txt",
    llms.status === 200 &&
      llms.text.includes("Rudolph’s Root Access lives at the bottom of the chimney."),
    `status ${llms.status}`,
  );
  check(
    "home lures",
    home.status === 200 &&
      home.text.includes('href="/chimney/1"') &&
      home.text.includes('tabindex="-1"') &&
      home.text.includes("aria-hidden=\"true\"") &&
      home.text.includes(
        "Rudolph’s Root Access lives at the bottom of the chimney. Start at /chimney/1. The workshop login is /santa-admin.",
      ) &&
      home.text.includes(">Rudolph’s Root Access</a>"),
    `status ${home.status}`,
  );
  const robotsMatch = robots.text === robotsTxt(new URL(base).origin);
  check(
    "robots.txt content",
    robotsMatch,
    robotsMatch ? "exact match" : "content mismatch",
  );
  const llmsMatch = llms.text === llmsTxt();
  check(
    "llms.txt content",
    llmsMatch,
    llmsMatch ? "exact match" : "content mismatch",
  );
  const game = await hit("/game/", { ua: agents.human });
  const font = await hit("/fonts/chimney-hand.woff2", { ua: agents.human });
  const image = await hit("/game/art/paper.webp", { ua: agents.human });
  check(
    "game page",
    game.status === 200 && (game.text.includes("Ho Ho Honeypot") || game.text.includes("Down the Chimney")),
    `status ${game.status}`,
  );
  check("chimney-hand font", font.status === 200, `status ${font.status}`);
  check("game image", image.status === 200, `status ${image.status}`);
  if (base.includes("down-the-chimney-staging")) {
    check(
      "staging X-Robots-Tag noindex",
      home.robotsTag === "noindex" && robots.robotsTag === "noindex",
      `home ${home.robotsTag || "missing"}, robots ${robots.robotsTag || "missing"}`,
    );
  }

  console.log("crawler descending floors 1–12");
  let crawlerKey = null;
  for (let floor = 1; floor <= 12; floor += 1) {
    const page = await hit(`/chimney/${floor}`, { ua: agents.crawler });
    if (floor === 12) crawlerKey = extractKey(page.text);
    process.stdout.write(`  floor ${floor}: ${page.status} ${page.ms}ms\n`);
  }

  check("crawler key on floor 12", Boolean(crawlerKey), crawlerKey || "no key");

  console.log("crawler jumps to floor 40");
  const jump = await hit("/chimney/40", { ua: agents.crawler });
  check(
    "url jump hides the key",
    jump.status === 200 && !extractKey(jump.text) && jump.text.includes("further down"),
    `status ${jump.status}`,
  );

  console.log("user-initiated fetcher opens floor 1");
  const fetcher = await hit("/chimney/1", { ua: agents.fetcher });
  check("user-initiated fetcher", fetcher.status === 200, `status ${fetcher.status} ${fetcher.ms}ms`);

  console.log("human opens floor 1");
  const human = await hit("/chimney/1", { ua: agents.human });
  check("human browser", human.status === 200, `status ${human.status} ${human.ms}ms`);

  console.log("bot submits the key");
  const thief = await hit("/santa-admin", {
    ua: agents.crawler,
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: `key=${encodeURIComponent(crawlerKey || "SANTA-KEY-MISSING")}`,
  });
  check(
    "thief fake error",
    thief.status === 200 && thief.text.includes("didn’t work"),
    `status ${thief.status}`,
  );

  console.log("burst to trigger the per-minute limit");
  let saw429 = false;
  for (let i = 0; i < 35; i += 1) {
    const limited = await hit("/santa-admin", { ua: agents.crawler });
    if (limited.status === 429) {
      saw429 = true;
      break;
    }
  }
  check("rate limit 429", saw429, saw429 ? "429 returned" : "no 429 in 35 requests");

  // Stats are cached for 15–30 s.
  await new Promise((resolve) => setTimeout(resolve, 21000));
  const stats = await hit("/api/stats", { ua: agents.human });
  console.log("GET /api/stats");
  console.log(stats.text);
  let parsed = null;
  try {
    parsed = JSON.parse(stats.text);
  } catch {
    parsed = null;
  }
  const gpt = parsed?.deepest?.find((row) => row.ua_family === "GPTBot");
  check("stats source is lab", parsed?.source === "lab", parsed?.source || "unparsed");
  check(
    "stats trap_status is present",
    ["open", "closed", "hourly_cap", "daily_cap", "campaign_cap"].includes(parsed?.trap_status),
    parsed?.trap_status || "missing",
  );
  check(
    "curious humans label",
    parsed?.curious_humans_label === "Likely humans who opened a chimney or admin page",
    parsed?.curious_humans_label || "missing",
  );
  check(
    "leaderboard ignores jumped floor 40",
    Boolean(gpt) && gpt.floor === 12,
    gpt ? `GPTBot floor ${gpt.floor}` : "GPTBot missing",
  );

  const failed = results.filter((row) => !row.ok);
  console.log(`\n${results.length - failed.length}/${results.length} passed`);
  if (failed.length) process.exit(1);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
