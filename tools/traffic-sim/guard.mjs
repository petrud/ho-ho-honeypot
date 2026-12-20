const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "::1"]);

export function hostnameOf(baseUrl) {
  return new URL(baseUrl).hostname.toLowerCase();
}

export function isLocalHostname(hostname) {
  return LOCAL_HOSTS.has(String(hostname || "").toLowerCase());
}

export function assertAllowedBaseUrl(baseUrl, { stagingHostname, allowLocalhost = false } = {}) {
  let url;
  try {
    url = new URL(baseUrl);
  } catch {
    throw new Error(`Refusing invalid base URL: ${baseUrl}`);
  }

  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new Error(`Refusing non-HTTP base URL: ${baseUrl}`);
  }

  const host = url.hostname.toLowerCase();
  const staging = String(stagingHostname || "").toLowerCase();

  if (!staging) {
    throw new Error("stagingHostname is required");
  }

  if (host.includes("hohohoneypot.site")) {
    throw new Error(`Refusing production hostname: ${host}`);
  }

  if (host.endsWith("workers.dev") && !host.includes("staging")) {
    throw new Error(`Refusing workers.dev host without staging: ${host}`);
  }

  if (isLocalHostname(host)) {
    if (!allowLocalhost) {
      throw new Error("Localhost is allowed only for the local plumbing run");
    }
    return url;
  }

  if (host !== staging) {
    throw new Error(`Refusing hostname that is not the staging host: ${host}`);
  }

  return url;
}

export function assertSameAllowedOrigin(targetUrl, allowedOrigin) {
  const url = targetUrl instanceof URL ? targetUrl : new URL(targetUrl);
  if (url.origin !== allowedOrigin) {
    throw new Error(`Refusing off-origin URL: ${url.href}`);
  }
  return url;
}
