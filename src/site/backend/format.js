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
    const families = (Array.isArray(j.families) ? j.families : deepest)
      .map(familyRow)
      .filter(Boolean);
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
      families,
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
    if (failed) return 'OFFLINE, LAST UPDATE ' + label;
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

  function familyRow(row) {
    if (!row || typeof row !== 'object') return null;
    const name = typeof row.ua_family === 'string' ? row.ua_family : typeof row.family === 'string' ? row.family : '';
    if (!name) return null;
    return {
      ua_family: name,
      label: typeof row.label === 'string' ? row.label : '',
      visits: num(row.visits) === null ? 0 : row.visits,
      floor: num(row.floor) === null ? 0 : row.floor,
    };
  }

  function familyName(row) {
    const raw = row && (row.ua_family || row.family || row.label) || '';
    return String(raw).replace(/^self-identified as /, '');
  }

  function familyLabel(row) {
    if (row && typeof row.label === 'string' && row.label.indexOf('self-identified as ') === 0) return row.label;
    if (row && typeof row.ua_family === 'string' && row.ua_family.indexOf('self-identified as ') === 0) return row.ua_family;
    if (row && typeof row.ua_family === 'string' && row.ua_family) return 'self-identified as ' + row.ua_family;
    if (row && typeof row.family === 'string' && row.family.indexOf('self-identified as ') === 0) return row.family;
    if (row && typeof row.family === 'string' && row.family) return 'self-identified as ' + row.family;
    return 'self-identified as unknown';
  }

  const LABS = {
    GPTBot: 'OpenAI',
    'OAI-SearchBot': 'OpenAI',
    'OAI-AdsBot': 'OpenAI',
    'ChatGPT-User': 'OpenAI',
    ClaudeBot: 'Anthropic',
    'Claude-SearchBot': 'Anthropic',
    'Claude-User': 'Anthropic',
    'Claude-Agent': 'Anthropic',
    PerplexityBot: 'Perplexity',
    'Perplexity-User': 'Perplexity',
    Googlebot: 'Google',
    GoogleOther: 'Google',
    'Google-CloudVertexBot': 'Google',
    'Google-Extended': 'Google',
    'Storebot-Google': 'Google',
    'AdsBot-Google': 'Google',
    'Google-Agent': 'Google',
    'Google-GeminiNotebook': 'Google',
    'Google-NotebookLM': 'Google',
    'Google-Read-Aloud': 'Google',
    'Google-Pinpoint': 'Google',
    'Google-Lens': 'Google',
    bingbot: 'Microsoft',
    Applebot: 'Apple',
    Amazonbot: 'Amazon',
    'Amzn-SearchBot': 'Amazon',
    'Amzn-User': 'Amazon',
    'meta-externalagent': 'Meta',
    'meta-webindexer': 'Meta',
    'meta-externalfetcher': 'Meta',
    FacebookBot: 'Meta',
    facebookexternalhit: 'Meta',
    Bytespider: 'ByteDance',
    CCBot: 'Common Crawl',
    YouBot: 'You.com',
    'MistralAI-Index': 'Mistral',
    'MistralAI-Training': 'Mistral',
    'MistralAI-User': 'Mistral',
    AI2Bot: 'Allen Institute',
    Diffbot: 'Diffbot',
    'Diffbot-User': 'Diffbot',
    DuckDuckBot: 'DuckDuckGo',
    DuckAssistBot: 'DuckDuckGo',
  };

  function labName(row) {
    return LABS[familyName(row)] || '';
  }

  function topVisits(rows, limit) {
    return (rows || [])
      .filter((row) => num(row.visits) !== null && row.visits > 0)
      .slice()
      .sort((a, b) => b.visits - a.visits || familyName(a).localeCompare(familyName(b)))
      .slice(0, limit || 3);
  }

  function topFloors(rows, limit) {
    return (rows || [])
      .filter((row) => num(row.floor) !== null && row.floor > 0)
      .slice()
      .sort((a, b) => b.floor - a.floor || familyName(a).localeCompare(familyName(b)))
      .slice(0, limit || 3);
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
    familyName,
    familyLabel,
    labName,
    topVisits,
    topFloors,
    repoVisible,
    labAllowed,
  };
})(typeof window !== 'undefined' ? window : globalThis);
