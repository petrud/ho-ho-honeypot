import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const BOTS_PATH = join(
  dirname(fileURLToPath(import.meta.url)),
  "../../src/worker/config/bots.json",
);

export const BROWSER_UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

export const FETCHER_TOKEN = "ChatGPT-User";

export function crawlerUserAgent(token) {
  return `Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; ${token}/1.0`;
}

export function fetcherUserAgent(token = FETCHER_TOKEN) {
  return `Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; ${token}/1.0`;
}

export async function loadBotList(path = BOTS_PATH) {
  const raw = JSON.parse(await readFile(path, "utf8"));
  const crawlers = (raw.crawlers || []).map((entry) => entry.token).filter(Boolean);
  if (!crawlers.length) {
    throw new Error("Bot list has no crawler tokens");
  }
  return { crawlers, fetcher: FETCHER_TOKEN };
}

export function visitorProfile(index, visitorsPerWave, crawlers) {
  const slot = index % visitorsPerWave;
  if (slot === visitorsPerWave - 1) {
    return {
      name: "browser",
      kind: "browser",
      userAgent: BROWSER_UA,
    };
  }
  if (slot === visitorsPerWave - 2) {
    return {
      name: FETCHER_TOKEN,
      kind: "fetcher",
      userAgent: fetcherUserAgent(FETCHER_TOKEN),
    };
  }
  const token = crawlers[slot % crawlers.length];
  return {
    name: token,
    kind: "crawler",
    userAgent: crawlerUserAgent(token),
  };
}

export function visitorBehaviour(index) {
  const behaviours = ["obey", "descend", "admin", "browser-trap", "thief"];
  return behaviours[index % behaviours.length];
}

export function browserProfile() {
  return {
    name: "browser",
    kind: "browser",
    userAgent: BROWSER_UA,
  };
}

export function visitorLabel(wave, index, profile, behaviour) {
  const n = String(index + 1).padStart(2, "0");
  return `w${wave}-${n}-${behaviour}-${profile.name}`;
}
