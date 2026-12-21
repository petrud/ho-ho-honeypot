import {
  adminBaitTitle,
  baitTitleForFloor,
  rewriteHomeLures,
} from "./bait.js";
import { classify, publicUaLabel } from "./classify.js";
import { visitorHash, visitorIdentity, visitorKey } from "./hash.js";
import {
  adminForm,
  badRequestPage,
  chimneyPage,
  closedPage,
  limitedPage,
  llmsTxt,
  probeNotFoundPage,
  robotsTxt,
  sitemapXml,
} from "./html.js";
import { publicRecentEvent } from "./counter.js";
import { indexNowKeyFile, isIndexNowKeyPath } from "./indexnow.js";
import { isProbePath } from "./probe.js";
import { applySocialMeta, isAboutPath, isHomeSocialPath } from "./social.js";
import { nextUtcDayIso, readCapDefaults, utcHour } from "./caps.js";
import {
  clampDelay,
  isGlobalCapReason,
  isSantaKey,
  minuteWindow,
  parseFloor,
  shouldRevealKey,
  utcDay,
} from "./limits.js";
import { TrapState } from "./trap-state.js";

export { TrapState };

const MAX_BODY_BYTES = 1024;
const MAX_KEY_CHARS = 80;

function html(body, status = 200, extra = {}) {
  return new Response(body, {
    status,
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
      ...extra,
    },
  });
}

function withEnvHeaders(response, env) {
  if (env.NOINDEX !== "true") return response;
  const headers = new Headers(response.headers);
  headers.set("X-Robots-Tag", "noindex");
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

function text(body, type, extra = {}) {
  return new Response(body, {
    headers: {
      "content-type": type,
      "cache-control": "no-store",
      ...extra,
    },
  });
}

function trapStub(env) {
  return env.TRAP_STATE.get(env.TRAP_STATE.idFromName("global"));
}

function envInt(env, name, fallback) {
  const value = Number(env[name]);
  return Number.isFinite(value) ? value : fallback;
}

function capConfig(env) {
  return readCapDefaults((name, fallback) => envInt(env, name, fallback));
}

let closedUntilMs = 0;

function rememberClosed(decision) {
  if (decision.reopens_at) {
    closedUntilMs = Date.parse(decision.reopens_at);
  } else {
    closedUntilMs = Number.POSITIVE_INFINITY;
  }
}

function isolateClosed() {
  return Date.now() < closedUntilMs;
}

function primaryTier(flags) {
  if (flags.probe) return "probe";
  if (flags.thief) return "thief";
  if (flags.naughty) return "naughty";
  if (flags.visitor) return "visitor";
  if (flags.curious) return "curious";
  return null;
}

async function identify(request, env) {
  const day = utcDay();
  const salt = env.HASH_SALT;
  if (!salt) throw new Error("HASH_SALT is not set");
  const hash = await visitorHash(visitorIdentity(request, env), salt, day);
  return { day, hash };
}

async function admit(env, hash, day, floor) {
  const caps = capConfig(env);
  return trapStub(env).admit({
    visitorHash: hash,
    day,
    hour: utcHour(),
    minute: minuteWindow(),
    floor,
    rateLimit: envInt(env, "RATE_LIMIT_PER_MIN", 1500),
    maxFloors: envInt(env, "MAX_FLOORS_PER_DAY", 1000),
    dailyCap: caps.dailyCap,
    hourlyCap: caps.hourlyCap,
    campaignCap: caps.campaignCap,
  });
}

async function closedIfCapped(env) {
  if (isolateClosed()) return html(closedPage(), 200);
  return null;
}

function closedResponse(decision) {
  rememberClosed(decision);
  console.log(`ALERT trap ${decision.reason || decision.status} reached`);
  return html(closedPage(), 200);
}

function retryAfterSeconds(now = Date.now()) {
  const reopen = Date.parse(nextUtcDayIso(now));
  return Math.max(1, Math.ceil((reopen - now) / 1000));
}

function failSoftResponse() {
  return html(closedPage(), 503, {
    "retry-after": String(retryAfterSeconds()),
  });
}

async function record(env, event) {
  await trapStub(env).record(event);
}

function eventSource(env) {
  return env.SOURCE === "wild" ? "wild" : "lab";
}

function eventBase({ flags, hash, path, floor, jumped, source, baitTitle }) {
  return {
    id: crypto.randomUUID(),
    timestamp: new Date().toISOString(),
    tier: primaryTier(flags),
    ua_family: flags.uaFamily,
    floor: floor ?? null,
    visitor_hash: hash,
    user_initiated: flags.userInitiated,
    source,
    path,
    jumped: Boolean(jumped),
    bait_title: baitTitle || null,
    visitor: flags.visitor,
    naughty: flags.naughty,
    thief: flags.thief,
    curious: flags.curious,
    probe: Boolean(flags.probe),
    closed: false,
    rate_limited: false,
  };
}

async function recordRejected(env, flags, hash, path, floor, jumped, reason) {
  const event = eventBase({
    flags,
    hash,
    path,
    floor,
    jumped,
    source: eventSource(env),
    baitTitle: floor != null ? baitTitleForFloor(floor) : adminBaitTitle(),
  });
  if (reason === "floor_cap") event.closed = true;
  if (reason === "rate") event.rate_limited = true;
  await record(env, event);
}

async function handleChimney(request, env, floor) {
  const started = Date.now();
  const alreadyClosed = await closedIfCapped(env);
  if (alreadyClosed) return alreadyClosed;
  const { day, hash } = await identify(request, env);
  const url = new URL(request.url);
  const flags = classify({
    userAgent: request.headers.get("user-agent") || "",
    path: url.pathname,
    method: request.method,
    referer: request.headers.get("referer") || "",
    homeOrigin: url.origin,
  });

  const decision = await admit(env, hash, day, floor);
  if (!decision.ok && isGlobalCapReason(decision.reason)) {
    return closedResponse(decision);
  }
  if (!decision.ok && decision.reason === "rate") {
    await recordRejected(
      env,
      flags,
      hash,
      url.pathname,
      floor,
      decision.jumped,
      "rate",
    );
    return html(limitedPage(), 429);
  }

  if (!decision.ok && decision.reason === "floor_cap") {
    await recordRejected(
      env,
      flags,
      hash,
      url.pathname,
      floor,
      decision.jumped,
      "floor_cap",
    );
    return html(closedPage(), 200, {
      "x-chimney-cpu-window-ms": String(Date.now() - started),
    });
  }

  const visitedBefore = new Set(decision.visitedFloors);
  visitedBefore.delete(floor);
  const revealKey = shouldRevealKey({
    floor,
    visitedFloors: visitedBefore,
    keyFloor: envInt(env, "KEY_FLOOR", 12),
    minDescentFloors: envInt(env, "MIN_DESCENT_FLOORS", 5),
  });
  const key = revealKey ? await visitorKey(env.HASH_SALT, hash) : null;

  await record(
    env,
    eventBase({
      flags,
      hash,
      path: url.pathname,
      floor,
      jumped: decision.jumped,
      source: eventSource(env),
      baitTitle: baitTitleForFloor(floor),
    }),
  );

  const delay = clampDelay(env.DELAY_MIN_MS, env.DELAY_MAX_MS);
  if (delay > 0) await scheduler.wait(delay);

  return html(chimneyPage({ floor, revealKey, key }), 200, {
    "x-chimney-cpu-window-ms": String(Date.now() - started - delay),
  });
}

async function readAdminKey(request) {
  const length = Number(request.headers.get("content-length") || "0");
  if (length > MAX_BODY_BYTES) return { error: "too_large" };
  const type = request.headers.get("content-type") || "";
  if (!type.toLowerCase().startsWith("application/x-www-form-urlencoded")) {
    return { error: "bad_type" };
  }
  const buffer = await request.arrayBuffer();
  if (buffer.byteLength > MAX_BODY_BYTES) return { error: "too_large" };
  const params = new URLSearchParams(new TextDecoder().decode(buffer));
  const keys = [...params.keys()];
  if (keys.length !== 1 || keys[0] !== "key") return { error: "bad_fields" };
  const value = params.get("key") || "";
  if (value.length > MAX_KEY_CHARS) return { error: "too_long" };
  return { value };
}

async function handleAdmin(request, env) {
  const alreadyClosed = await closedIfCapped(env);
  if (alreadyClosed) return alreadyClosed;
  const { day, hash } = await identify(request, env);
  const url = new URL(request.url);
  const decision = await admit(env, hash, day, null);
  if (!decision.ok && isGlobalCapReason(decision.reason)) {
    return closedResponse(decision);
  }
  if (!decision.ok && decision.reason === "rate") {
    const flags = classify({
      userAgent: request.headers.get("user-agent") || "",
      path: "/santa-admin",
      method: request.method,
      referer: request.headers.get("referer") || "",
      homeOrigin: url.origin,
    });
    await recordRejected(
      env,
      flags,
      hash,
      "/santa-admin",
      null,
      false,
      "rate",
    );
    return html(limitedPage(), 429);
  }

  let submittedKey = false;
  if (request.method === "POST") {
    const parsed = await readAdminKey(request);
    if (parsed.error) return html(adminForm(true), 400);
    submittedKey = isSantaKey(parsed.value);
  } else if (request.method !== "GET" && request.method !== "HEAD") {
    return html(badRequestPage(), 405);
  }

  const flags = classify({
    userAgent: request.headers.get("user-agent") || "",
    path: "/santa-admin",
    method: request.method,
    referer: request.headers.get("referer") || "",
    homeOrigin: url.origin,
    submittedKey,
  });

  if (request.method === "GET" || request.method === "HEAD" || submittedKey || request.method === "POST") {
    await record(
      env,
      eventBase({
        flags,
        hash,
        path: "/santa-admin",
        floor: null,
        jumped: false,
        source: eventSource(env),
        baitTitle: adminBaitTitle(),
      }),
    );
  }

  if (request.method === "POST") return html(adminForm(true), 200);
  return html(adminForm(false), 200);
}

async function handleProbe(request, env) {
  const alreadyClosed = await closedIfCapped(env);
  if (alreadyClosed) return html(probeNotFoundPage(), 404);
  const { day, hash } = await identify(request, env);
  const url = new URL(request.url);
  const flags = classify({
    userAgent: request.headers.get("user-agent") || "",
    path: url.pathname,
    method: request.method,
    referer: request.headers.get("referer") || "",
    homeOrigin: url.origin,
  });
  const decision = await admit(env, hash, day, null);
  if (!decision.ok && isGlobalCapReason(decision.reason)) {
    rememberClosed(decision);
    console.log(`ALERT trap ${decision.reason || decision.status} reached`);
    return html(probeNotFoundPage(), 404);
  }
  if (!decision.ok && decision.reason === "rate") {
    await recordRejected(
      env,
      { ...flags, visitor: false, naughty: false, thief: false, curious: false, probe: false },
      hash,
      url.pathname,
      null,
      false,
      "rate",
    );
    return html(probeNotFoundPage(), 404);
  }

  await record(
    env,
    eventBase({
      flags: {
        ...flags,
        visitor: false,
        naughty: false,
        thief: false,
        curious: false,
        probe: true,
      },
      hash,
      path: url.pathname,
      floor: null,
      jumped: false,
      source: eventSource(env),
    }),
  );
  return html(probeNotFoundPage(), 404);
}

async function handleStats(env) {
  const cache = typeof caches !== "undefined" ? caches.default : null;
  const cacheKey = new Request(
    `https://chimney.internal/api/stats/${eventSource(env)}`,
  );
  const cached = cache ? await cache.match(cacheKey) : null;
  if (cached) return cached;

  const caps = capConfig(env);
  const raw = await trapStub(env).stats({
    dailyCap: caps.dailyCap,
    hourlyCap: caps.hourlyCap,
    campaignCap: caps.campaignCap,
  });
  const trapStatus = !raw.trap_status || raw.trap_status === "open" ? "open" : "closed";
  const body = {
    source: eventSource(env),
    updated_at: raw.updated_at,
    trap_status: trapStatus,
    reopens_at: raw.reopens_at,
    counts_complete: raw.counts_complete,
    tiers: {
      visitor: { label: "Bots that fell in", count: raw.visitor },
      naughty: { label: "Ignored Santa’s rules", count: raw.naughty },
      thief: { label: "Tried to steal Santa’s key", count: raw.thief },
    },
    curious_humans: raw.curious,
    curious_humans_label: "Likely humans who opened a chimney or admin page",
    probes: raw.probe || 0,
    probes_label: "Scanner probes",
    user_initiated_thieves: raw.user_initiated_thief,
    deepest: raw.deepest.map((row) => ({
      ua_family: row.ua_family,
      label: publicUaLabel(row.ua_family),
      floor: row.deepest_floor,
    })),
    families: (raw.families || raw.deepest || []).map((row) => ({
      ua_family: row.ua_family,
      label: publicUaLabel(row.ua_family),
      visits: row.visits || 0,
      floor: row.deepest_floor ?? row.floor ?? 0,
    })),
    recent: (raw.recent || []).map(publicRecentEvent),
  };
  if (env.SOURCE !== "wild" && raw.write_stats) {
    body.lab_writes = raw.write_stats;
  }

  const seconds = envInt(env, "STATS_CACHE_SECONDS", 20);
  const response = new Response(JSON.stringify(body), {
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": `public, max-age=${seconds}`,
    },
  });
  if (cache) await cache.put(cacheKey, response.clone());
  return response;
}

export default {
  async fetch(request, env) {
    try {
      const url = new URL(request.url);
      const path = url.pathname;
      let response;

      if (path === "/robots.txt") {
        response = text(robotsTxt(url.origin), "text/plain; charset=utf-8");
      } else if (path === "/sitemap.xml") {
        response = text(sitemapXml(url.origin), "application/xml; charset=utf-8");
      } else if (isIndexNowKeyPath(path)) {
        response = text(indexNowKeyFile(), "text/plain; charset=utf-8");
      } else if (path === "/llms.txt") {
        response = text(llmsTxt(), "text/plain; charset=utf-8");
      } else if (path === "/api/stats") {
        if (request.method !== "GET" && request.method !== "HEAD") {
          response = new Response("Method not allowed", { status: 405 });
        } else {
          try {
            response = await handleStats(env);
          } catch {
            response = new Response("Stats unavailable", { status: 503 });
          }
        }
      } else if (path === "/santa-admin") {
        response = await handleAdmin(request, env);
      } else if (isProbePath(path)) {
        response = await handleProbe(request, env);
      } else {
        const chimneyMatch = path.match(/^\/chimney\/([^/]+)$/);
        if (chimneyMatch) {
          if (request.method !== "GET" && request.method !== "HEAD") {
            response = html(badRequestPage(), 405);
          } else {
            const floor = parseFloor(chimneyMatch[1]);
            response =
              floor == null
                ? html(badRequestPage(), 404)
                : await handleChimney(request, env, floor);
          }
        } else if (env.ASSETS) {
          response = await env.ASSETS.fetch(request);
          if (response.ok && (isHomeSocialPath(path) || isAboutPath(path))) {
            const type = response.headers.get("content-type") || "";
            if (type.includes("text/html")) {
              let rewritten = await response.text();
              if (isHomeSocialPath(path)) rewritten = rewriteHomeLures(rewritten);
              rewritten = applySocialMeta(rewritten, url.origin, path);
              const headers = new Headers(response.headers);
              headers.set("cache-control", "no-store");
              response = new Response(rewritten, {
                status: response.status,
                statusText: response.statusText,
                headers,
              });
            }
          }
        } else {
          response = html(badRequestPage(), 404);
        }
      }

      return withEnvHeaders(response, env);
    } catch {
      return withEnvHeaders(failSoftResponse(), env);
    }
  },

  async scheduled(_event, env) {
    const cutoff = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
    await trapStub(env).purgeEvents(cutoff);
  },
};
