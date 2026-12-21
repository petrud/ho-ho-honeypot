(() => {
  const STATS_URL = window.STATS_URL || '/api/stats';
  const CFG = window.BACKEND_CONFIG || {};
  const FMT = window.BACKEND_FORMAT;
  const EVERY = 30000;
  const TIMEOUT = 8000;
  const reduceMq = matchMedia('(prefers-reduced-motion: reduce)');
  const page = document.getElementById('page');
  const phoneMq = matchMedia('(max-width:700px)');
  const WHITE = '#ffffff';
  const DIM = '#b0b0b0';
  const LINE = '#6a6a6a';
  const DITHER_LIGHT = '#e0e2e6';
  const DITHER_DARK = '#202224';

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
    codeNotes: document.getElementById('codeNotes'),
    codePanel: document.getElementById('codePanel'),
    excerptMeta: document.getElementById('excerptMeta'),
    copyBtn: document.getElementById('copyBtn'),
    repoWrap: document.getElementById('repoWrap'),
    repoLink: document.getElementById('repoLink'),
    agoLine: document.getElementById('agoLine'),
    agoText: document.getElementById('agoText'),
    labToggle: document.getElementById('labToggle'),
    btnWild: document.getElementById('btnWild'),
    btnLab: document.getElementById('btnLab'),
    sinceLine: document.getElementById('sinceLine'),
    nFell: document.getElementById('nFell'),
    nRules: document.getElementById('nRules'),
    nKey: document.getElementById('nKey'),
    probeLine: document.getElementById('probeLine'),
    barFell: document.getElementById('barFell'),
    barRules: document.getElementById('barRules'),
    scaleFell: document.getElementById('scaleFell'),
    scaleRules: document.getElementById('scaleRules'),
    visitBoard: document.getElementById('visitBoard'),
    floorBoard: document.getElementById('floorBoard'),
    visitEmpty: document.getElementById('visitEmpty'),
    floorEmpty: document.getElementById('floorEmpty'),
    eventList: document.getElementById('eventList'),
    feedEmpty: document.getElementById('feedEmpty'),
    keyStatus: document.getElementById('keyStatus'),
  };

  let view = 'wild';
  let payload = null;
  let updatedAt = 0;
  let fetchFailed = false;
  let tab = 'html';
  let ditherCells = [];
  let ditherSize = { w: 0, h: 0, dpr: 1 };
  let ditherFrame = 0;
  const labOk = FMT.labAllowed(location.search);

  if (labOk) els.labToggle.hidden = false;
  if (FMT.repoVisible(CFG.REPO_URL)) {
    els.repoWrap.hidden = false;
    els.repoLink.href = CFG.REPO_URL;
  }
  if (CFG.DEPLOY_TIME_UTC) {
    els.sinceLine.hidden = false;
    els.sinceLine.textContent = 'Live since ' + CFG.DEPLOY_TIME_UTC;
  } else {
    els.sinceLine.hidden = true;
    els.sinceLine.textContent = '';
  }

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
    ctx.fillStyle = WHITE;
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
    ctx.fillStyle = WHITE;
    ctx.fillRect(12, 2, 4, 4);
    for (let y = 0; y < cells.length; y++) {
      for (let x = 0; x < 14; x++) {
        if (cells[y][x] === '1') {
          ctx.fillStyle = (x + y) % 2 ? DIM : WHITE;
          ctx.fillRect(x * 2, y * 2 + 6, 2, 2);
        }
      }
    }
  }

  function buildDither(cv) {
    const phone = phoneMq.matches;
    const w = phone ? 28 : 56;
    const h = Math.max(document.documentElement.clientHeight, 640);
    const cell = phone ? 8 : 14;
    const dpr = Math.min(devicePixelRatio || 1, 2);
    cv.width = w * dpr;
    cv.height = h * dpr;
    cv.style.width = w + 'px';
    cv.style.height = h + 'px';
    ditherSize = { w, h, dpr };
    ditherCells = [];
    const cols = Math.ceil(w / cell);
    const rows = Math.ceil(h / cell);
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const edge = x / cols;
        const n = ((x * 17 + y * 31) ^ (x * y * 7)) & 255;
        if (n > 40 + edge * 200) continue;
        const light = ((x + y) & 1) === 0 || n < 80;
        ditherCells.push({
          x: x * cell,
          y: y * cell,
          cell,
          light,
          phase: (x * 0.73 + y * 1.17) % (Math.PI * 2),
          speed: 1.125 + ((x * 3 + y * 5) % 7) * 0.1,
        });
      }
    }
    drawDitherFrame(performance.now());
  }

  function drawDitherFrame(now) {
    const cv = els.dither;
    const ctx = cv.getContext('2d');
    const { w, h, dpr } = ditherSize;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, w, h);
    const t = now / 1000;
    const still = reduceMq.matches;
    ditherCells.forEach((cell) => {
      const pulse = 0.5 + 0.5 * Math.sin(t * cell.speed + cell.phase);
      const travel = 0.5 + 0.5 * Math.sin(t * 1.4375 - cell.y * 0.045 + cell.x * 0.08);
      const wave = still ? 1 : Math.max(0, 0.18 + 1.025 * (0.55 * pulse + 0.45 * travel) - 0.205);
      ctx.globalAlpha = cell.light ? wave : 0.28 + 0.69 * wave;
      ctx.fillStyle = cell.light ? DITHER_LIGHT : DITHER_DARK;
      ctx.fillRect(cell.x, cell.y, cell.cell, cell.cell);
    });
    ctx.globalAlpha = 1;
  }

  function tickDither(now) {
    ditherFrame = 0;
    if (reduceMq.matches) {
      drawDitherFrame(now);
      return;
    }
    if (!document.hidden) drawDitherFrame(now);
    ditherFrame = requestAnimationFrame(tickDither);
  }

  function startDither() {
    if (ditherFrame) return;
    ditherFrame = requestAnimationFrame(tickDither);
  }

  function drawSquares(cv, filled, rows) {
    const w = Math.max(120, cv.clientWidth || cv.parentElement.clientWidth || 280);
    const sq = phoneMq.matches ? 8 : 10;
    const gap = 3;
    const rowGap = 1;
    const cols = Math.max(8, Math.floor((w + gap) / (sq + gap)));
    const needRows = Math.max(rows, Math.ceil(Math.max(filled, 1) / cols));
    const h = needRows * sq + (needRows - 1) * rowGap;
    const dpr = Math.min(devicePixelRatio || 1, 2);
    cv.width = w * dpr;
    cv.height = h * dpr;
    cv.style.width = w + 'px';
    cv.style.height = h + 'px';
    const ctx = cv.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const total = cols * needRows;
    for (let i = 0; i < total; i++) {
      const c = i % cols;
      const r = Math.floor(i / cols);
      const x = c * (sq + gap);
      const y = r * (sq + rowGap);
      ctx.fillStyle = i < filled ? WHITE : '#6e6e6e';
      ctx.fillRect(x, y, sq, sq);
    }
  }

  function paintMetric(count, numEl, barEl, scaleEl, rows) {
    const scale = FMT.barScale(count);
    const filled = FMT.filledSquares(count, scale);
    numEl.textContent = count.toLocaleString('en-GB');
    drawSquares(barEl, filled, rows);
    scaleEl.textContent = FMT.scaleLabel(scale);
  }

  function paintBoard(listEl, emptyEl, rows, scoreOf, scoreText) {
    listEl.replaceChildren();
    const top = rows.slice(0, 3);
    emptyEl.hidden = top.length > 0;
    if (!top.length) return;
    const lead = Math.max(scoreOf(top[0]), 1);
    top.forEach((row, i) => {
      const li = document.createElement('li');
      const rank = document.createElement('span');
      rank.className = 'rank';
      rank.textContent = String(i + 1);
      const who = document.createElement('span');
      who.className = 'who';
      const bot = document.createElement('span');
      bot.className = 'bot';
      bot.textContent = FMT.familyLabel(row);
      who.appendChild(bot);
      const lab = FMT.labName(row);
      if (lab) {
        const labEl = document.createElement('span');
        labEl.className = 'lab';
        labEl.textContent = lab;
        who.appendChild(labEl);
      }
      const score = document.createElement('span');
      score.className = 'score';
      score.textContent = scoreText(row);
      const bar = document.createElement('canvas');
      bar.className = 'bar';
      bar.height = 10;
      bar.setAttribute('aria-hidden', 'true');
      li.append(rank, who, score, bar);
      listEl.appendChild(li);
      const filled = Math.max(1, Math.round((scoreOf(row) / lead) * 24));
      drawSquares(bar, filled, 1);
    });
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
    els.codeNotes.replaceChildren();
    (block.notes || []).forEach((note) => {
      const li = document.createElement('li');
      li.textContent = note;
      els.codeNotes.appendChild(li);
    });
    els.excerptMeta.textContent = FMT.repoVisible(CFG.REPO_URL)
      ? 'Excerpt from ' + block.file + ', commit ' + block.commit
      : 'Excerpt from ' + block.file;
  }

  function setTab(id) {
    tab = id;
    document.querySelectorAll('[role="tab"]').forEach((btn) => {
      btn.setAttribute('aria-selected', btn.id === 'tab-' + id ? 'true' : 'false');
    });
    els.codePanel.setAttribute('aria-labelledby', 'tab-' + id);
    renderCode();
  }

  function fmtTime(ts) {
    if (!ts) return '—';
    const t = Date.parse(ts);
    if (!isFinite(t)) return ts.slice(11, 16) || '—';
    return new Date(t).toISOString().slice(11, 16);
  }

  function tierName(tier, floor) {
    if (tier === 'visitor') return 'Visitor';
    if (tier === 'naughty') return 'Naughty';
    if (tier === 'thief') return 'Thief';
    if (tier === 'probe') return 'Probe';
    if (tier === 'curious') return 'Curious';
    if (tier === 'opened the admin page' || tier === 'opened a floor') return tier;
    if (!tier) return floor == null ? 'opened the admin page' : 'opened a floor';
    return tier;
  }

  function paintWait() {
    page.classList.add('wait');
    page.classList.toggle('lab', view === 'lab');
    els.nFell.textContent = ' ';
    els.nRules.textContent = ' ';
    els.nKey.textContent = '0';
    els.visitBoard.replaceChildren();
    els.floorBoard.replaceChildren();
    els.visitEmpty.hidden = true;
    els.floorEmpty.hidden = true;
    els.keyStatus.classList.remove('on');
    const note = document.querySelector('.waitnote');
    if (note) {
      note.textContent = view === 'lab'
        ? 'The counter stays blank until the stats service returns a real lab count.'
        : 'The counter stays blank until the stats service returns a real wild count.';
    }
  }

  function paintLive(data) {
    page.classList.remove('wait');
    page.classList.toggle('lab', view === 'lab');
    paintMetric(data.visitor, els.nFell, els.barFell, els.scaleFell, 3);
    paintMetric(data.naughty, els.nRules, els.barRules, els.scaleRules, 3);
    els.nKey.textContent = data.thief.toLocaleString('en-GB');
    els.keyStatus.classList.toggle('on', data.thief > 0);
    if (els.probeLine) {
      els.probeLine.textContent = 'Scanner probes: ' + data.probes.toLocaleString('en-GB') + ' (not bots in the chimney)';
    }
    const families = data.families && data.families.length ? data.families : data.deepest;
    paintBoard(
      els.visitBoard,
      els.visitEmpty,
      FMT.topVisits(families, 3),
      (row) => row.visits,
      (row) => row.visits.toLocaleString('en-GB'),
    );
    paintBoard(
      els.floorBoard,
      els.floorEmpty,
      FMT.topFloors(families, 3),
      (row) => row.floor,
      (row) => 'floor ' + row.floor,
    );
    const rows = data.events.map(FMT.safeEvent).filter(Boolean);
    els.eventList.replaceChildren();
    els.feedEmpty.hidden = true;
    if (rows.length) {
      rows.forEach((ev) => {
        const li = document.createElement('li');
        const t = document.createElement('span');
        t.className = 't';
        t.textContent = fmtTime(ev.ts);
        const tier = document.createElement('span');
        tier.className = 'tier';
        tier.textContent = tierName(ev.tier, ev.floor);
        const fam = document.createElement('span');
        fam.textContent = FMT.familyLabel(ev);
        const fl = document.createElement('span');
        fl.className = 'f';
        fl.textContent = ev.floor == null ? '—' : 'deepest floor ' + ev.floor;
        li.append(t, tier, fam, fl);
        els.eventList.appendChild(li);
      });
    }
  }

  function paint() {
    drawPix(els.codeHead, 'THE_TRAP.SRC');
    drawPix(els.feedHead, 'LIVE_FEED');
    drawHat(els.hat);
    buildDither(els.dither);
    startDither();
    const data = payload && payload.source === view && !payload.empty ? payload : null;
    if (!data) paintWait();
    else paintLive(data);
  }

  function setView(next) {
    view = next === 'lab' && labOk ? 'lab' : 'wild';
    els.btnWild.setAttribute('aria-pressed', view === 'wild' ? 'true' : 'false');
    els.btnLab.setAttribute('aria-pressed', view === 'lab' ? 'true' : 'false');
    paint();
  }

  function tickAgo() {
    const closed = payload && payload.trap_status === 'closed';
    const text = FMT.freshnessText({
      now: Date.now(),
      updatedAt,
      failed: fetchFailed,
      closed,
      reopensAt: payload && payload.reopens_at,
    });
    els.agoText.textContent = text;
    els.agoLine.classList.toggle('offline', text.indexOf('OFFLINE') === 0);
    els.agoLine.classList.toggle('closed', text.indexOf('CHIMNEY CLOSED') === 0);
  }

  async function refresh() {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), TIMEOUT);
    try {
      const res = await fetch(STATS_URL, { signal: ctrl.signal, cache: 'no-store' });
      if (!res.ok) throw new Error('bad');
      const parsed = FMT.parseStats(await res.json());
      if (!parsed) throw new Error('bad');
      payload = parsed;
      fetchFailed = false;
      if (parsed.updated_at) {
        const t = Date.parse(parsed.updated_at);
        updatedAt = isFinite(t) && t > 0 ? t : Date.now();
      } else {
        updatedAt = Date.now();
      }
      paint();
      tickAgo();
    } catch (e) {
      fetchFailed = true;
      paint();
      tickAgo();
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
  els.btnWild.addEventListener('click', () => setView('wild'));
  els.btnLab.addEventListener('click', () => setView('lab'));

  setTab('html');
  paint();
  refresh();
  setInterval(refresh, EVERY);
  setInterval(tickAgo, 1000);
  addEventListener('resize', paint);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) startDither();
  });
})();
