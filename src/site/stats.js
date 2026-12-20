/* Shared live counter for the start page and the game.
   Polls GET /api/stats every 30 s. Uses only tiers.visitor.count for the number.
   Reads source only to show the same "test data" tag on lab or staging numbers.
   Never invents, estimates or extrapolates a count. */
(function () {
  const URL_ = window.STATS_URL || '/api/stats';
  const EVERY = 30000;
  const TIMEOUT = 8000;
  const ROLL_MS = 1500;
  const C = window.STATS_COPY || {};
  const soon = C.soon || 'counting starts soon';
  const testLabel = C.test || 'test data';
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const el = {
    p: document.getElementById('stats'),
    n: document.getElementById('statsNum'),
    t: document.getElementById('statsTitle'),
    s: document.getElementById('statsNote'),
    h: document.getElementById('statsHum'),
  };
  let timer = 0;
  let last = null;
  let shown = null;
  let roll = 0;

  const num = (v) => (typeof v === 'number' && isFinite(v) && v >= 0 && Math.floor(v) === v ? v : null);

  function parse(j) {
    if (!j || typeof j !== 'object') return null;
    const bots = num(j.tiers && j.tiers.visitor && j.tiers.visitor.count);
    if (bots === null || bots === 0) return null;
    return { bots, lab: j.source !== 'wild' };
  }

  function stopRoll() {
    if (roll) cancelAnimationFrame(roll);
    roll = 0;
  }

  function writeNumber(n) {
    if (!el.n) return;
    el.n.classList.remove('soon');
    el.n.textContent = n.toLocaleString('en-GB');
    shown = n;
  }

  function paintSoon() {
    if (!el.n) return;
    stopRoll();
    el.n.classList.add('soon');
    el.n.textContent = soon;
    shown = null;
    if (el.s) el.s.hidden = true;
    if (el.h) el.h.hidden = true;
  }

  function paintLab(lab) {
    if (!el.s) return;
    el.s.hidden = !lab;
    el.s.textContent = testLabel;
  }

  function paint(d, animate) {
    if (!el.p || !el.n) return;
    if (el.t && C.title) el.t.textContent = C.title;
    if (el.h) el.h.hidden = true;
    if (!d) {
      paintSoon();
      return;
    }
    paintLab(d.lab);
    const from = shown;
    if (!animate || reduce || from === null || d.bots <= from) {
      stopRoll();
      writeNumber(d.bots);
      return;
    }
    stopRoll();
    const started = performance.now();
    const tick = (now) => {
      const k = Math.min(1, (now - started) / ROLL_MS);
      writeNumber(Math.round(from + (d.bots - from) * k));
      if (k < 1) roll = requestAnimationFrame(tick);
      else roll = 0;
    };
    roll = requestAnimationFrame(tick);
  }

  async function poll() {
    clearTimeout(timer);
    if (!document.hidden) {
      const ac = new AbortController();
      const to = setTimeout(() => ac.abort(), TIMEOUT);
      try {
        const r = await fetch(URL_, { signal: ac.signal, cache: 'no-store', credentials: 'omit' });
        if (!r.ok) throw 0;
        const d = parse(await r.json());
        if (!d) {
          last = null;
          paint(null, false);
        } else {
          const rising = last !== null && d.bots > last.bots;
          last = d;
          paint(d, rising);
        }
      } catch (e) {
        if (last) paint(last, false);
        else paint(null, false);
      } finally {
        clearTimeout(to);
      }
    }
    timer = setTimeout(poll, EVERY);
  }

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) poll();
  });
  paint(null, false);
  poll();
})();
