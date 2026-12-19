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
