const encoder = new TextEncoder();

async function hmacSha256(secret, message) {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign(
    "HMAC",
    key,
    encoder.encode(message),
  );
  return [...new Uint8Array(signature)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export async function dailySalt(masterSalt, day) {
  return hmacSha256(masterSalt, `salt:${day}`);
}

export async function visitorHash(ip, masterSalt, day) {
  const salt = await dailySalt(masterSalt, day);
  return hmacSha256(salt, `ip:${ip}`);
}

export async function visitorKey(masterSalt, hash) {
  const digest = await hmacSha256(masterSalt, `key:${hash}`);
  return `SANTA-KEY-${digest.slice(0, 16).toUpperCase()}`;
}

export function clientIp(request) {
  return (
    request.headers.get("CF-Connecting-IP") ||
    request.headers.get("X-Forwarded-For")?.split(",")[0]?.trim() ||
    "0.0.0.0"
  );
}

const TEST_VISITOR_RE = /^[A-Za-z0-9._-]{1,64}$/;

export function stagingTestIdentityEnabled(request, env) {
  if (!env || env.SOURCE !== "lab") return false;
  try {
    return new URL(request.url).hostname.toLowerCase().includes("staging");
  } catch {
    return false;
  }
}

export function testVisitorId(request) {
  const raw = request.headers.get("X-Test-Visitor");
  if (!raw) return null;
  const id = raw.trim();
  if (!TEST_VISITOR_RE.test(id)) return null;
  return id;
}

export function visitorIdentity(request, env) {
  if (stagingTestIdentityEnabled(request, env)) {
    const id = testVisitorId(request);
    if (id) return `test:${id}`;
  }
  return clientIp(request);
}
