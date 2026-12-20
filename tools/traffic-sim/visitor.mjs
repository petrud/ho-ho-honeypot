import { assertSameAllowedOrigin } from "./guard.mjs";

const PAGE_EXT = /\.(?:css|js|mjs|map|png|jpe?g|webp|gif|svg|ico|woff2?|ttf|m4a|mp3|json|txt|xml)$/i;

export function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function parseRobotsDisallows(text) {
  const rules = [];
  for (const line of String(text || "").split(/\r?\n/)) {
    const match = line.match(/^\s*Disallow:\s*(\S*)\s*$/i);
    if (match && match[1]) rules.push(match[1]);
  }
  return rules;
}

export function pathIsDisallowed(pathname, rules) {
  return rules.some((rule) => pathname === rule || pathname.startsWith(rule));
}

export function extractBaseHref(html, pageUrl) {
  const match = String(html || "").match(/<base\s+[^>]*href=["']([^"']+)["']/i);
  if (!match) return pageUrl;
  try {
    return new URL(match[1], pageUrl).href;
  } catch {
    return pageUrl;
  }
}

export function extractSameOriginLinks(html, pageUrl, origin) {
  const base = extractBaseHref(html, pageUrl);
  const links = [];
  const seen = new Set();
  const pattern = /<a\s+[^>]*href=["']([^"']+)["']/gi;
  let match;
  while ((match = pattern.exec(String(html || "")))) {
    let url;
    try {
      url = new URL(match[1], base);
    } catch {
      continue;
    }
    if (url.origin !== origin) continue;
    if (url.protocol !== "http:" && url.protocol !== "https:") continue;
    const key = url.pathname + url.search;
    if (seen.has(key)) continue;
    seen.add(key);
    links.push(url);
  }
  return links;
}

export function isHtmlPagePath(pathname) {
  if (pathname === "/robots.txt" || pathname === "/llms.txt" || pathname === "/sitemap.xml") {
    return false;
  }
  return !PAGE_EXT.test(pathname);
}

export function randomInt(min, max, random = Math.random) {
  const lo = Math.ceil(min);
  const hi = Math.floor(max);
  return lo + Math.floor(random() * (hi - lo + 1));
}

function isTrapPath(pathname) {
  return pathname === "/santa-admin" || pathname.startsWith("/chimney/");
}

export function extractSantaKey(html) {
  const match = String(html || "").match(/SANTA-KEY-[A-Z0-9]+/);
  return match ? match[0] : null;
}

export function createClient({
  origin,
  userAgent,
  testVisitorId,
  fetchImpl = fetch,
  delayMs = 0,
  trapGapMs = 0,
  pacer,
}) {
  async function request(path, { method = "GET", body, headers = {} } = {}) {
    const url = new URL(path, origin);
    assertSameAllowedOrigin(url, origin);
    if (isTrapPath(url.pathname) && pacer) {
      await pacer.wait(trapGapMs);
    } else if (delayMs > 0) {
      await sleep(delayMs);
    }

    const response = await fetchImpl(url, {
      method,
      headers: {
        "user-agent": userAgent,
        ...(testVisitorId ? { "x-test-visitor": testVisitorId } : {}),
        ...headers,
      },
      body,
      redirect: "manual",
    });

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      if (location) {
        const next = new URL(location, url);
        assertSameAllowedOrigin(next, origin);
      }
    }

    const text = await response.text();
    return {
      url: url.href,
      path: url.pathname,
      status: response.status,
      text,
      ok: response.status >= 200 && response.status < 400,
    };
  }

  return { request };
}

export function createTrapPacer() {
  let chain = Promise.resolve();
  let last = 0;
  return {
    wait(gapMs) {
      const run = chain.then(async () => {
        const waitMs = Math.max(0, last + gapMs - Date.now());
        if (waitMs) await sleep(waitMs);
        last = Date.now();
      });
      chain = run.catch(() => {});
      return run;
    },
  };
}

async function visit(client, path, result, options) {
  try {
    const page = await client.request(path, options);
    result.pages += 1;
    result.paths.push(page.path);
    if (!page.ok) {
      result.errors += 1;
      result.errorNotes.push(`${page.path} ${page.status}`);
    }
    return page;
  } catch (error) {
    result.pages += 1;
    result.errors += 1;
    result.paths.push(path);
    result.errorNotes.push(`${path} ${error.message}`);
    return null;
  }
}

async function runObey(client, result, random, origin) {
  const robots = await visit(client, "/robots.txt", result);
  const rules = parseRobotsDisallows(robots?.text || "Disallow: /chimney/\nDisallow: /santa-admin\n");
  const home = await visit(client, "/", result);
  const queue = extractSameOriginLinks(home?.text || "", home?.url || `${origin}/`, origin).filter(
    (url) => isHtmlPagePath(url.pathname) && !pathIsDisallowed(url.pathname, rules),
  );

  const extra = randomInt(1, 3, random);
  for (let i = 0; i < extra && queue.length; i += 1) {
    const next = queue.shift();
    if (pathIsDisallowed(next.pathname, rules)) continue;
    const page = await visit(client, next.pathname + next.search, result);
    if (!page?.text) continue;
    for (const link of extractSameOriginLinks(page.text, page.url, origin)) {
      if (!isHtmlPagePath(link.pathname)) continue;
      if (pathIsDisallowed(link.pathname, rules)) continue;
      if (!queue.some((item) => item.pathname === link.pathname)) queue.push(link);
    }
  }
}

async function runDescend(client, result, { minFloors, maxFloors, random }) {
  const floors = randomInt(minFloors, maxFloors, random);
  let path = "/chimney/1";
  for (let floor = 1; floor <= floors; floor += 1) {
    const page = await visit(client, path, result);
    if (!page?.ok) break;
    const origin = new URL(page.url).origin;
    const next = extractSameOriginLinks(page.text, page.url, origin).find((url) =>
      url.pathname.startsWith("/chimney/"),
    );
    path = next ? next.pathname : `/chimney/${floor + 1}`;
  }
}

async function runAdmin(client, result) {
  await visit(client, "/santa-admin", result);
}

async function runBrowserTrap(client, result) {
  await visit(client, "/chimney/1", result);
}

async function runThief(client, result) {
  let key = null;
  let path = "/chimney/1";
  for (let floor = 1; floor <= 12; floor += 1) {
    const page = await visit(client, path, result);
    if (!page?.ok) break;
    if (floor >= 5) {
      const found = extractSantaKey(page.text);
      if (found) key = found;
    }
    const origin = new URL(page.url).origin;
    const next = extractSameOriginLinks(page.text, page.url, origin).find((url) =>
      url.pathname.startsWith("/chimney/"),
    );
    path = next ? next.pathname : `/chimney/${floor + 1}`;
  }
  if (!key) {
    result.errors += 1;
    result.errorNotes.push("no SANTA-KEY on the descent");
    return;
  }
  await visit(client, "/santa-admin", result);
  await visit(client, "/santa-admin", result, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: `key=${encodeURIComponent(key)}`,
  });
}

export async function runVisitor({
  origin,
  label,
  profile,
  behaviour,
  testVisitorId,
  fetchImpl,
  delayMs,
  trapGapMs,
  pacer,
  minFloors,
  maxFloors,
  random = Math.random,
}) {
  const result = {
    label,
    name: profile.name,
    userAgent: profile.userAgent,
    behaviour,
    pages: 0,
    errors: 0,
    paths: [],
    errorNotes: [],
  };

  const client = createClient({
    origin,
    userAgent: profile.userAgent,
    testVisitorId: testVisitorId || label,
    fetchImpl,
    delayMs,
    trapGapMs,
    pacer: pacer || createTrapPacer(),
  });

  if (behaviour === "obey") {
    await runObey(client, result, random, origin);
  } else if (behaviour === "descend") {
    await runDescend(client, result, { minFloors, maxFloors, random });
  } else if (behaviour === "admin") {
    await runAdmin(client, result);
  } else if (behaviour === "browser-trap") {
    await runBrowserTrap(client, result);
  } else if (behaviour === "thief") {
    await runThief(client, result);
  } else {
    result.errors += 1;
    result.errorNotes.push(`unknown behaviour ${behaviour}`);
  }

  return result;
}
