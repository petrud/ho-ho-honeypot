import { DatabaseSync } from "node:sqlite";
import { createMemoryD1 } from "./memory-d1.js";

function cursorFromRows(rows, rowsWritten = 0) {
  const copy = rows.map((row) => ({ ...row }));
  return {
    rowsWritten,
    rowsRead: copy.length,
    toArray() {
      return copy;
    },
  };
}

export function createSqlStorage() {
  const db = new DatabaseSync(":memory:");
  return {
    db,
    exec(query, ...binds) {
      const sql = String(query).trim();
      if (sql.includes(";") && !sql.startsWith("CREATE TABLE")) {
        db.exec(sql);
        return cursorFromRows([]);
      }
      if (/^(CREATE|ALTER|DROP)\b/i.test(sql) && sql.includes(";")) {
        db.exec(sql);
        return cursorFromRows([]);
      }
      const statement = db.prepare(sql);
      if (/^(SELECT|PRAGMA)\b/i.test(sql)) {
        const rows = statement.all(...binds);
        return cursorFromRows(rows, 0);
      }
      const info = statement.run(...binds);
      return cursorFromRows([], Number(info.changes) || 0);
    },
  };
}

export function createAlarmStorage() {
  let alarm = null;
  return {
    sql: null,
    async getAlarm() {
      return alarm;
    },
    async setAlarm(when) {
      alarm = when;
    },
    async deleteAlarm() {
      alarm = null;
    },
    alarmTime() {
      return alarm;
    },
  };
}

export function createD1Binding(memory, hooks = {}) {
  function prepare(sql) {
    const binds = [];
    const statement = {
      bind(...values) {
        binds.push(...values);
        return statement;
      },
      async all() {
        if (sql.includes("FROM applied_flushes")) {
          const found = await memory.hasFlush(binds[0]);
          return {
            results: found ? [{ id: binds[0] }] : [],
            meta: { rows_written: 0, rows_read: found ? 1 : 0 },
          };
        }
        if (sql.includes("FROM aggregates")) {
          const snap = memory.snapshot();
          return {
            results: Object.entries(snap.aggregates).map(([name, value]) => ({
              name,
              value,
            })),
            meta: { rows_written: 0, rows_read: Object.keys(snap.aggregates).length },
          };
        }
        if (sql.includes("FROM ua_stats")) {
          const snap = memory.snapshot();
          return {
            results: Object.entries(snap.uaStats).map(([ua_family, row]) => ({
              ua_family,
              visits: row.visits,
              deepest_floor: row.deepest_floor,
            })),
            meta: { rows_written: 0, rows_read: Object.keys(snap.uaStats).length },
          };
        }
        if (sql.includes("FROM events")) {
          const source = binds[0];
          let rows = memory
            .snapshot()
            .events.filter((row) => !source || row.source === source)
            .sort((a, b) => String(b.timestamp).localeCompare(String(a.timestamp)));
          if (sql.includes("LIMIT 20")) {
            rows = rows.slice(0, 20).map((row) => ({
              timestamp: row.timestamp,
              tier: row.tier,
              ua_family: row.ua_family,
              floor: row.floor,
              source: row.source,
            }));
          } else {
            rows = rows.map((row) => ({
              path: row.path,
              ua_family: row.ua_family,
              floor: row.floor,
              user_initiated: row.user_initiated,
              source: row.source,
            }));
          }
          return {
            results: rows,
            meta: { rows_written: 0, rows_read: rows.length },
          };
        }
        return { results: [], meta: { rows_written: 0, rows_read: 0 } };
      },
      async first() {
        const result = await statement.all();
        return result.results[0] || null;
      },
      async run() {
        if (sql.startsWith("DELETE FROM events") || sql.startsWith("DELETE FROM applied_flushes")) {
          return { meta: { rows_written: 0, rows_read: 0 } };
        }
        if (
          sql.includes("INSERT INTO aggregates") &&
          sql.includes("value = excluded.value")
        ) {
          await memory.batch([{ sql, binds: [...binds] }]);
          return { meta: { rows_written: 1, rows_read: 0 } };
        }
        throw new Error(`Unhandled D1 run: ${sql}`);
      },
    };
    return statement;
  }

  return {
    memory,
    prepare,
    async batch(statements) {
      if (hooks.beforeBatch) await hooks.beforeBatch(statements);
      const mapped = statements.map((statement) => ({
        sql: statement.sql || statement._sql,
        binds: statement.binds || statement._binds || [],
      }));
      // Cloudflare D1 prepared statements keep SQL internally; our prepare()
      // returns a thin object, so TrapState maps sql/binds itself.
      const payload = statements.map((statement) => {
        if (statement.sql && statement.binds) return statement;
        return statement;
      });
      await memory.batch(
        payload.map((statement) => ({
          sql: statement._sql || statement.sql,
          binds: statement._binds || statement.binds || [],
        })),
      );
      if (hooks.afterBatch) await hooks.afterBatch(statements);
      return payload.map(() => ({
        success: true,
        meta: { rows_written: 1, rows_read: 0 },
      }));
    },
  };
}

export function wrapPreparedStatements(db) {
  const originalPrepare = db.prepare.bind(db);
  db.prepare = (sql) => {
    const statement = originalPrepare(sql);
    statement.sql = sql;
    const originalBind = statement.bind.bind(statement);
    statement.bind = (...binds) => {
      const bound = originalBind(...binds);
      bound.sql = sql;
      bound.binds = binds;
      bound._sql = sql;
      bound._binds = binds;
      return bound;
    };
    return statement;
  };
  return db;
}

export async function createTrapHarness({ hooks, env } = {}) {
  const { TrapState } = await import("../src/worker/trap-state.js");
  const sql = createSqlStorage();
  const alarms = createAlarmStorage();
  alarms.sql = sql;
  alarms.transactionSync = (fn) => {
    sql.db.exec("BEGIN");
    try {
      const result = fn();
      sql.db.exec("COMMIT");
      return result;
    } catch (error) {
      sql.db.exec("ROLLBACK");
      throw error;
    }
  };
  const memory = createMemoryD1();
  const db = wrapPreparedStatements(createD1Binding(memory, hooks));
  const ctx = {
    storage: alarms,
    blockConcurrencyWhile: async (fn) => fn(),
  };
  const trap = new TrapState(ctx, { DB: db, SOURCE: "lab", ...env });
  await trap.ready;
  return { trap, sql, alarms, memory, db, TrapState, ctx };
}

export async function restartTrap(harness) {
  const trap = new harness.TrapState(harness.ctx, {
    DB: harness.db,
    SOURCE: harness.trap?.env?.SOURCE || "lab",
  });
  await trap.ready;
  harness.trap = trap;
  return trap;
}

export function makeEvent(overrides) {
  return {
    id: overrides.id,
    timestamp: overrides.timestamp || "2026-12-19T10:00:00.000Z",
    tier: overrides.tier || "naughty",
    ua_family: overrides.ua_family || "GPTBot",
    floor: overrides.floor ?? 1,
    visitor_hash: overrides.visitor_hash || "hash-a",
    user_initiated: Boolean(overrides.user_initiated),
    source: "lab",
    path: overrides.path || `/chimney/${overrides.floor ?? 1}`,
    jumped: Boolean(overrides.jumped),
    visitor: Boolean(overrides.visitor),
    naughty: Boolean(overrides.naughty),
    thief: Boolean(overrides.thief),
    curious: Boolean(overrides.curious),
    closed: Boolean(overrides.closed),
    rate_limited: Boolean(overrides.rate_limited),
  };
}

export function pendingCount(sql) {
  return sql.exec("SELECT COUNT(*) AS n FROM pending_events").toArray()[0].n;
}
