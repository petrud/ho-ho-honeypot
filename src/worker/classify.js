import bots from "./config/bots.json" with { type: "json" };

const USER_INITIATED = [...bots.user_initiated].sort(
  (a, b) => b.token.length - a.token.length,
);
const CRAWLERS = [...bots.crawlers].sort(
  (a, b) => b.token.length - a.token.length,
);

const BROWSER_HINTS = [
  "mozilla/",
  "chrome/",
  "safari/",
  "firefox/",
  "edg/",
  "opr/",
];

function includesToken(ua, token) {
  return ua.toLowerCase().includes(token.toLowerCase());
}

export function matchKnownBot(userAgent) {
  const ua = userAgent || "";
  for (const entry of USER_INITIATED) {
    if (includesToken(ua, entry.token)) {
      return { family: entry.family, kind: "user_initiated" };
    }
  }
  for (const entry of CRAWLERS) {
    if (includesToken(ua, entry.token)) {
      return { family: entry.family, kind: "crawler" };
    }
  }
  const lower = ua.toLowerCase();
  for (const token of bots.generic_bot_tokens) {
    if (lower.includes(token)) {
      return { family: "unknown-bot", kind: "crawler" };
    }
  }
  return null;
}

export function looksLikeBrowser(userAgent) {
  const ua = (userAgent || "").toLowerCase();
  if (!ua) return false;
  return BROWSER_HINTS.some((hint) => ua.includes(hint));
}

export function followedInvisibleLink({ path, referer, homeOrigin }) {
  if (path !== "/chimney/1" || !referer) return false;
  try {
    const ref = new URL(referer);
    if (homeOrigin && ref.origin !== homeOrigin) return false;
    return ref.pathname === "/" || ref.pathname === "";
  } catch {
    return false;
  }
}

export function isDisallowedPath(path) {
  return path === "/santa-admin" || path.startsWith("/chimney/");
}

/**
 * Classify a request exactly as docs/04 describes.
 * Returns visitor/naughty/thief flags plus curious-human and user-initiated.
 */
export function classify(input) {
  const {
    userAgent = "",
    path = "/",
    method = "GET",
    referer = "",
    homeOrigin = "",
    submittedKey = false,
  } = input;

  const known = matchKnownBot(userAgent);
  const userInitiated = known?.kind === "user_initiated";
  const crawlerType = known?.kind === "crawler";
  const invisible = followedInvisibleLink({ path, referer, homeOrigin });
  const browser = looksLikeBrowser(userAgent);
  const likelyHuman = browser && !known && !invisible;
  const bot = Boolean(known) || invisible;
  const chimney = path.startsWith("/chimney/");
  const disallowed = isDisallowedPath(path);

  const thief = Boolean(submittedKey);
  const visitor = bot && chimney;
  const naughty = crawlerType && disallowed && !userInitiated;
  const curious = likelyHuman && (chimney || path === "/santa-admin");

  let uaFamily = known?.family || (invisible ? "invisible-link" : null);
  if (!uaFamily && likelyHuman) uaFamily = "browser";
  if (!uaFamily) uaFamily = "unknown";

  return {
    visitor,
    naughty,
    thief,
    curious,
    userInitiated,
    likelyHuman,
    crawlerType,
    uaFamily,
    bot,
  };
}

export function publicUaLabel(family) {
  if (!family || family === "browser" || family === "unknown") {
    return family || "unknown";
  }
  return `self-identified as ${family}`;
}
