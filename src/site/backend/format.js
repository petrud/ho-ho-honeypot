/* Shared formatters for the Bot’s-eye view. No DOM. */
(function (root) {
  function num(v) {
    return typeof v === 'number' && isFinite(v) && v >= 0 && Math.floor(v) === v ? v : null;
  }

  function parseStats(j) {
    if (!j || typeof j !== 'object') return null;
    const visitor = num(j.tiers && j.tiers.visitor && j.tiers.visitor.count);
    const naughty = num(j.tiers && j.tiers.naughty && j.tiers.naughty.count);
    const thief = num(j.tiers && j.tiers.thief && j.tiers.thief.count);
    const probes = num(j.probes);
    if (visitor === null || naughty === null || thief === null) return null;
    const source = j.source === 'wild' ? 'wild' : 'lab';
    const deepest = Array.isArray(j.deepest) ? j.deepest.filter((row) => row && num(row.floor) !== null) : [];
    const events = Array.isArray(j.recent)
      ? j.recent.slice(0, 20)
      : Array.isArray(j.events)
        ? j.events.slice(0, 20)
        : [];
    const empty = visitor === 0 && naughty === 0 && thief === 0;
    return {
      source,
      updated_at: j.updated_at || null,
      trap_status: j.trap_status === 'closed' ? 'closed' : 'open',
      reopens_at: typeof j.reopens_at === 'string' ? j.reopens_at : null,
      visitor,
      naughty,
      thief,
      probes: probes === null ? 0 : probes,
      deepest,
      events,
      empty,
    };
  }

  function ageParts(ms) {
    const s = Math.max(0, Math.round(ms / 1000));
    if (s < 60) return { n: s, unit: 's' };
    const m = Math.round(s / 60);
    if (m < 60) return { n: m, unit: 'min' };
    const h = Math.round(m / 60);
    if (h < 48) return { n: h, unit: 'h' };
    return { n: Math.round(h / 24), unit: 'd' };
  }

  function humanAge(ms) {
    const part = ageParts(ms);
    return part.n + ' ' + part.unit + ' ago';
  }

  function reopenLabel(iso) {
    const t = Date.parse(iso || '');
    if (!isFinite(t)) return '';
    const d = new Date(t);
    const months = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
    const hh = String(d.getUTCHours()).padStart(2, '0');
    const mm = String(d.getUTCMinutes()).padStart(2, '0');
    return d.getUTCDate() + ' ' + months[d.getUTCMonth()] + ' ' + d.getUTCFullYear() + ', ' + hh + ':' + mm + ' UTC';
  }

  function freshnessText(opts) {
    const now = opts.now || Date.now();
    const updatedAt = opts.updatedAt || 0;
    const failed = !!opts.failed;
    if (!updatedAt) return failed ? 'OFFLINE, LAST UPDATE UNKNOWN' : 'UPDATED —';
    const age = now - updatedAt;
    const label = humanAge(age).toUpperCase();
    if (failed || age > 120000) return 'OFFLINE, LAST UPDATE ' + label;
    if (opts.closed) {
      const reopen = reopenLabel(opts.reopensAt);
      return reopen
        ? 'CHIMNEY CLOSED FOR THE NIGHT, REOPENS ' + reopen
        : 'CHIMNEY CLOSED FOR THE NIGHT';
    }
    return humanAge(age);
  }

  function barScale(count) {
    const n = Math.max(0, count | 0);
    if (n <= 60) return 1;
    let scale = 10;
    while (Math.ceil(n / scale) > 60) scale *= 10;
    return scale;
  }

  function filledSquares(count, scale) {
    const n = Math.max(0, count | 0);
    const s = scale || barScale(n);
    if (s === 1) return n;
    return Math.floor(n / s);
  }

  function scaleLabel(scale) {
    if (!scale || scale === 1) return '';
    return 'EACH SQUARE = ' + scale + ' BOTS, ROUNDED DOWN';
  }

  function safeEvent(ev) {
    if (!ev || typeof ev !== 'object') return null;
    if (ev.ip || ev.visitor_hash || ev.user_agent || ev.ua) return null;
    const floor = ev.floor == null ? null : num(ev.floor);
    let tier = ev.tier;
    if (!tier) tier = floor == null ? 'opened the admin page' : 'opened a floor';
    return {
      tier,
      family: typeof ev.ua_family === 'string' ? ev.ua_family : '',
      floor,
      ts: typeof ev.time === 'string' ? ev.time : typeof ev.timestamp === 'string' ? ev.timestamp : '',
    };
  }

  function familyLabel(row) {
    if (row && typeof row.label === 'string' && row.label.indexOf('self-identified as ') === 0) return row.label;
    if (row && typeof row.ua_family === 'string' && row.ua_family.indexOf('self-identified as ') === 0) return row.ua_family;
    if (row && typeof row.ua_family === 'string' && row.ua_family) return 'self-identified as ' + row.ua_family;
    if (row && typeof row.family === 'string' && row.family.indexOf('self-identified as ') === 0) return row.family;
    if (row && typeof row.family === 'string' && row.family) return 'self-identified as ' + row.family;
    return 'self-identified as unknown';
  }

  function repoVisible(url) {
    return typeof url === 'string' && url.trim() !== '' && url.trim() !== '#';
  }

  function labAllowed(search) {
    return /(?:\?|&)lab(?:[=&]|$)/.test(search || '');
  }

  root.BACKEND_FORMAT = {
    num,
    parseStats,
    humanAge,
    reopenLabel,
    freshnessText,
    barScale,
    filledSquares,
    scaleLabel,
    safeEvent,
    familyLabel,
    repoVisible,
    labAllowed,
  };
})(typeof window !== 'undefined' ? window : globalThis);
