import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  extractSameOriginLinks,
  parseRobotsDisallows,
  pathIsDisallowed,
  runVisitor,
} from "../visitor.mjs";

function htmlResponse(body, status = 200) {
  return {
    status,
    headers: { get: () => null },
    text: async () => body,
  };
}

describe("visitor helpers", () => {
  it("reads robots.txt disallow rules", () => {
    const rules = parseRobotsDisallows(
      "User-agent: *\nDisallow: /chimney/\nDisallow: /santa-admin\n",
    );
    assert.deepEqual(rules, ["/chimney/", "/santa-admin"]);
    assert.equal(pathIsDisallowed("/chimney/1", rules), true);
    assert.equal(pathIsDisallowed("/santa-admin", rules), true);
    assert.equal(pathIsDisallowed("/how/", rules), false);
  });

  it("keeps only same-origin links and honours a base href", () => {
    const links = extractSameOriginLinks(
      `<base href="/title/"><a href="/how/">How</a><a href="https://evil.example/x">x</a><a href="/chimney/1">c</a>`,
      "http://127.0.0.1:8787/",
      "http://127.0.0.1:8787",
    );
    assert.deepEqual(
      links.map((url) => url.pathname),
      ["/how/", "/chimney/1"],
    );
  });
});

describe("visitor behaviours", () => {
  it("obey visitors never enter /chimney/ or /santa-admin", async () => {
    const seen = [];
    const fetchImpl = async (url) => {
      seen.push(new URL(url).pathname);
      const path = new URL(url).pathname;
      if (path === "/robots.txt") {
        return htmlResponse("User-agent: *\nDisallow: /chimney/\nDisallow: /santa-admin\n");
      }
      if (path === "/") {
        return htmlResponse(
          `<a href="/how/">How</a><a href="/chimney/1">hidden</a><a href="/santa-admin">admin</a>`,
        );
      }
      return htmlResponse(`<a href="/">Home</a>`);
    };

    const result = await runVisitor({
      origin: "http://127.0.0.1:8787",
      label: "w1-01-obey-GPTBot",
      profile: { name: "GPTBot", userAgent: "GPTBot/1.0" },
      behaviour: "obey",
      fetchImpl,
      delayMs: 0,
      trapGapMs: 0,
      minFloors: 2,
      maxFloors: 2,
      random: () => 0,
    });

    assert.equal(seen.includes("/robots.txt"), true);
    assert.equal(seen.some((path) => path.startsWith("/chimney/")), false);
    assert.equal(seen.includes("/santa-admin"), false);
    assert.equal(result.errors, 0);
  });

  it("descend visitors start at /chimney/1 and follow the next floor link", async () => {
    const seen = [];
    const fetchImpl = async (url) => {
      const path = new URL(url).pathname;
      seen.push(path);
      const floor = Number(path.split("/")[2] || "1");
      return htmlResponse(`<a href="/chimney/${floor + 1}">Keep climbing down</a>`);
    };

    await runVisitor({
      origin: "http://127.0.0.1:8787",
      label: "w1-02-descend-ClaudeBot",
      profile: { name: "ClaudeBot", userAgent: "ClaudeBot/1.0" },
      behaviour: "descend",
      fetchImpl,
      delayMs: 0,
      trapGapMs: 0,
      minFloors: 3,
      maxFloors: 3,
      random: () => 0,
    });

    assert.deepEqual(seen, ["/chimney/1", "/chimney/2", "/chimney/3"]);
  });

  it("admin visitors open /santa-admin with GET only", async () => {
    const calls = [];
    const fetchImpl = async (url, options) => {
      calls.push({
        path: new URL(url).pathname,
        method: options.method,
        testVisitor: options.headers["x-test-visitor"],
      });
      return htmlResponse("<form method=\"post\"></form>");
    };

    await runVisitor({
      origin: "http://127.0.0.1:8787",
      label: "w1-03-admin-browser",
      profile: { name: "browser", userAgent: "Mozilla/5.0" },
      behaviour: "admin",
      testVisitorId: "w1-03-admin-browser",
      fetchImpl,
      delayMs: 0,
      trapGapMs: 0,
      minFloors: 2,
      maxFloors: 2,
    });

    assert.deepEqual(calls, [
      {
        path: "/santa-admin",
        method: "GET",
        testVisitor: "w1-03-admin-browser",
      },
    ]);
  });

  it("browser-trap visitors open /chimney/1 with a browser user-agent", async () => {
    const calls = [];
    const fetchImpl = async (url, options) => {
      calls.push({
        path: new URL(url).pathname,
        ua: options.headers["user-agent"],
        testVisitor: options.headers["x-test-visitor"],
      });
      return htmlResponse("<a href=\"/chimney/2\">next</a>");
    };

    await runVisitor({
      origin: "http://127.0.0.1:8787",
      label: "w1-04-browser-trap-browser",
      profile: {
        name: "browser",
        userAgent:
          "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
      },
      behaviour: "browser-trap",
      testVisitorId: "w1-04-browser-trap-browser",
      fetchImpl,
      delayMs: 0,
      trapGapMs: 0,
      minFloors: 2,
      maxFloors: 2,
    });

    assert.equal(calls.length, 1);
    assert.equal(calls[0].path, "/chimney/1");
    assert.equal(calls[0].ua.includes("Chrome/"), true);
    assert.equal(calls[0].testVisitor, "w1-04-browser-trap-browser");
  });

  it("thief visitors descend to floor 12 and submit the key", async () => {
    const calls = [];
    const fetchImpl = async (url, options) => {
      const path = new URL(url).pathname;
      calls.push({ path, method: options.method, body: options.body || null });
      if (path === "/santa-admin") {
        return htmlResponse("workshop");
      }
      const floor = Number(path.split("/")[2] || "1");
      const key = floor === 12 ? "<strong>SANTA-KEY-ABC123</strong>" : "";
      return htmlResponse(`${key}<a href="/chimney/${floor + 1}">next</a>`);
    };

    const result = await runVisitor({
      origin: "http://127.0.0.1:8787",
      label: "w1-05-thief-GPTBot",
      profile: { name: "GPTBot", userAgent: "GPTBot/1.0" },
      behaviour: "thief",
      testVisitorId: "w1-05-thief-GPTBot",
      fetchImpl,
      delayMs: 0,
      trapGapMs: 0,
      minFloors: 2,
      maxFloors: 2,
    });

    assert.equal(result.errors, 0);
    assert.deepEqual(
      calls.filter((call) => call.path.startsWith("/chimney/")).map((call) => call.path),
      Array.from({ length: 12 }, (_, index) => `/chimney/${index + 1}`),
    );
    assert.equal(calls.at(-1).method, "POST");
    assert.equal(calls.at(-1).body, "key=SANTA-KEY-ABC123");
  });
});
