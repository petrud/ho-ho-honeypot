import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  BROWSER_UA,
  FETCHER_TOKEN,
  loadBotList,
  visitorBehaviour,
  visitorLabel,
  visitorProfile,
} from "../agents.mjs";

describe("visitor agents", () => {
  it("loads crawler names from the bot list config", async () => {
    const { crawlers, fetcher } = await loadBotList();
    assert.equal(fetcher, "ChatGPT-User");
    assert.equal(crawlers.includes("GPTBot"), true);
    assert.equal(crawlers.includes("ClaudeBot"), true);
    assert.equal(crawlers.includes("PerplexityBot"), true);
  });

  it("rotates crawlers, one fetcher, and one browser in a wave of 10", async () => {
    const { crawlers } = await loadBotList();
    const profiles = Array.from({ length: 10 }, (_, index) =>
      visitorProfile(index, 10, crawlers),
    );
    assert.equal(profiles[8].name, FETCHER_TOKEN);
    assert.equal(profiles[8].userAgent.includes("ChatGPT-User"), true);
    assert.equal(profiles[9].name, "browser");
    assert.equal(profiles[9].userAgent, BROWSER_UA);
    assert.equal(profiles[0].userAgent.includes("GPTBot"), true);
    assert.equal(profiles[1].userAgent.includes("OAI-SearchBot"), true);
  });

  it("keeps the bot name in the visitor label", async () => {
    const { crawlers } = await loadBotList();
    const profile = visitorProfile(0, 10, crawlers);
    const label = visitorLabel(1, 0, profile, visitorBehaviour(0));
    assert.equal(label.includes("GPTBot"), true);
    assert.equal(label.includes("obey"), true);
  });

  it("cycles obey, descend, admin, browser-trap, and thief behaviours", () => {
    assert.deepEqual(
      [0, 1, 2, 3, 4, 5].map((index) => visitorBehaviour(index)),
      ["obey", "descend", "admin", "browser-trap", "thief", "obey"],
    );
  });
});
