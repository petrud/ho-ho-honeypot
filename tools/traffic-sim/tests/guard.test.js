import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { assertAllowedBaseUrl, assertSameAllowedOrigin } from "../guard.mjs";

const staging = "down-the-chimney-staging.petter-rudwall.workers.dev";

describe("host guard", () => {
  it("allows the configured staging hostname", () => {
    const url = assertAllowedBaseUrl(`https://${staging}`, { stagingHostname: staging });
    assert.equal(url.hostname, staging);
  });

  it("allows localhost only when the local plumbing flag is set", () => {
    const url = assertAllowedBaseUrl("http://127.0.0.1:8787", {
      stagingHostname: staging,
      allowLocalhost: true,
    });
    assert.equal(url.hostname, "127.0.0.1");
    assert.throws(
      () =>
        assertAllowedBaseUrl("http://localhost:8787", {
          stagingHostname: staging,
          allowLocalhost: false,
        }),
      /local plumbing/,
    );
  });

  it("refuses any hostname containing hohohoneypot.site", () => {
    assert.throws(
      () =>
        assertAllowedBaseUrl("https://www.hohohoneypot.site", {
          stagingHostname: staging,
        }),
      /production hostname/,
    );
    assert.throws(
      () =>
        assertAllowedBaseUrl("https://staging.hohohoneypot.site", {
          stagingHostname: "staging.hohohoneypot.site",
        }),
      /production hostname/,
    );
  });

  it("refuses workers.dev hosts without staging in the name", () => {
    assert.throws(
      () =>
        assertAllowedBaseUrl("https://down-the-chimney.petter-rudwall.workers.dev", {
          stagingHostname: staging,
        }),
      /without staging/,
    );
  });

  it("refuses a hostname that is not the staging host", () => {
    assert.throws(
      () =>
        assertAllowedBaseUrl("https://example.com", {
          stagingHostname: staging,
        }),
      /not the staging host/,
    );
  });

  it("refuses off-origin redirects", () => {
    assert.throws(
      () => assertSameAllowedOrigin("https://evil.example/chimney/1", `https://${staging}`),
      /off-origin/,
    );
  });
});
