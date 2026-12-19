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

function unpackPending(payload) {
  const parsed = JSON.parse(payload);
  if (parsed && parsed.event) return parsed;
  return { event: parsed, aggDelta: null, uaDelta: null };
}

function diffPending(before, after) {
  const aggDelta = {};
  for (const [name, value] of Object.entries(after.pendingAgg || {})) {
    const delta = value - (before.pendingAgg[name] || 0);
    if (delta) aggDelta[name] = delta;
  }
  const uaDelta = {};
  for (const [uaFamily, row] of Object.entries(after.pendingUa || {})) {
    const previous = before.pendingUa[uaFamily] || {
      visits_delta: 0,
      deepest_floor: 0,
    };
    const visits = (row.visits_delta || 0) - (previous.visits_delta || 0);
    if (visits || row.deepest_floor !== previous.deepest_floor) {
      uaDelta[uaFamily] = {
        visits_delta: visits,
        deepest_floor: row.deepest_floor || 0,
      };
    }
  }
  return { aggDelta, uaDelta };
}

function addCursorWrites(target, cursor) {
  target.sqlRowsWritten =
    (target.sqlRowsWritten || 0) + (Number(cursor?.rowsWritten) || 0);
  target.sqlRowsRead =
    (target.sqlRowsRead || 0) + (Number(cursor?.rowsRead) || 0);
}

export class TrapState extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sqlRowsWritten = 0;
    this.sqlRowsRead = 0;
    this.d1RowsWritten = 0;
    this.d1RowsRead = 0;
    this.setAlarmCalls = 0;
    this.writeStatsReady = false;
    this.ready = ctx.blockConcurrencyWhile(async () => {
      this.sql(`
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
          flush_id TEXT,
          flush_seq INTEGER
        );
        CREATE TABLE IF NOT EXISTS write_stats (
          id INTEGER PRIMARY KEY CHECK (id = 1),
          do_sql_rows_written INTEGER NOT NULL,
          do_sql_rows_read INTEGER NOT NULL,
          d1_rows_written INTEGER NOT NULL,
          d1_rows_read INTEGER NOT NULL,
          set_alarm_calls INTEGER NOT NULL
        );
      `);
      this.loadWriteStats();
      this.writeStatsReady = true;
      this.flushing = false;
      this.flushQueued = false;
      try {
        this.sql("ALTER TABLE flush_meta ADD COLUMN flush_seq INTEGER");
      } catch {
        // The column is already present on new objects.
      }
      await this.loadAggregatesFromD1();
    });
  }

  sql(query, ...binds) {
    const cursor = this.ctx.storage.sql.exec(query, ...binds);
    const writtenBefore = Number(cursor.rowsWritten) || 0;
    const readBefore = Number(cursor.rowsRead) || 0;
    const result = cursor.toArray();
    this.sqlRowsWritten += Math.max(
      writtenBefore,
      Number(cursor.rowsWritten) || 0,
    );
    this.sqlRowsRead += Math.max(readBefore, Number(cursor.rowsRead) || 0);
    if (this.writeStatsReady && !String(query).includes("write_stats")) {
      this.persistWriteStats();
    }
    return result;
  }

  loadWriteStats() {
    const row = this.ctx.storage.sql
      .exec(
        `SELECT do_sql_rows_written, do_sql_rows_read, d1_rows_written, d1_rows_read, set_alarm_calls
         FROM write_stats WHERE id = 1`,
      )
      .toArray()[0];
    if (!row) return;
    this.sqlRowsWritten = Number(row.do_sql_rows_written) || 0;
    this.sqlRowsRead = Number(row.do_sql_rows_read) || 0;
    this.d1RowsWritten = Number(row.d1_rows_written) || 0;
    this.d1RowsRead = Number(row.d1_rows_read) || 0;
    this.setAlarmCalls = Number(row.set_alarm_calls) || 0;
  }

  persistWriteStats() {
    if (!this.writeStatsReady) return;
    this.ctx.storage.sql
      .exec(
        `INSERT INTO write_stats (
           id, do_sql_rows_written, do_sql_rows_read, d1_rows_written, d1_rows_read, set_alarm_calls
         ) VALUES (1, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           do_sql_rows_written = excluded.do_sql_rows_written,
           do_sql_rows_read = excluded.do_sql_rows_read,
           d1_rows_written = excluded.d1_rows_written,
           d1_rows_read = excluded.d1_rows_read,
           set_alarm_calls = excluded.set_alarm_calls`,
        this.sqlRowsWritten || 0,
        this.sqlRowsRead || 0,
        this.d1RowsWritten || 0,
        this.d1RowsRead || 0,
        this.setAlarmCalls || 0,
      )
      .toArray();
  }

  writeStats() {
    return {
      do_sql_rows_written: this.sqlRowsWritten || 0,
      do_sql_rows_read: this.sqlRowsRead || 0,
      d1_rows_written: this.d1RowsWritten || 0,
      d1_rows_read: this.d1RowsRead || 0,
      set_alarm_calls: this.setAlarmCalls || 0,
    };
  }

  addD1Meta(meta) {
    this.d1RowsWritten += Number(meta?.rows_written) || 0;
    this.d1RowsRead += Number(meta?.rows_read) || 0;
    this.persistWriteStats();
  }

  async loadAggregatesFromD1() {
    const existing = this.sql("SELECT name FROM aggregates LIMIT 1");
    if (existing.length) return;
    try {
      const agg = await this.env.DB.prepare(
        "SELECT name, value FROM aggregates",
      ).all();
      this.addD1Meta(agg.meta);
      for (const row of agg.results || []) {
        this.sql(
          "INSERT OR REPLACE INTO aggregates (name, value) VALUES (?, ?)",
          row.name,
          row.value,
        );
      }
      const ua = await this.env.DB.prepare(
        "SELECT ua_family, visits, deepest_floor FROM ua_stats",
      ).all();
      this.addD1Meta(ua.meta);
      for (const row of ua.results || []) {
        this.sql(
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
    for (const row of this.sql("SELECT name, value FROM aggregates")) {
      state.aggregates[row.name] = row.value;
    }
    for (const row of this.sql(
      "SELECT ua_family, visits, deepest_floor FROM ua_stats",
    )) {
      state.uaStats[row.ua_family] = {
        visits: row.visits,
        deepest_floor: row.deepest_floor,
      };
    }
    state.dailyUniques = new Set();
    state.newUniques = [];
    state.pendingEvents = this.sql(
      "SELECT payload FROM pending_events ORDER BY seq ASC",
    ).map((row) => unpackPending(row.payload).event);
    for (const row of this.sql("SELECT name, delta FROM pending_agg")) {
      state.pendingAgg[row.name] = row.delta;
    }
    for (const row of this.sql(
      "SELECT ua_family, visits_delta, deepest_floor FROM pending_ua",
    )) {
      state.pendingUa[row.ua_family] = {
        visits_delta: row.visits_delta,
        deepest_floor: row.deepest_floor,
      };
    }
    const meta = this.sql(
      "SELECT flush_id, flush_seq FROM flush_meta WHERE id = 1",
    )[0];
    state.flushId = meta?.flush_id || null;
    state.flushSeq = meta?.flush_seq || null;
    return state;
  }

  pendingRows() {
    return this.sql(
      "SELECT seq, payload FROM pending_events ORDER BY seq ASC",
    ).map((row) => ({ seq: row.seq, ...unpackPending(row.payload) }));
  }

  maxPendingSeq() {
    return this.sql("SELECT MAX(seq) AS n FROM pending_events")[0]?.n || 0;
  }

  pendingCount() {
    return this.sql("SELECT COUNT(*) AS n FROM pending_events")[0]?.n || 0;
  }

  rebuildPendingDeltas() {
    this.sql("DELETE FROM pending_agg");
    this.sql("DELETE FROM pending_ua");
    const pendingAgg = {};
    const pendingUa = {};
    for (const row of this.pendingRows()) {
      for (const [name, delta] of Object.entries(row.aggDelta || {})) {
        pendingAgg[name] = (pendingAgg[name] || 0) + delta;
      }
      for (const [uaFamily, delta] of Object.entries(row.uaDelta || {})) {
        const current = pendingUa[uaFamily] || {
          visits_delta: 0,
          deepest_floor: 0,
        };
        current.visits_delta += delta.visits_delta || 0;
        current.deepest_floor = Math.max(
          current.deepest_floor,
          delta.deepest_floor || 0,
        );
        pendingUa[uaFamily] = current;
      }
    }
    for (const [name, delta] of Object.entries(pendingAgg)) {
      this.sql("INSERT INTO pending_agg (name, delta) VALUES (?, ?)", name, delta);
    }
    for (const [uaFamily, row] of Object.entries(pendingUa)) {
      this.sql(
        "INSERT INTO pending_ua (ua_family, visits_delta, deepest_floor) VALUES (?, ?, ?)",
        uaFamily,
        row.visits_delta,
        row.deepest_floor,
      );
    }
  }

  snapshotForFlush(maxSeq) {
    const state = this.loadCounter();
    const rows = this.pendingRows().filter((row) => row.seq <= maxSeq);
    state.pendingEvents = rows.map((row) => row.event);
    state.pendingAgg = {};
    state.pendingUa = {};
    for (const row of rows) {
      for (const [name, delta] of Object.entries(row.aggDelta || {})) {
        state.pendingAgg[name] = (state.pendingAgg[name] || 0) + delta;
      }
      for (const [uaFamily, delta] of Object.entries(row.uaDelta || {})) {
        const current = state.pendingUa[uaFamily] || {
          visits_delta: 0,
          deepest_floor: 0,
        };
        current.visits_delta += delta.visits_delta || 0;
        current.deepest_floor = Math.max(
          current.deepest_floor,
          delta.deepest_floor || 0,
        );
        state.pendingUa[uaFamily] = current;
      }
    }
    if (rows.some((row) => !row.aggDelta)) {
      const fallback = this.loadCounter();
      state.pendingAgg = fallback.pendingAgg;
      state.pendingUa = fallback.pendingUa;
      state.pendingEvents = fallback.pendingEvents.filter((_, index) => {
        const seq = this.pendingRows()[index]?.seq;
        return seq <= maxSeq;
      });
    }
    return state;
  }

  saveCounter(state) {
    for (const [name, value] of Object.entries(state.aggregates)) {
      this.sql(
        `INSERT INTO aggregates (name, value) VALUES (?, ?)
         ON CONFLICT(name) DO UPDATE SET value = excluded.value`,
        name,
        value,
      );
    }
    for (const [uaFamily, row] of Object.entries(state.uaStats)) {
      this.sql(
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
      this.sql(
        `INSERT OR IGNORE INTO daily_uniques (day, visitor_hash, metric)
         VALUES (?, ?, ?)`,
        day,
        visitorHash,
        metric,
      );
    }
    state.newUniques = [];

    this.sql("DELETE FROM pending_agg");
    for (const [name, delta] of Object.entries(state.pendingAgg)) {
      this.sql(
        "INSERT INTO pending_agg (name, delta) VALUES (?, ?)",
        name,
        delta,
      );
    }
    this.sql("DELETE FROM pending_ua");
    for (const [uaFamily, row] of Object.entries(state.pendingUa)) {
      this.sql(
        "INSERT INTO pending_ua (ua_family, visits_delta, deepest_floor) VALUES (?, ?, ?)",
        uaFamily,
        row.visits_delta,
        row.deepest_floor,
      );
    }
  }

  persistLiveCounts(state) {
    for (const [name, value] of Object.entries(state.aggregates)) {
      this.sql(
        `INSERT INTO aggregates (name, value) VALUES (?, ?)
         ON CONFLICT(name) DO UPDATE SET value = excluded.value`,
        name,
        value,
      );
    }
    for (const [uaFamily, row] of Object.entries(state.uaStats)) {
      this.sql(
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
      this.sql(
        `INSERT OR IGNORE INTO daily_uniques (day, visitor_hash, metric)
         VALUES (?, ?, ?)`,
        day,
        visitorHash,
        metric,
      );
    }
    state.newUniques = [];
  }

  persistFlushMeta(flushId, flushSeq) {
    this.sql("DELETE FROM flush_meta");
    if (flushId) {
      this.sql(
        "INSERT INTO flush_meta (id, flush_id, flush_seq) VALUES (1, ?, ?)",
        flushId,
        flushSeq,
      );
    }
  }

  async ensureAlarm() {
    const alarm = await this.ctx.storage.getAlarm();
    if (!alarm) {
      await this.ctx.storage.setAlarm(Date.now() + FLUSH_MS);
      this.setAlarmCalls += 1;
      this.persistWriteStats();
    }
  }

  d1Adapter() {
    return {
      hasFlush: async (flushId) => {
        try {
          const result = await this.env.DB.prepare(
            "SELECT id FROM applied_flushes WHERE id = ?",
          )
            .bind(flushId)
            .all();
          this.addD1Meta(result.meta);
          return Boolean(result.results?.[0]);
        } catch {
          return false;
        }
      },
      batch: async (statements) => {
        const results = await this.env.DB.batch(
          statements.map((statement) =>
            this.env.DB.prepare(statement.sql).bind(...statement.binds),
          ),
        );
        for (const result of results || []) this.addD1Meta(result.meta);
      },
    };
  }

  readCapCounts(day, hour) {
    const dailyCount =
      this.sql("SELECT trap_requests FROM global_day WHERE day = ?", day)[0]
        ?.trap_requests || 0;
    const hourlyCount =
      this.sql("SELECT trap_requests FROM global_hour WHERE hour = ?", hour)[0]
        ?.trap_requests || 0;
    const campaignCount =
      this.sql("SELECT trap_requests FROM campaign WHERE id = 1")[0]
        ?.trap_requests || 0;
    return { dailyCount, hourlyCount, campaignCount };
  }

  persistClosedHour(hour) {
    const existing = this.sql(
      "SELECT hour FROM closed_hour WHERE hour = ?",
      hour,
    )[0];
    if (existing) return false;
    this.sql("INSERT INTO closed_hour (hour, attempts) VALUES (?, 1)", hour);
    return true;
  }

  incrementCountedRequest(day, hour) {
    this.sql(
      `INSERT INTO global_day (day, trap_requests) VALUES (?, 1)
       ON CONFLICT(day) DO UPDATE SET trap_requests = trap_requests + 1`,
      day,
    );
    this.sql(
      `INSERT INTO global_hour (hour, trap_requests) VALUES (?, 1)
       ON CONFLICT(hour) DO UPDATE SET trap_requests = trap_requests + 1`,
      hour,
    );
    this.sql(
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

    const rateRow = this.sql(
      "SELECT count FROM rate WHERE visitor_hash = ? AND minute = ?",
      visitorHash,
      minute,
    )[0];
    const rateCount = rateRow?.count || 0;
    if (rateCount >= rateLimit) {
      this.incrementCountedRequest(day, hour);
      return { ok: false, reason: "rate", visitedFloors: [], jumped: false };
    }

    this.sql(
      `INSERT INTO rate (visitor_hash, minute, count) VALUES (?, ?, 1)
       ON CONFLICT(visitor_hash, minute) DO UPDATE SET count = count + 1`,
      visitorHash,
      minute,
    );
    this.incrementCountedRequest(day, hour);

    let visited = new Set();
    let floorCount = 0;
    if (floor != null) {
      const dayRow = this.sql(
        "SELECT floors, floor_count FROM visitor_day WHERE visitor_hash = ? AND day = ?",
        visitorHash,
        day,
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
      this.sql(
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
      const row = this.sql(
        `SELECT metric FROM daily_uniques
         WHERE day = ? AND visitor_hash = ? AND metric = ?`,
        day,
        event.visitor_hash,
        metric,
      )[0];
      if (row) rememberUnique(state, day, event.visitor_hash, metric);
    }
  }

  async record(event) {
    await this.ready;
    const state = this.loadCounter();
    this.rememberSeenUniques(state, event);
    const before = {
      pendingAgg: { ...state.pendingAgg },
      pendingUa: structuredClone(state.pendingUa),
    };
    applyEvent(state, event);
    const deltas = diffPending(before, state);
    this.sql(
      "INSERT INTO pending_events (payload) VALUES (?)",
      JSON.stringify({
        event,
        aggDelta: deltas.aggDelta,
        uaDelta: deltas.uaDelta,
      }),
    );
    this.persistLiveCounts(state);
    this.saveCounter(state);

    if (this.pendingCount() >= FLUSH_AFTER) {
      await this.flush();
    } else {
      await this.ensureAlarm();
    }
  }

  async flushOnce() {
    const maxSeq = this.maxPendingSeq();
    const meta = this.sql(
      "SELECT flush_id, flush_seq FROM flush_meta WHERE id = 1",
    )[0];
    if (!maxSeq && !meta?.flush_id) return { flushedSeq: 0 };

    const flushSeq = meta?.flush_seq || maxSeq;
    const flushId = meta?.flush_id || crypto.randomUUID();
    this.persistFlushMeta(flushId, flushSeq);

    const snapshot = this.snapshotForFlush(flushSeq);
    snapshot.flushId = flushId;
    await flushCounter(snapshot, this.d1Adapter(), () => flushId);

    this.sql("DELETE FROM pending_events WHERE seq <= ?", flushSeq);
    this.persistFlushMeta(null, null);
    this.rebuildPendingDeltas();
    return { flushedSeq: flushSeq };
  }

  async flush() {
    await this.ready;
    if (this.flushing) {
      this.flushQueued = true;
      return;
    }
    this.flushing = true;
    let failed = false;
    try {
      await this.flushOnce();
    } catch (error) {
      failed = true;
      await this.ensureAlarm();
      throw error;
    } finally {
      this.flushing = false;
      const leftover = this.pendingCount() > 0;
      if (!failed && (this.flushQueued || leftover)) {
        this.flushQueued = false;
        if (leftover) await this.flush();
      } else if (leftover) {
        this.flushQueued = false;
        await this.ensureAlarm();
      } else {
        this.flushQueued = false;
        await this.ctx.storage.deleteAlarm();
      }
    }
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
      write_stats: this.writeStats(),
    };
  }

  async purgeEvents(beforeIso) {
    await this.ready;
    await this.flush();
    const events = await this.env.DB.prepare(
      "DELETE FROM events WHERE timestamp < ?",
    )
      .bind(beforeIso)
      .run();
    this.addD1Meta(events.meta);
    const flushes = await this.env.DB.prepare(
      "DELETE FROM applied_flushes WHERE created_at < ?",
    )
      .bind(beforeIso)
      .run();
    this.addD1Meta(flushes.meta);
    const cutoffDay = beforeIso.slice(0, 10);
    this.sql("DELETE FROM daily_uniques WHERE day < ?", cutoffDay);
    this.sql("DELETE FROM visitor_day WHERE day < ?", cutoffDay);
    this.sql("DELETE FROM rate WHERE minute < ?", 0);
  }
}
