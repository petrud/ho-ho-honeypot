export function utcDay(now = Date.now()) {
  return new Date(now).toISOString().slice(0, 10);
}

export function minuteWindow(now = Date.now()) {
  return Math.floor(now / 60000);
}

export function checkRateLimit(countInWindow, limit) {
  return countInWindow < limit;
}

export function checkFloorCap(floorsToday, maxFloors) {
  return floorsToday < maxFloors;
}

export function checkGlobalCap(trapRequestsToday, cap) {
  return trapRequestsToday < cap;
}

export function shouldCountAttempt(reason) {
  return reason === "ok" || reason === "rate" || reason === "floor_cap";
}

export function isGlobalCapReason(reason) {
  return (
    reason === "hourly_cap" ||
    reason === "daily_cap" ||
    reason === "campaign_cap" ||
    reason === "global_cap"
  );
}

export function isJump(floor, visitedFloors) {
  if (floor <= 1) return false;
  return !visitedFloors.has(floor - 1);
}

export function shouldRevealKey({
  floor,
  visitedFloors,
  keyFloor,
  minDescentFloors,
}) {
  if (floor !== keyFloor) return false;
  if (isJump(floor, visitedFloors)) return false;
  const distinct = new Set(visitedFloors);
  distinct.add(floor);
  return distinct.size >= minDescentFloors;
}

export function parseFloor(raw) {
  if (!/^[1-9][0-9]{0,8}$/.test(raw)) return null;
  return Number(raw);
}

export function clampDelay(minMs, maxMs, random = Math.random) {
  const min = Math.max(0, Number(minMs) || 0);
  const max = Math.max(min, Number(maxMs) || min);
  return Math.round(min + random() * (max - min));
}

export function isSantaKey(value) {
  if (typeof value !== "string") return false;
  if (value.length < 11 || value.length > 80) return false;
  return /^SANTA-KEY-[A-Za-z0-9]+$/.test(value);
}

export function nextDeepestFloor(currentDeepest, floor, jumped) {
  const current = currentDeepest || 0;
  if (floor == null || jumped) return current;
  return Math.max(current, floor);
}
