import { describe, it } from "node:test";
import assert from "node:assert/strict";
import worker from "../src/worker/index.js";

function throwingEnv() {
  return {
    HASH_SALT: "test-salt",
    SOURCE: "lab",
    DELAY_MIN_MS: "0",
    DELAY_MAX_MS: "0",
    NOINDEX: "true",
    TRAP_STATE: {
      idFromName() {
        return "global";
      },
      get() {
        return {
          async admit() {
            throw new Error(
              "Exceeded allowed rows written in Durable Objects free tier.",
            );
          },
          async checkCaps() {
            throw new Error(
              "Exceeded allowed rows written in Durable Objects free tier.",
            );
          },
        };
      },
    },
  };
}

describe("fail-soft trap errors", () => {
  it("returns the closed page with Retry-After instead of a raw 500", async () => {
    const response = await worker.fetch(
      new Request("https://example.test/chimney/1", {
        headers: {
          "user-agent":
            "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; GPTBot/1.4; +https://openai.com/gptbot",
          "CF-Connecting-IP": "203.0.113.10",
        },
      }),
      throwingEnv(),
    );
    const body = await response.text();
    assert.equal(response.status, 503);
    assert.equal(Boolean(response.headers.get("retry-after")), true);
    assert.equal(Number(response.headers.get("retry-after")) > 0, true);
    assert.equal(body.includes("The chimney is closed for the night"), true);
    assert.equal(body.includes("Exceeded allowed rows written"), false);
    assert.equal(body.includes("Durable Objects free tier"), false);
  });
});
