import { nextDeepestFloor } from "./limits.js";

export function emptyCounter() {
  return {
    aggregates: {},
    uaStats: {},
    dailyUniques: new Set(),
    newUniques: [],
    pendingEvents: [],
    pendingAgg: {},
    pendingUa: {},
    flushId: null,
  };
}

export function uniqueKey(day, visitorHash, metric) {
  return `${day}|${visitorHash}|${metric}`;
}

function bump(state, name, by = 1) {
  state.aggregates[name] = (state.aggregates[name] || 0) + by;
  state.pendingAgg[name] = (state.pendingAgg[name] || 0) + by;
}

function markUnique(state, day, visitorHash, metric) {
  const key = uniqueKey(day, visitorHash, metric);
  if (state.dailyUniques.has(key)) return false;
  state.dailyUniques.add(key);
  state.newUniques.push(key);
  bump(state, metric);
  return true;
}

export function applyEvent(state, event) {
  const day = event.timestamp.slice(0, 10);
  if (event.visitor) bump(state, "visitor");
  if (event.naughty) bump(state, "naughty");
  if (event.thief) markUnique(state, day, event.visitor_hash, "thief");
  if (event.curious) markUnique(state, day, event.visitor_hash, "curious");
  if (event.probe) markUnique(state, day, event.visitor_hash, "probe");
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
    const visitDelta = event.visitor || event.naughty ? 1 : 0;
    const visits = current.visits + visitDelta;
    const deepest = nextDeepestFloor(
      current.deepest_floor,
      event.floor,
      event.jumped,
    );
    if (visits !== current.visits || deepest !== current.deepest_floor) {
      state.uaStats[event.ua_family] = { visits, deepest_floor: deepest };
      const pending = state.pendingUa[event.ua_family] || {
        visits_delta: 0,
        deepest_floor: 0,
      };
      pending.visits_delta += visitDelta;
      pending.deepest_floor = Math.max(pending.deepest_floor, deepest);
      state.pendingUa[event.ua_family] = pending;
    }
  }

  state.pendingEvents.push(event);
  const updatedAt = Date.parse(event.timestamp);
  state.aggregates.updated_at = Number.isFinite(updatedAt)
    ? updatedAt
    : Date.now();
  return state;
}

export function familyRows(uaStats) {
  return Object.entries(uaStats || {})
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
}

export function statsFromState(state) {
  const families = familyRows(state.uaStats);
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
    probe: state.aggregates.probe || 0,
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

export function publicTrapStatus(status) {
  if (!status || status === "open") return "open";
  return "closed";
}

export function publicRecentEvent(event) {
  const family = event?.ua_family || "unknown";
  const label = String(family).startsWith("self-identified as ")
    ? String(family)
    : `self-identified as ${family}`;
  const floor = event.floor ?? null;
  let tier = event.tier || null;
  if (!tier) {
    tier = floor == null ? "opened the admin page" : "opened a floor";
  }
  return {
    time: event.timestamp || event.time,
    tier,
    ua_family: label,
    floor,
    floor_label: floor == null ? null : `deepest floor ${floor}`,
  };
}

export function publicStats(raw, source) {
  return {
    source,
    updated_at: raw.updated_at,
    trap_status: publicTrapStatus(raw.trap_status),
    reopens_at: raw.reopens_at ?? null,
    counts_complete: raw.counts_complete !== false,
    tiers: {
      visitor: { label: "Bots that fell in", count: raw.visitor },
      naughty: { label: "Ignored Santa’s rules", count: raw.naughty },
      thief: { label: "Tried to steal Santa’s key", count: raw.thief },
    },
    curious_humans: raw.curious,
    curious_humans_label: "Likely humans who opened a chimney or admin page",
    probes: raw.probe || 0,
    probes_label: "Scanner probes",
    user_initiated_thieves: raw.user_initiated_thief,
    closed_attempts: raw.closed_attempts,
    rate_limited: raw.rate_limited,
    deepest: raw.deepest.map((row) => ({
      ua_family: row.ua_family,
      floor: row.deepest_floor,
    })),
    families: (raw.families || raw.deepest || []).map((row) => ({
      ua_family: row.ua_family,
      visits: row.visits || 0,
      floor: row.deepest_floor ?? row.floor ?? 0,
    })),
  };
}

export function hasPending(state) {
  return (
    state.pendingEvents.length > 0 ||
    Object.keys(state.pendingAgg).length > 0 ||
    Object.keys(state.pendingUa).length > 0 ||
    Boolean(state.flushId)
  );
}

export function clearPending(state) {
  state.pendingEvents = [];
  state.pendingAgg = {};
  state.pendingUa = {};
  state.flushId = null;
}

export function cloneCounter(state) {
  const copy = structuredClone({
    ...state,
    dailyUniques: [...state.dailyUniques],
  });
  copy.dailyUniques = new Set(copy.dailyUniques);
  return copy;
}

export function rememberUnique(state, day, visitorHash, metric) {
  state.dailyUniques.add(uniqueKey(day, visitorHash, metric));
}
