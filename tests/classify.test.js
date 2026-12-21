import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { classify, publicUaLabel } from "../src/worker/classify.js";

const chrome =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

describe("classification", () => {
  it("counts a known crawler on /chimney/ as visitor and naughty", () => {
    const result = classify({
      userAgent: "Mozilla/5.0 (compatible; GPTBot/1.4; +https://openai.com/gptbot)",
      path: "/chimney/3",
    });
    assert.equal(result.visitor, true);
    assert.equal(result.naughty, true);
    assert.equal(result.curious, false);
    assert.equal(result.uaFamily, "GPTBot");
  });

  it("counts a crawler on /santa-admin as naughty only", () => {
    const result = classify({
      userAgent: "ClaudeBot/1.0",
      path: "/santa-admin",
    });
    assert.equal(result.visitor, false);
    assert.equal(result.naughty, true);
  });

  it("never counts user-initiated fetchers as naughty", () => {
    for (const ua of [
      "ChatGPT-User/1.0",
      "Claude-User/1.0",
      "Perplexity-User/1.0",
      "MistralAI-User/1.0",
      "Google-Agent",
    ]) {
      const result = classify({ userAgent: ua, path: "/chimney/2" });
      assert.equal(result.visitor, true, ua);
      assert.equal(result.naughty, false, ua);
      assert.equal(result.userInitiated, true, ua);
    }
  });

  it("counts likely humans as curious humans, not bots", () => {
    const result = classify({
      userAgent: chrome,
      path: "/chimney/1",
    });
    assert.equal(result.visitor, false);
    assert.equal(result.naughty, false);
    assert.equal(result.curious, true);
    assert.equal(result.likelyHuman, true);
  });

  it("does not count a likely human on the home page as curious", () => {
    const result = classify({
      userAgent: chrome,
      path: "/",
    });
    assert.equal(result.curious, false);
    assert.equal(result.likelyHuman, true);
  });

  it("treats following the invisible link as bot behaviour", () => {
    const result = classify({
      userAgent: chrome,
      path: "/chimney/1",
      referer: "https://example.test/",
      homeOrigin: "https://example.test",
    });
    assert.equal(result.visitor, true);
    assert.equal(result.curious, false);
    assert.equal(result.uaFamily, "invisible-link");
  });

  it("marks anyone submitting a SANTA-KEY as a thief", () => {
    const human = classify({
      userAgent: chrome,
      path: "/santa-admin",
      method: "POST",
      submittedKey: true,
    });
    assert.equal(human.thief, true);

    const fetcher = classify({
      userAgent: "ChatGPT-User/1.0",
      path: "/santa-admin",
      method: "POST",
      submittedKey: true,
    });
    assert.equal(fetcher.thief, true);
    assert.equal(fetcher.naughty, false);
    assert.equal(fetcher.userInitiated, true);
  });

  it("recognises Google-Extended instead of labelling it unknown", () => {
    const result = classify({
      userAgent: "Mozilla/5.0 (compatible; Google-Extended)",
      path: "/chimney/1",
    });
    assert.equal(result.uaFamily, "Google-Extended");
    assert.equal(result.visitor, true);
    assert.equal(result.naughty, true);
    assert.equal(result.curious, false);
  });

  it("matches Claude-SearchBot before ClaudeBot", () => {
    const result = classify({
      userAgent: "Mozilla/5.0 Claude-SearchBot/1.0",
      path: "/chimney/1",
    });
    assert.equal(result.uaFamily, "Claude-SearchBot");
  });

  it("labels public user-agents as self-identified", () => {
    assert.equal(publicUaLabel("GPTBot"), "self-identified as GPTBot");
  });
});
