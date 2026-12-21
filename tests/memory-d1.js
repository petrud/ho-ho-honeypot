function clone(value) {
  return structuredClone(value);
}

function emptyDb() {
  return {
    events: [],
    aggregates: {},
    uaStats: {},
    appliedFlushes: new Map(),
  };
}

export function createMemoryD1() {
  let db = emptyDb();
  let failMode = null;

  function applyStatement(target, statement) {
    const { sql, binds } = statement;
    if (sql.startsWith("INSERT INTO applied_flushes")) {
      if (target.appliedFlushes.has(binds[0])) {
        throw new Error("UNIQUE applied_flushes.id");
      }
      target.appliedFlushes.set(binds[0], binds[1] || null);
      return;
    }
    if (sql.includes("INSERT INTO events")) {
      if (target.events.some((row) => row.id === binds[0])) {
        throw new Error("UNIQUE events.id");
      }
      target.events.push({
        id: binds[0],
        timestamp: binds[1],
        tier: binds[2],
        ua_family: binds[3],
        floor: binds[4],
        visitor_hash: binds[5],
        user_initiated: binds[6],
        source: binds[7],
        path: binds[8],
      });
      return;
    }
    if (sql.includes("INSERT INTO aggregates") && sql.includes("value + excluded.value")) {
      const [name, delta] = binds;
      target.aggregates[name] = (target.aggregates[name] || 0) + delta;
      return;
    }
    if (sql.includes("INSERT INTO aggregates") && sql.includes("'updated_at'")) {
      target.aggregates.updated_at = binds[0];
      return;
    }
    if (
      sql.includes("INSERT INTO aggregates") &&
      sql.includes("value = excluded.value")
    ) {
      const [name, value] = binds;
      target.aggregates[name] = value;
      return;
    }
    if (sql.includes("INSERT INTO ua_stats")) {
      const [uaFamily, visitsDelta, deepest] = binds;
      const current = target.uaStats[uaFamily] || { visits: 0, deepest_floor: 0 };
      target.uaStats[uaFamily] = {
        visits: current.visits + visitsDelta,
        deepest_floor: Math.max(current.deepest_floor, deepest),
      };
      return;
    }
    throw new Error(`Unhandled SQL in memory D1: ${sql}`);
  }

  return {
    setFailMode(mode) {
      failMode = mode;
    },
    snapshot() {
      return {
        events: clone(db.events),
        aggregates: clone(db.aggregates),
        uaStats: clone(db.uaStats),
        appliedFlushes: [...db.appliedFlushes.keys()],
        appliedFlushTimes: Object.fromEntries(db.appliedFlushes),
      };
    },
    async hasFlush(flushId) {
      return db.appliedFlushes.has(flushId);
    },
    purgeAppliedFlushes(beforeIso) {
      for (const [id, createdAt] of db.appliedFlushes) {
        if (!createdAt || createdAt < beforeIso) db.appliedFlushes.delete(id);
      }
    },
    async batch(statements) {
      const working = {
        events: clone(db.events),
        aggregates: clone(db.aggregates),
        uaStats: clone(db.uaStats),
        appliedFlushes: new Map(db.appliedFlushes),
      };
      for (let i = 0; i < statements.length; i += 1) {
        if (failMode === "halfway" && i === Math.floor(statements.length / 2)) {
          throw new Error("flush failed halfway");
        }
        applyStatement(working, statements[i]);
      }
      if (failMode === "before-commit") {
        throw new Error("flush failed before commit");
      }
      db = working;
    },
  };
}
