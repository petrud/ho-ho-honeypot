import { DurableObject } from "cloudflare:workers";
import { nextDeepestFloor } from "./limits.js";

export const FLUSH_AFTER = 8;
export const FLUSH_MS = 2000;

function rows(cursor) {
  return cursor.toArray();
}

export class TrapState extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.pending = [];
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

  bump(name, by = 1) {
    this.ctx.storage.sql.exec(
      `INSERT INTO aggregates (name, value) VALUES (?, ?)
       ON CONFLICT(name) DO UPDATE SET value = value + excluded.value`,
      name,
      by,
    );
  }

  markUnique(day, visitorHash, metric) {
    const found = rows(
      this.ctx.storage.sql.exec(
        "SELECT 1 AS ok FROM daily_uniques WHERE day = ? AND visitor_hash = ? AND metric = ?",
        day,
        visitorHash,
        metric,
      ),
    );
    if (found.length) return false;
    this.ctx.storage.sql.exec(
      "INSERT INTO daily_uniques (day, visitor_hash, metric) VALUES (?, ?, ?)",
      day,
      visitorHash,
      metric,
    );
    this.bump(metric);
    return true;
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
      globalCap,
    } = input;

    const globalRow = rows(
      this.ctx.storage.sql.exec(
        "SELECT trap_requests FROM global_day WHERE day = ?",
        day,
      ),
    )[0];
    const trapRequests = globalRow?.trap_requests || 0;
    if (trapRequests >= globalCap) {
      return { ok: false, reason: "global_cap", visitedFloors: [], jumped: false };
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
      this.ctx.storage.sql.exec(
        `INSERT INTO global_day (day, trap_requests) VALUES (?, 1)
         ON CONFLICT(day) DO UPDATE SET trap_requests = trap_requests + 1`,
        day,
      );
      return { ok: false, reason: "rate", visitedFloors: [], jumped: false };
    }

    this.ctx.storage.sql.exec(
      `INSERT INTO rate (visitor_hash, minute, count) VALUES (?, ?, 1)
       ON CONFLICT(visitor_hash, minute) DO UPDATE SET count = count + 1`,
      visitorHash,
      minute,
    );
    this.ctx.storage.sql.exec(
      `INSERT INTO global_day (day, trap_requests) VALUES (?, 1)
       ON CONFLICT(day) DO UPDATE SET trap_requests = trap_requests + 1`,
      day,
    );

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

  async record(event) {
    await this.ready;
    const day = event.timestamp.slice(0, 10);
    if (event.visitor) this.markUnique(day, event.visitor_hash, "visitor");
    if (event.naughty) this.markUnique(day, event.visitor_hash, "naughty");
    if (event.thief) this.markUnique(day, event.visitor_hash, "thief");
    if (event.curious) this.markUnique(day, event.visitor_hash, "curious");
    if (event.thief && event.user_initiated) {
      this.markUnique(day, event.visitor_hash, "user_initiated_thief");
    }
    if (event.closed) this.bump("closed_attempts");
    if (event.rate_limited) this.bump("rate_limited");

    if (
      event.ua_family &&
      event.ua_family !== "browser" &&
      !event.rate_limited &&
      !event.closed
    ) {
      const current = rows(
        this.ctx.storage.sql.exec(
          "SELECT visits, deepest_floor FROM ua_stats WHERE ua_family = ?",
          event.ua_family,
        ),
      )[0];
      const visits = (current?.visits || 0) + (event.visitor || event.naughty ? 1 : 0);
      const deepest = nextDeepestFloor(
        current?.deepest_floor || 0,
        event.floor,
        event.jumped,
      );
      this.ctx.storage.sql.exec(
        `INSERT INTO ua_stats (ua_family, visits, deepest_floor) VALUES (?, ?, ?)
         ON CONFLICT(ua_family) DO UPDATE SET visits = excluded.visits, deepest_floor = excluded.deepest_floor`,
        event.ua_family,
        visits || current?.visits || 0,
        deepest,
      );
    }

    this.pending.push(event);
    this.ctx.storage.sql.exec(
      `INSERT INTO aggregates (name, value) VALUES ('updated_at', ?)
       ON CONFLICT(name) DO UPDATE SET value = excluded.value`,
      Date.now(),
    );

    if (this.pending.length >= FLUSH_AFTER) {
      await this.flush();
    } else {
      const alarm = await this.ctx.storage.getAlarm();
      if (!alarm) await this.ctx.storage.setAlarm(Date.now() + FLUSH_MS);
    }
  }

  async flush() {
    await this.ready;
    const batch = this.pending.splice(0, this.pending.length);
    if (batch.length) {
      const statements = batch.map((event) =>
        this.env.DB.prepare(
          `INSERT INTO events
            (id, timestamp, tier, ua_family, floor, visitor_hash, user_initiated, source, path, jumped)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        ).bind(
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
        ),
      );
      await this.env.DB.batch(statements);
    }

    const agg = rows(this.ctx.storage.sql.exec("SELECT name, value FROM aggregates"));
    const ua = rows(
      this.ctx.storage.sql.exec(
        "SELECT ua_family, visits, deepest_floor FROM ua_stats",
      ),
    );
    const writes = [];
    for (const row of agg) {
      writes.push(
        this.env.DB.prepare(
          "INSERT OR REPLACE INTO aggregates (name, value) VALUES (?, ?)",
        ).bind(row.name, row.value),
      );
    }
    for (const row of ua) {
      writes.push(
        this.env.DB.prepare(
          "INSERT OR REPLACE INTO ua_stats (ua_family, visits, deepest_floor) VALUES (?, ?, ?)",
        ).bind(row.ua_family, row.visits, row.deepest_floor),
      );
    }
    if (writes.length) await this.env.DB.batch(writes);
  }

  async alarm() {
    await this.flush();
  }

  async stats() {
    await this.ready;
    await this.flush();
    const agg = Object.fromEntries(
      rows(this.ctx.storage.sql.exec("SELECT name, value FROM aggregates")).map(
        (row) => [row.name, row.value],
      ),
    );
    const deepest = rows(
      this.ctx.storage.sql.exec(
        "SELECT ua_family, visits, deepest_floor FROM ua_stats WHERE deepest_floor > 0 ORDER BY deepest_floor DESC, ua_family ASC",
      ),
    );
    return {
      visitor: agg.visitor || 0,
      naughty: agg.naughty || 0,
      thief: agg.thief || 0,
      curious: agg.curious || 0,
      user_initiated_thief: agg.user_initiated_thief || 0,
      closed_attempts: agg.closed_attempts || 0,
      updated_at: agg.updated_at
        ? new Date(agg.updated_at).toISOString()
        : new Date().toISOString(),
      deepest,
    };
  }

  async purgeEvents(beforeIso) {
    await this.ready;
    await this.flush();
    await this.env.DB.prepare("DELETE FROM events WHERE timestamp < ?")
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
