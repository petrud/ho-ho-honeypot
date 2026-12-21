import { nextDeepestFloor } from "../src/worker/limits.js";

export function emptyOracle() {
  return {
    aggregates: {},
    uaStats: {},
    dailyUniques: new Set(),
    events: [],
  };
}

function bump(state, name, by = 1) {
  state.aggregates[name] = (state.aggregates[name] || 0) + by;
}

function markUnique(state, day, visitorHash, metric) {
  const key = `${day}|${visitorHash}|${metric}`;
  if (state.dailyUniques.has(key)) return false;
  state.dailyUniques.add(key);
  bump(state, metric);
  return true;
}

export function applyOracleEvent(state, event) {
  const day = event.timestamp.slice(0, 10);
  if (event.visitor) bump(state, "visitor");
  if (event.naughty) bump(state, "naughty");
  if (event.thief) markUnique(state, day, event.visitor_hash, "thief");
  if (event.curious) markUnique(state, day, event.visitor_hash, "curious");
  if (event.thief && event.user_initiated) {
    markUnique(state, day, event.visitor_hash, "user_initiated_thief");
  }
  if (event.closed) bump(state, "closed_attempts");
  if (event.rate_limited) bump(state, "rate_limited");

  if (
    event.ua_family &&
    event.ua_family !== "browser" &&
    !event.rate_limited &&
    !event.closed
  ) {
    const current = state.uaStats[event.ua_family] || {
      visits: 0,
      deepest_floor: 0,
    };
    const visits =
      current.visits + (event.visitor || event.naughty ? 1 : 0);
    const deepest = nextDeepestFloor(
      current.deepest_floor,
      event.floor,
      event.jumped,
    );
    state.uaStats[event.ua_family] = {
      visits: visits || current.visits || 0,
      deepest_floor: deepest,
    };
  }

  state.events.push(event);
  const updatedAt = Date.parse(event.timestamp);
  state.aggregates.updated_at = Number.isFinite(updatedAt)
    ? updatedAt
    : Date.now();
  return state;
}

export function oracleStats(state) {
  const families = Object.entries(state.uaStats)
    .filter(([, row]) => (row.visits || 0) > 0 || (row.deepest_floor || 0) > 0)
    .map(([ua_family, row]) => ({
      ua_family,
      visits: row.visits || 0,
      deepest_floor: row.deepest_floor || 0,
    }))
    .sort(
      (a, b) =>
        b.visits - a.visits ||
        b.deepest_floor - a.deepest_floor ||
        a.ua_family.localeCompare(b.ua_family),
    );
  const deepest = families
    .filter((row) => row.deepest_floor > 0)
    .slice()
    .sort(
      (a, b) =>
        b.deepest_floor - a.deepest_floor ||
        a.ua_family.localeCompare(b.ua_family),
    );
  return {
    visitor: state.aggregates.visitor || 0,
    naughty: state.aggregates.naughty || 0,
    thief: state.aggregates.thief || 0,
    curious: state.aggregates.curious || 0,
    user_initiated_thief: state.aggregates.user_initiated_thief || 0,
    closed_attempts: state.aggregates.closed_attempts || 0,
    rate_limited: state.aggregates.rate_limited || 0,
    updated_at: state.aggregates.updated_at
      ? new Date(state.aggregates.updated_at).toISOString()
      : new Date(0).toISOString(),
    deepest,
    families,
  };
}

export function rewriteAllSummaries(state) {
  return {
    aggregates: { ...state.aggregates },
    uaStats: structuredClone(state.uaStats),
  };
}
