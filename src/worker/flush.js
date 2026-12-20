import { clearPending, hasPending } from "./counter.js";

export function ensureFlushId(state, makeId) {
  if (!state.flushId) state.flushId = makeId();
  return state.flushId;
}

export function buildFlushStatements(state) {
  const statements = [
    {
      sql: "INSERT INTO applied_flushes (id, created_at) VALUES (?, ?)",
      binds: [state.flushId, new Date().toISOString()],
    },
  ];

  for (const event of state.pendingEvents) {
    statements.push({
      sql: `INSERT INTO events
        (id, timestamp, tier, ua_family, floor, visitor_hash, user_initiated, source, path, jumped, bait_title)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      binds: [
        event.id,
        event.timestamp,
        event.tier,
        event.ua_family,
        event.floor,
        event.visitor_hash,
        event.user_initiated ? 1 : 0,
        event.source,
        event.path,
        event.jumped ? 1 : 0,
        event.bait_title || null,
      ],
    });
  }

  for (const [name, delta] of Object.entries(state.pendingAgg)) {
    statements.push({
      sql: `INSERT INTO aggregates (name, value) VALUES (?, ?)
            ON CONFLICT(name) DO UPDATE SET value = value + excluded.value`,
      binds: [name, delta],
    });
  }

  if (state.aggregates.updated_at) {
    statements.push({
      sql: `INSERT INTO aggregates (name, value) VALUES ('updated_at', ?)
            ON CONFLICT(name) DO UPDATE SET value = excluded.value`,
      binds: [state.aggregates.updated_at],
    });
  }

  for (const [uaFamily, row] of Object.entries(state.pendingUa)) {
    statements.push({
      sql: `INSERT INTO ua_stats (ua_family, visits, deepest_floor) VALUES (?, ?, ?)
            ON CONFLICT(ua_family) DO UPDATE SET
              visits = visits + excluded.visits,
              deepest_floor = MAX(ua_stats.deepest_floor, excluded.deepest_floor)`,
      binds: [uaFamily, row.visits_delta, row.deepest_floor],
    });
  }

  return statements;
}

export async function flushCounter(state, d1, makeId) {
  if (!hasPending(state)) return { wrote: false, recovered: false };

  const flushId = ensureFlushId(state, makeId);
  if (await d1.hasFlush(flushId)) {
    clearPending(state);
    return { wrote: false, recovered: true };
  }

  try {
    await d1.batch(buildFlushStatements(state));
  } catch (error) {
    if (await d1.hasFlush(flushId)) {
      clearPending(state);
      return { wrote: false, recovered: true };
    }
    throw error;
  }

  clearPending(state);
  return { wrote: true, recovered: false };
}
