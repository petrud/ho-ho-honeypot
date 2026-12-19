import { DurableObject } from "cloudflare:workers";
import {
  applyEvent,
  emptyCounter,
  hasPending,
  rememberUnique,
  statsFromState,
} from "./counter.js";
import { flushCounter } from "./flush.js";
import { evaluateCaps, utcHour } from "./caps.js";

export const FLUSH_AFTER = 8;
export const FLUSH_MS = 2000;

function rows(cursor) {
  return cursor.toArray();
}

export class TrapState extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.ready = ctx.blockConcurrencyWhile(async () => {
      this.ctx.storage.sql.exec(`
        CREATE TABLE IF NOT EXISTS rate (
          visitor_hash TEXT NOT NULL,
          minute INTEGER NOT NULL,
          count INTEGER NOT NULL,
          PRIMARY KEY (visitor_hash, minute)
        );
        CREATE TABLE IF NOT EXISTS visitor_day (
          visitor_hash TEXT NOT NULL,
          day TEXT NOT NULL,
          floors TEXT NOT NULL,
          floor_count INTEGER NOT NULL,
          PRIMARY KEY (visitor_hash, day)
        );
        CREATE TABLE IF NOT EXISTS global_day (
          day TEXT PRIMARY KEY,
          trap_requests INTEGER NOT NULL
        );
        CREATE TABLE IF NOT EXISTS global_hour (
          hour TEXT PRIMARY KEY,
          trap_requests INTEGER NOT NULL
        );
        CREATE TABLE IF NOT EXISTS campaign (
          id INTEGER PRIMARY KEY CHECK (id = 1),
          trap_requests INTEGER NOT NULL
        );
        CREATE TABLE IF NOT EXISTS closed_hour (
          hour TEXT PRIMARY KEY,
          attempts INTEGER NOT NULL
        );
        CREATE TABLE IF NOT EXISTS aggregates (
          name TEXT PRIMARY KEY,
          value INTEGER NOT NULL
        );
        CREATE TABLE IF NOT EXISTS ua_stats (
          ua_family TEXT PRIMARY KEY,
          visits INTEGER NOT NULL DEFAULT 0,
          deepest_floor INTEGER NOT NULL DEFAULT 0
        );
        CREATE TABLE IF NOT EXISTS daily_uniques (
          day TEXT NOT NULL,
          visitor_hash TEXT NOT NULL,
          metric TEXT NOT NULL,
          PRIMARY KEY (day, visitor_hash, metric)
        );
        CREATE TABLE IF NOT EXISTS pending_events (
          seq INTEGER PRIMARY KEY AUTOINCREMENT,
          payload TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS pending_agg (
          name TEXT PRIMARY KEY,
          delta INTEGER NOT NULL
        );
        CREATE TABLE IF NOT EXISTS pending_ua (
          ua_family TEXT PRIMARY KEY,
          visits_delta INTEGER NOT NULL,
          deepest_floor INTEGER NOT NULL
        );
        CREATE TABLE IF NOT EXISTS flush_meta (
          id INTEGER PRIMARY KEY CHECK (id = 1),
          flush_id TEXT
        );
      `);
      await this.loadAggregatesFromD1();
    });
  }

  async loadAggregatesFromD1() {
    const existing = rows(
      this.ctx.storage.sql.exec("SELECT name FROM aggregates LIMIT 1"),
    );
    if (existing.length) return;
    try {
      const agg = await this.env.DB.prepare(
        "SELECT name, value FROM aggregates",
      ).all();
      for (const row of agg.results || []) {
        this.ctx.storage.sql.exec(
          "INSERT OR REPLACE INTO aggregates (name, value) VALUES (?, ?)",
          row.name,
          row.value,
        );
      }
      const ua = await this.env.DB.prepare(
        "SELECT ua_family, visits, deepest_floor FROM ua_stats",
      ).all();
      for (const row of ua.results || []) {
        this.ctx.storage.sql.exec(
          "INSERT OR REPLACE INTO ua_stats (ua_family, visits, deepest_floor) VALUES (?, ?, ?)",
          row.ua_family,
          row.visits,
          row.deepest_floor,
        );
      }
    } catch {
      // D1 may be empty on first local start.
    }
  }

  loadCounter() {
    const state = emptyCounter();
    for (const row of rows(
      this.ctx.storage.sql.exec("SELECT name, value FROM aggregates"),
    )) {
      state.aggregates[row.name] = row.value;
    }
    for (const row of rows(
      this.ctx.storage.sql.exec(
        "SELECT ua_family, visits, deepest_floor FROM ua_stats",
      ),
    )) {
      state.uaStats[row.ua_family] = {
        visits: row.visits,
        deepest_floor: row.deepest_floor,
      };
    }
    state.dailyUniques = new Set();
    state.newUniques = [];
    state.pendingEvents = rows(
      this.ctx.storage.sql.exec(
        "SELECT payload FROM pending_events ORDER BY seq ASC",
      ),
    ).map((row) => JSON.parse(row.payload));
    for (const row of rows(
      this.ctx.storage.sql.exec("SELECT name, delta FROM pending_agg"),
    )) {
      state.pendingAgg[row.name] = row.delta;
    }
    for (const row of rows(
      this.ctx.storage.sql.exec(
        "SELECT ua_family, visits_delta, deepest_floor FROM pending_ua",
      ),
    )) {
      state.pendingUa[row.ua_family] = {
        visits_delta: row.visits_delta,
        deepest_floor: row.deepest_floor,
      };
    }
    const meta = rows(
      this.ctx.storage.sql.exec("SELECT flush_id FROM flush_meta WHERE id = 1"),
    )[0];
    state.flushId = meta?.flush_id || null;
    return state;
  }

  saveCounter(state) {
    for (const [name, value] of Object.entries(state.aggregates)) {
      this.ctx.storage.sql.exec(
        `INSERT INTO aggregates (name, value) VALUES (?, ?)
         ON CONFLICT(name) DO UPDATE SET value = excluded.value`,
        name,
        value,
      );
    }
    for (const [uaFamily, row] of Object.entries(state.uaStats)) {
      this.ctx.storage.sql.exec(
        `INSERT INTO ua_stats (ua_family, visits, deepest_floor) VALUES (?, ?, ?)
         ON CONFLICT(ua_family) DO UPDATE SET
           visits = excluded.visits,
           deepest_floor = excluded.deepest_floor`,
        uaFamily,
        row.visits,
        row.deepest_floor,
      );
    }
    for (const key of state.newUniques) {
      const [day, visitorHash, metric] = key.split("|");
      this.ctx.storage.sql.exec(
        `INSERT OR IGNORE INTO daily_uniques (day, visitor_hash, metric)
         VALUES (?, ?, ?)`,
        day,
        visitorHash,
        metric,
      );
    }
    state.newUniques = [];

    const pendingCount = rows(
      this.ctx.storage.sql.exec("SELECT COUNT(*) AS n FROM pending_events"),
    )[0]?.n;
    if (state.pendingEvents.length === 0) {
      this.ctx.storage.sql.exec("DELETE FROM pending_events");
      this.ctx.storage.sql.exec("DELETE FROM pending_agg");
      this.ctx.storage.sql.exec("DELETE FROM pending_ua");
    } else if (pendingCount === 0) {
      for (const event of state.pendingEvents) {
        this.ctx.storage.sql.exec(
          "INSERT INTO pending_events (payload) VALUES (?)",
          JSON.stringify(event),
        );
      }
    } else if (state.pendingEvents.length > pendingCount) {
      const fresh = state.pendingEvents.slice(pendingCount);
      for (const event of fresh) {
        this.ctx.storage.sql.exec(
          "INSERT INTO pending_events (payload) VALUES (?)",
          JSON.stringify(event),
        );
      }
    }

    if (state.pendingEvents.length > 0) {
      this.ctx.storage.sql.exec("DELETE FROM pending_agg");
      for (const [name, delta] of Object.entries(state.pendingAgg)) {
        this.ctx.storage.sql.exec(
          "INSERT INTO pending_agg (name, delta) VALUES (?, ?)",
          name,
          delta,
        );
      }
      this.ctx.storage.sql.exec("DELETE FROM pending_ua");
      for (const [uaFamily, row] of Object.entries(state.pendingUa)) {
        this.ctx.storage.sql.exec(
          "INSERT INTO pending_ua (ua_family, visits_delta, deepest_floor) VALUES (?, ?, ?)",
          uaFamily,
          row.visits_delta,
          row.deepest_floor,
        );
      }
    }

    this.ctx.storage.sql.exec("DELETE FROM flush_meta");
    if (state.flushId) {
      this.ctx.storage.sql.exec(
        "INSERT INTO flush_meta (id, flush_id) VALUES (1, ?)",
        state.flushId,
      );
    }
  }

  d1Adapter() {
    return {
      hasFlush: async (flushId) => {
        try {
          const row = await this.env.DB.prepare(
            "SELECT id FROM applied_flushes WHERE id = ?",
          )
            .bind(flushId)
            .first();
          return Boolean(row);
        } catch {
          return false;
        }
      },
      batch: async (statements) => {
        await this.env.DB.batch(
          statements.map((statement) =>
            this.env.DB.prepare(statement.sql).bind(...statement.binds),
          ),
        );
      },
    };
  }

  readCapCounts(day, hour) {
    const dailyCount =
      rows(
        this.ctx.storage.sql.exec(
          "SELECT trap_requests FROM global_day WHERE day = ?",
          day,
        ),
      )[0]?.trap_requests || 0;
    const hourlyCount =
      rows(
        this.ctx.storage.sql.exec(
          "SELECT trap_requests FROM global_hour WHERE hour = ?",
          hour,
        ),
      )[0]?.trap_requests || 0;
    const campaignCount =
      rows(
        this.ctx.storage.sql.exec(
          "SELECT trap_requests FROM campaign WHERE id = 1",
        ),
      )[0]?.trap_requests || 0;
    return { dailyCount, hourlyCount, campaignCount };
  }

  persistClosedHour(hour) {
    const existing = rows(
      this.ctx.storage.sql.exec(
        "SELECT hour FROM closed_hour WHERE hour = ?",
        hour,
      ),
    )[0];
    if (existing) return false;
    this.ctx.storage.sql.exec(
      "INSERT INTO closed_hour (hour, attempts) VALUES (?, 1)",
      hour,
    );
    return true;
  }

  incrementCountedRequest(day, hour) {
    this.ctx.storage.sql.exec(
      `INSERT INTO global_day (day, trap_requests) VALUES (?, 1)
       ON CONFLICT(day) DO UPDATE SET trap_requests = trap_requests + 1`,
      day,
    );
    this.ctx.storage.sql.exec(
      `INSERT INTO global_hour (hour, trap_requests) VALUES (?, 1)
       ON CONFLICT(hour) DO UPDATE SET trap_requests = trap_requests + 1`,
      hour,
    );
    this.ctx.storage.sql.exec(
      `INSERT INTO campaign (id, trap_requests) VALUES (1, 1)
       ON CONFLICT(id) DO UPDATE SET trap_requests = trap_requests + 1`,
    );
  }

  async checkCaps(input) {
    await this.ready;
    const hour = input.hour || utcHour();
    const counts = this.readCapCounts(input.day, hour);
    const decision = evaluateCaps({
      ...counts,
      hourlyCap: input.hourlyCap,
      dailyCap: input.dailyCap,
      campaignCap: input.campaignCap,
      now: input.now || Date.now(),
    });
    if (!decision.ok) this.persistClosedHour(hour);
    return { ...decision, ...counts, wroteClosedHour: !decision.ok };
  }

  async admit(input) {
    await this.ready;
    const {
      visitorHash,
      day,
      minute,
      floor,
      rateLimit,
      maxFloors,
      dailyCap,
      hourlyCap,
      campaignCap,
    } = input;
    const hour = input.hour || utcHour();
    const cap = evaluateCaps({
      ...this.readCapCounts(day, hour),
      hourlyCap,
      dailyCap,
      campaignCap,
    });
    if (!cap.ok) {
      this.persistClosedHour(hour);
      return {
        ok: false,
        reason: cap.status,
        reopens_at: cap.reopens_at,
        visitedFloors: [],
        jumped: false,
      };
    }

    const rateRow = rows(
      this.ctx.storage.sql.exec(
        "SELECT count FROM rate WHERE visitor_hash = ? AND minute = ?",
        visitorHash,
        minute,
      ),
    )[0];
    const rateCount = rateRow?.count || 0;
    if (rateCount >= rateLimit) {
      this.incrementCountedRequest(day, hour);
      return { ok: false, reason: "rate", visitedFloors: [], jumped: false };
    }

    this.ctx.storage.sql.exec(
      `INSERT INTO rate (visitor_hash, minute, count) VALUES (?, ?, 1)
       ON CONFLICT(visitor_hash, minute) DO UPDATE SET count = count + 1`,
      visitorHash,
      minute,
    );
    this.incrementCountedRequest(day, hour);

    let visited = new Set();
    let floorCount = 0;
    if (floor != null) {
      const dayRow = rows(
        this.ctx.storage.sql.exec(
          "SELECT floors, floor_count FROM visitor_day WHERE visitor_hash = ? AND day = ?",
          visitorHash,
          day,
        ),
      )[0];
      visited = new Set(dayRow ? JSON.parse(dayRow.floors) : []);
      floorCount = dayRow?.floor_count || 0;
      if (floorCount >= maxFloors) {
        return {
          ok: false,
          reason: "floor_cap",
          visitedFloors: [...visited],
          jumped: floor > 1 && !visited.has(floor - 1),
          floorsToday: floorCount,
        };
      }
    }

    const jumped = floor != null && floor > 1 && !visited.has(floor - 1);
    if (floor != null) {
      visited.add(floor);
      floorCount += 1;
      this.ctx.storage.sql.exec(
        `INSERT INTO visitor_day (visitor_hash, day, floors, floor_count)
         VALUES (?, ?, ?, ?)
         ON CONFLICT(visitor_hash, day) DO UPDATE SET floors = excluded.floors, floor_count = excluded.floor_count`,
        visitorHash,
        day,
        JSON.stringify([...visited]),
        floorCount,
      );
    }

    return {
      ok: true,
      reason: "ok",
      visitedFloors: [...visited],
      jumped,
      floorsToday: floorCount,
    };
  }

  rememberSeenUniques(state, event) {
    const day = event.timestamp.slice(0, 10);
    const metrics = [];
    if (event.visitor) metrics.push("visitor");
    if (event.naughty) metrics.push("naughty");
    if (event.thief) metrics.push("thief");
    if (event.curious) metrics.push("curious");
    if (event.thief && event.user_initiated) metrics.push("user_initiated_thief");
    for (const metric of metrics) {
      const row = rows(
        this.ctx.storage.sql.exec(
          `SELECT metric FROM daily_uniques
           WHERE day = ? AND visitor_hash = ? AND metric = ?`,
          day,
          event.visitor_hash,
          metric,
        ),
      )[0];
      if (row) rememberUnique(state, day, event.visitor_hash, metric);
    }
  }

  async record(event) {
    await this.ready;
    const state = this.loadCounter();
    this.rememberSeenUniques(state, event);
    applyEvent(state, event);
    this.saveCounter(state);

    if (state.pendingEvents.length >= FLUSH_AFTER) {
      await this.flush();
    } else {
      const alarm = await this.ctx.storage.getAlarm();
      if (!alarm) await this.ctx.storage.setAlarm(Date.now() + FLUSH_MS);
    }
  }

  async flush() {
    await this.ready;
    const state = this.loadCounter();
    if (!hasPending(state)) return;
    this.saveCounter({ ...state, flushId: state.flushId || crypto.randomUUID() });
    const locked = this.loadCounter();
    await flushCounter(locked, this.d1Adapter(), () => crypto.randomUUID());
    this.saveCounter(locked);
    if (!hasPending(locked)) await this.ctx.storage.deleteAlarm();
  }

  async alarm() {
    await this.flush();
  }

  async stats(input = {}) {
    await this.ready;
    await this.flush();
    const now = input.now || Date.now();
    const day = input.day || new Date(now).toISOString().slice(0, 10);
    const hour = input.hour || utcHour(now);
    const status = evaluateCaps({
      ...this.readCapCounts(day, hour),
      hourlyCap: input.hourlyCap,
      dailyCap: input.dailyCap,
      campaignCap: input.campaignCap,
      now,
    });
    return {
      ...statsFromState(this.loadCounter()),
      trap_status: status.status,
      reopens_at: status.reopens_at,
      counts_complete: status.ok,
    };
  }

  async purgeEvents(beforeIso) {
    await this.ready;
    await this.flush();
    await this.env.DB.prepare("DELETE FROM events WHERE timestamp < ?")
      .bind(beforeIso)
      .run();
    await this.env.DB.prepare("DELETE FROM applied_flushes WHERE created_at < ?")
      .bind(beforeIso)
      .run();
    const cutoffDay = beforeIso.slice(0, 10);
    this.ctx.storage.sql.exec(
      "DELETE FROM daily_uniques WHERE day < ?",
      cutoffDay,
    );
    this.ctx.storage.sql.exec("DELETE FROM visitor_day WHERE day < ?", cutoffDay);
    this.ctx.storage.sql.exec("DELETE FROM rate WHERE minute < ?", 0);
  }
}
