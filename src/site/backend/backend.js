(() => {
  const STATS_URL = window.STATS_URL || '/api/stats';
  const REPO_URL = window.REPO_URL || '#';
  const EVERY = 30000;
  const TIMEOUT = 8000;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const page = document.getElementById('page');
  const phoneMq = matchMedia('(max-width:700px)');

  const GLYPH = {
    ' ': ['00000','00000','00000','00000','00000','00000','00000'],
    A: ['01110','10001','10001','11111','10001','10001','10001'],
    B: ['11110','10001','10001','11110','10001','10001','11110'],
    C: ['01110','10001','10000','10000','10000','10001','01110'],
    D: ['11110','10001','10001','10001','10001','10001','11110'],
    E: ['11111','10000','10000','11110','10000','10000','11111'],
    F: ['11111','10000','10000','11110','10000','10000','10000'],
    G: ['01110','10001','10000','10111','10001','10001','01110'],
    H: ['10001','10001','10001','11111','10001','10001','10001'],
    I: ['11111','00100','00100','00100','00100','00100','11111'],
    L: ['10000','10000','10000','10000','10000','10000','11111'],
    N: ['10001','11001','10101','10011','10001','10001','10001'],
    O: ['01110','10001','10001','10001','10001','10001','01110'],
    P: ['11110','10001','10001','11110','10000','10000','10000'],
    R: ['11110','10001','10001','11110','10100','10010','10001'],
    S: ['01111','10000','10000','01110','00001','00001','11110'],
    T: ['11111','00100','00100','00100','00100','00100','00100'],
    U: ['10001','10001','10001','10001','10001','10001','01110'],
    V: ['10001','10001','10001','10001','10001','01010','00100'],
    _: ['00000','00000','00000','00000','00000','00000','11111'],
    '.': ['00000','00000','00000','00000','00000','00100','00100'],
  };

  const els = {
    dither: document.getElementById('dither'),
    hat: document.getElementById('hat'),
    codeHead: document.getElementById('codeHead'),
    feedHead: document.getElementById('feedHead'),
    codeBlock: document.getElementById('codeBlock'),
    codePanel: document.getElementById('codePanel'),
    copyBtn: document.getElementById('copyBtn'),
    repoLink: document.getElementById('repoLink'),
    agoText: document.getElementById('agoText'),
    btnWild: document.getElementById('btnWild'),
    btnLab: document.getElementById('btnLab'),
    nFell: document.getElementById('nFell'),
    nRules: document.getElementById('nRules'),
    nKey: document.getElementById('nKey'),
    barFell: document.getElementById('barFell'),
    barRules: document.getElementById('barRules'),
    barKey: document.getElementById('barKey'),
    barDive: document.getElementById('barDive'),
    diveDim: document.getElementById('diveDim'),
    diveText: document.getElementById('diveText'),
    eventList: document.getElementById('eventList'),
    feedEmpty: document.getElementById('feedEmpty'),
    keyStatus: document.getElementById('keyStatus'),
    srcFell: document.getElementById('srcFell'),
    srcRules: document.getElementById('srcRules'),
    srcKey: document.getElementById('srcKey'),
  };

  let view = 'wild';
  let payload = null;
  let updatedAt = 0;
  let tab = 'robots';

  els.repoLink.href = REPO_URL;

  function drawPix(cv, text) {
    const phone = phoneMq.matches;
    const dot = phone ? 3 : 4;
    const gap = 1;
    const letterGap = phone ? 4 : 6;
    const chars = text.toUpperCase().split('');
    const pitch = dot + gap;
    const w = chars.length * (5 * pitch - gap + letterGap) - letterGap;
    const h = 7 * pitch - gap;
    const dpr = Math.min(devicePixelRatio || 1, 2);
    cv.width = Math.ceil(w * dpr);
    cv.height = Math.ceil(h * dpr);
    cv.style.width = w + 'px';
    cv.style.height = h + 'px';
    const ctx = cv.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#ffffff';
    let x0 = 0;
    chars.forEach((ch) => {
      const g = GLYPH[ch] || GLYPH[' '];
      for (let r = 0; r < 7; r++) {
        for (let c = 0; c < 5; c++) {
          if (g[r][c] === '1') ctx.fillRect(x0 + c * pitch, r * pitch, dot, dot);
        }
      }
      x0 += 5 * pitch - gap + letterGap;
    });
  }

  function drawHat(cv) {
    const ctx = cv.getContext('2d');
    const cells = [
      '00000011000000',
      '00000111100000',
      '00001111110000',
      '00011111111000',
      '00111111111100',
      '00111111111100',
      '01111111111110',
      '11111111111111',
      '00111111111100',
    ];
    ctx.clearRect(0, 0, 28, 28);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(12, 2, 4, 4);
    for (let y = 0; y < cells.length; y++) {
      for (let x = 0; x < 14; x++) {
        if (cells[y][x] === '1') {
          ctx.fillStyle = (x + y) % 2 ? '#e0e2e6' : '#ffffff';
          ctx.fillRect(x * 2, y * 2 + 6, 2, 2);
        }
      }
    }
  }

  function drawDither(cv) {
    const phone = phoneMq.matches;
    const w = phone ? 28 : 56;
    const h = Math.max(document.documentElement.clientHeight, 640);
    const cell = phone ? 8 : 14;
    const dpr = Math.min(devicePixelRatio || 1, 2);
    cv.width = w * dpr;
    cv.height = h * dpr;
    cv.style.width = w + 'px';
    cv.style.height = h + 'px';
    const ctx = cv.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, w, h);
    const cols = Math.ceil(w / cell);
    const rows = Math.ceil(h / cell);
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const edge = x / cols;
        const n = ((x * 17 + y * 31) ^ (x * y * 7)) & 255;
        if (n > 40 + edge * 200) continue;
        ctx.fillStyle = ((x + y) & 1) === 0 || n < 80 ? '#e0e2e6' : '#202224';
        ctx.fillRect(x * cell, y * cell, cell, cell);
      }
    }
  }

  function drawBar(cv, fill, rows) {
    const w = Math.max(120, cv.clientWidth || cv.parentElement.clientWidth || 280);
    const sq = phoneMq.matches ? 8 : 10;
    const gap = 3;
    const rowGap = 1;
    const cols = Math.max(8, Math.floor((w + gap) / (sq + gap)));
    const h = rows * sq + (rows - 1) * rowGap;
    const dpr = Math.min(devicePixelRatio || 1, 2);
    cv.width = w * dpr;
    cv.height = h * dpr;
    cv.style.width = w + 'px';
    cv.style.height = h + 'px';
    const ctx = cv.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const filled = Math.max(0, Math.min(cols, Math.round(fill * cols)));
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const x = c * (sq + gap);
        const y = r * (sq + rowGap);
        if (filled > 0 && c === filled - 1) {
          for (let yy = 0; yy < sq; yy++) {
            for (let xx = 0; xx < sq; xx++) {
              ctx.fillStyle = ((xx + yy + r) & 1) ? '#ffffff' : '#6e6e6e';
              ctx.fillRect(x + xx, y + yy, 1, 1);
            }
          }
        } else {
          ctx.fillStyle = c < filled ? '#ffffff' : '#6e6e6e';
          ctx.fillRect(x, y, sq, sq);
        }
      }
    }
  }

  function drawDim(svg, maxFloor, floor) {
    const w = 460;
    const marks = [1, Math.max(1, Math.round(maxFloor / 3)), Math.max(1, Math.round((2 * maxFloor) / 3)), maxFloor];
    const xOf = (n) => 18 + ((Math.max(1, n) - 1) / Math.max(1, maxFloor - 1)) * 424;
    const cx = xOf(floor || 1);
    svg.setAttribute('viewBox', '0 0 ' + w + ' 72');
    svg.innerHTML =
      '<g fill="#8a8a8a" font-family="IBM Plex Mono, monospace" font-size="11">' +
      marks.map((n) => '<text x="' + xOf(n) + '" y="12" text-anchor="middle">' + n + '</text>').join('') +
      '</g>' +
      '<g fill="none" stroke="#6a6a6a" stroke-width="1">' +
      '<line x1="18" y1="40" x2="442" y2="40"/>' +
      '<polyline points="18,40 28,35 28,45 18,40" fill="#6a6a6a" stroke="none"/>' +
      '<polyline points="442,40 432,35 432,45 442,40" fill="#6a6a6a" stroke="none"/>' +
      marks.map((n) => '<line x1="' + xOf(n) + '" y1="18" x2="' + xOf(n) + '" y2="40" stroke-dasharray="2 3"/>').join('') +
      '</g>' +
      '<circle cx="' + cx + '" cy="40" r="11" fill="none" stroke="#b0b0b0" stroke-width="1.5"/>' +
      '<text x="442" y="64" text-anchor="end" fill="#8a8a8a" font-family="IBM Plex Mono, monospace" font-size="11">floor ' + (floor || 0) + '</text>';
  }

  function excerptText(block) {
    return block.lines.map((line) => line.s).join('\n');
  }

  function renderCode() {
    const block = window.BACKEND_EXCERPTS[tab];
    els.codeBlock.replaceChildren();
    block.lines.forEach((line, i) => {
      const span = document.createElement('span');
      span.className = line.t;
      span.textContent = line.s;
      els.codeBlock.appendChild(span);
      if (i < block.lines.length - 1) els.codeBlock.appendChild(document.createTextNode('\n'));
    });
  }

  function setTab(id) {
    tab = id;
    document.querySelectorAll('[role="tab"]').forEach((btn) => {
      btn.setAttribute('aria-selected', btn.id === 'tab-' + id ? 'true' : 'false');
    });
    els.codePanel.setAttribute('aria-labelledby', 'tab-' + id);
    renderCode();
  }

  function num(v) {
    return typeof v === 'number' && isFinite(v) && v >= 0 && Math.floor(v) === v ? v : null;
  }

  function parse(j) {
    if (!j || typeof j !== 'object') return null;
    const visitor = num(j.tiers && j.tiers.visitor && j.tiers.visitor.count);
    const naughty = num(j.tiers && j.tiers.naughty && j.tiers.naughty.count);
    const thief = num(j.tiers && j.tiers.thief && j.tiers.thief.count);
    if (visitor === null || naughty === null || thief === null) return null;
    if (visitor === 0 && naughty === 0 && thief === 0) return null;
    const source = j.source === 'wild' ? 'wild' : 'lab';
    const deepest = Array.isArray(j.deepest) ? j.deepest.filter((row) => row && num(row.floor) !== null) : [];
    const events = Array.isArray(j.events) ? j.events.slice(0, 20) : [];
    return {
      source,
      updated_at: j.updated_at || null,
      visitor,
      naughty,
      thief,
      deepest,
      events,
    };
  }

  function fmt(n) {
    return n.toLocaleString('en-GB');
  }

  function familyLabel(row) {
    if (row && typeof row.label === 'string' && row.label.indexOf('self-identified as ') === 0) return row.label;
    if (row && typeof row.ua_family === 'string' && row.ua_family) return 'self-identified as ' + row.ua_family;
    return 'self-identified as unknown';
  }

  function tierName(tier) {
    if (tier === 'visitor') return 'Visitor';
    if (tier === 'naughty') return 'Naughty';
    if (tier === 'thief') return 'Thief';
    return 'Event';
  }

  function safeEvent(ev) {
    if (!ev || typeof ev !== 'object') return null;
    if (ev.ip || ev.visitor_hash || ev.user_agent || ev.ua) return null;
    const tier = ev.tier;
    const family = typeof ev.ua_family === 'string' ? ev.ua_family : '';
    const floor = ev.floor == null ? null : num(ev.floor);
    const ts = typeof ev.timestamp === 'string' ? ev.timestamp : '';
    return { tier, family, floor, ts };
  }

  function paintWait() {
    page.classList.add('wait');
    page.classList.toggle('lab', view === 'lab');
    els.nFell.textContent = ' ';
    els.nRules.textContent = ' ';
    els.nKey.textContent = ' ';
    els.diveText.textContent = ' ';
    els.keyStatus.classList.remove('on');
  }

  function paintLive(data) {
    page.classList.remove('wait');
    page.classList.toggle('lab', view === 'lab');
    const tag = view;
    els.srcFell.textContent = tag;
    els.srcRules.textContent = tag;
    els.srcKey.textContent = tag;
    els.nFell.textContent = fmt(data.visitor);
    els.nRules.textContent = fmt(data.naughty);
    els.nKey.textContent = fmt(data.thief);
    els.keyStatus.classList.toggle('on', data.thief > 0);
    const maxCount = Math.max(data.visitor, data.naughty, data.thief, 1);
    const scale = Math.max(maxCount, 16);
    drawBar(els.barFell, data.visitor / scale, 3);
    drawBar(els.barRules, data.naughty / scale, 3);
    drawBar(els.barKey, data.thief / scale, 3);
    const top = data.deepest.slice().sort((a, b) => b.floor - a.floor)[0];
    const maxFloor = top ? Math.max(top.floor, 1) : 1;
    const floor = top ? top.floor : 0;
    drawBar(els.barDive, floor / maxFloor, 2);
    drawDim(els.diveDim, maxFloor, floor);
    els.diveText.textContent = top
      ? 'floor ' + top.floor + ', ' + familyLabel(top)
      : ' ';
    const rows = data.events.map(safeEvent).filter(Boolean);
    els.eventList.replaceChildren();
    if (!rows.length) {
      els.feedEmpty.hidden = false;
    } else {
      els.feedEmpty.hidden = true;
      rows.forEach((ev) => {
        const li = document.createElement('li');
        const t = document.createElement('span');
        t.className = 't';
        t.textContent = ev.ts ? ev.ts.slice(11, 16) : '—';
        const tier = document.createElement('span');
        tier.className = 'tier';
        tier.textContent = tierName(ev.tier);
        const fam = document.createElement('span');
        fam.textContent = ev.family ? 'self-identified as ' + ev.family : 'self-identified as unknown';
        const fl = document.createElement('span');
        fl.className = 'f';
        fl.textContent = ev.floor == null ? '—' : 'fl ' + ev.floor;
        li.append(t, tier, fam, fl);
        els.eventList.appendChild(li);
      });
    }
  }

  function paint() {
    drawPix(els.codeHead, 'THE_TRAP.SRC');
    drawPix(els.feedHead, 'LIVE_FEED');
    drawHat(els.hat);
    drawDither(els.dither);
    const data = payload && payload.source === view ? payload : null;
    if (!data) paintWait();
    else paintLive(data);
  }

  function setView(next) {
    view = next;
    els.btnWild.setAttribute('aria-pressed', next === 'wild' ? 'true' : 'false');
    els.btnLab.setAttribute('aria-pressed', next === 'lab' ? 'true' : 'false');
    paint();
  }

  function tickAgo() {
    if (!updatedAt) {
      els.agoText.textContent = 'updated —';
      return;
    }
    const s = Math.max(0, Math.round((Date.now() - updatedAt) / 1000));
    els.agoText.textContent = 'updated ' + s + 's ago';
  }

  async function refresh() {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), TIMEOUT);
    try {
      const res = await fetch(STATS_URL, { signal: ctrl.signal, cache: 'no-store' });
      if (!res.ok) throw new Error('bad');
      const parsed = parse(await res.json());
      payload = parsed;
      if (parsed && parsed.updated_at) {
        const t = Date.parse(parsed.updated_at);
        updatedAt = isFinite(t) ? t : Date.now();
      } else if (parsed) {
        updatedAt = Date.now();
      }
      if (parsed && parsed.source === 'lab' && view === 'wild' && !els.btnLab.dataset.touched) {
        setView('lab');
        tickAgo();
        return;
      }
      paint();
      tickAgo();
    } catch (e) {
      payload = null;
      paintWait();
    } finally {
      clearTimeout(timer);
    }
  }

  const tabs = Array.from(document.querySelectorAll('[role="tab"]'));
  tabs.forEach((btn, i) => {
    btn.addEventListener('click', () => setTab(btn.id.replace('tab-', '')));
    btn.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft' && e.key !== 'Home' && e.key !== 'End') return;
      e.preventDefault();
      const next = e.key === 'Home' ? 0
        : e.key === 'End' ? tabs.length - 1
        : (i + (e.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
      tabs[next].focus();
      setTab(tabs[next].id.replace('tab-', ''));
    });
  });
  els.copyBtn.addEventListener('click', async () => {
    const text = excerptText(window.BACKEND_EXCERPTS[tab]);
    let ok = false;
    try {
      await navigator.clipboard.writeText(text);
      ok = true;
    } catch (e) {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.left = '-9999px';
      document.body.appendChild(ta);
      ta.select();
      try { ok = document.execCommand('copy'); } catch (err) {}
      ta.remove();
    }
    if (!ok) return;
    els.copyBtn.textContent = 'Copied';
    setTimeout(() => { els.copyBtn.textContent = 'Copy'; }, 1200);
  });
  els.btnWild.addEventListener('click', () => { els.btnLab.dataset.touched = '1'; setView('wild'); });
  els.btnLab.addEventListener('click', () => { els.btnLab.dataset.touched = '1'; setView('lab'); });

  setTab('robots');
  paint();
  refresh();
  setInterval(refresh, EVERY);
  setInterval(tickAgo, 1000);
  addEventListener('resize', paint);
  if (!reduce) {
    /* cursor blink is CSS-only and disabled under reduced motion */
  }
})();
