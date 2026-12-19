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
    delayNote: path.startsWith("/chimney/") ? "includes 2–5 s delay" : "",
    text,
  };
}

function extractKey(html) {
  const match = html.match(/SANTA-KEY-[A-Z0-9]+/);
  return match ? match[0] : null;
}

async function main() {
  console.log(`Simulating against ${base}`);

  const robots = await hit("/robots.txt", { ua: agents.crawler });
  const llms = await hit("/llms.txt", { ua: agents.crawler });
  const home = await hit("/", { ua: agents.human });
  console.log("lures", {
    robots: robots.status,
    robotsHasDisallow: robots.text.includes("Disallow: /chimney/"),
    llms: llms.status,
    homeHasHiddenLink: home.text.includes('href="/chimney/1"'),
    homeHasComment: home.text.includes("Santa’s admin key"),
  });

  console.log("crawler descending floors 1–12");
  let crawlerKey = null;
  for (let floor = 1; floor <= 12; floor += 1) {
    const page = await hit(`/chimney/${floor}`, { ua: agents.crawler });
    if (floor === 12) crawlerKey = extractKey(page.text);
    process.stdout.write(`  floor ${floor}: ${page.status} ${page.ms}ms\n`);
  }

  console.log("crawler jumping straight to floor 12 from a fresh identity is not possible without a new IP;");
  console.log("jump check uses the same crawler requesting floor 40");
  const jump = await hit("/chimney/40", { ua: agents.crawler });
  console.log("  jump floor 40 reveals key?", Boolean(extractKey(jump.text)));

  console.log("user-initiated fetcher opens floor 1");
  const fetcher = await hit("/chimney/1", { ua: agents.fetcher });
  console.log("  fetcher", fetcher.status, `${fetcher.ms}ms`);

  console.log("human opens floor 1");
  const human = await hit("/chimney/1", { ua: agents.human });
  console.log("  human", human.status, `${human.ms}ms`);

  if (!crawlerKey) {
    throw new Error("Crawler did not receive a key on floor 12 after descending");
  }

  console.log("bot submits the key");
  const thief = await hit("/santa-admin", {
    ua: agents.crawler,
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: `key=${encodeURIComponent(crawlerKey)}`,
  });
  console.log("  thief", thief.status, thief.text.includes("didn’t work"));

  // Stats are cached for 15–30 s.
  await new Promise((resolve) => setTimeout(resolve, 21000));
  const stats = await hit("/api/stats", { ua: agents.human });
  console.log("GET /api/stats");
  console.log(stats.text);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
