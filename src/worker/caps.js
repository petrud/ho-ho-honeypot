export const DEFAULT_DAILY_CAP = 150000;
export const DEFAULT_CAMPAIGN_CAP = 800000;

export function hourlyCapFromDaily(dailyCap) {
  return Math.round(Number(dailyCap) / 8);
}

export function utcHour(now = Date.now()) {
  return new Date(now).toISOString().slice(0, 13);
}

export function nextUtcHourIso(now = Date.now()) {
  const date = new Date(now);
  date.setUTCMinutes(0, 0, 0);
  date.setUTCHours(date.getUTCHours() + 1);
  return date.toISOString();
}

export function nextUtcDayIso(now = Date.now()) {
  const date = new Date(now);
  date.setUTCHours(0, 0, 0, 0);
  date.setUTCDate(date.getUTCDate() + 1);
  return date.toISOString();
}

export function evaluateCaps({
  hourlyCount = 0,
  dailyCount = 0,
  campaignCount = 0,
  hourlyCap,
  dailyCap,
  campaignCap,
  now = Date.now(),
}) {
  if (campaignCount >= campaignCap) {
    return {
      ok: false,
      status: "campaign_cap",
      reopens_at: null,
    };
  }
  if (dailyCount >= dailyCap) {
    return {
      ok: false,
      status: "daily_cap",
      reopens_at: nextUtcDayIso(now),
    };
  }
  if (hourlyCount >= hourlyCap) {
    return {
      ok: false,
      status: "hourly_cap",
      reopens_at: nextUtcHourIso(now),
    };
  }
  return {
    ok: true,
    status: "open",
    reopens_at: null,
  };
}

export function createClosedHourTracker() {
  return {
    hour: null,
    attempts: 0,
    persistedHour: null,
    writes: 0,
  };
}

export function noteClosedAttempt(tracker, hour) {
  if (tracker.hour !== hour) {
    tracker.hour = hour;
    tracker.attempts = 0;
  }
  tracker.attempts += 1;
  if (tracker.persistedHour === hour) {
    return { persist: false, hour, attempts: tracker.attempts };
  }
  tracker.persistedHour = hour;
  tracker.writes += 1;
  return { persist: true, hour, attempts: tracker.attempts };
}

export function readCapDefaults(envInt) {
  const dailyCap = envInt("GLOBAL_DAILY_CAP", DEFAULT_DAILY_CAP);
  const campaignCap = envInt("GLOBAL_CAMPAIGN_CAP", DEFAULT_CAMPAIGN_CAP);
  const hourlyCap = envInt("GLOBAL_HOURLY_CAP", hourlyCapFromDaily(dailyCap));
  return { dailyCap, campaignCap, hourlyCap };
}
