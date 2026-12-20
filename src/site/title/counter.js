/* Live counter for the title entry flow.
   The brief’s COUNTER section was not included, so this uses the project’s
   public wording: “bots trapped in the chimney”, or “counting starts soon”
   when /api/stats is empty, zero or unreachable. Never invents a number. */
(() => {
  const soon = 'counting starts soon';
  const nodes = () => [document.getElementById('counter'), document.getElementById('introCount')].filter(Boolean);
  const num = (v) => (typeof v === 'number' && isFinite(v) && v >= 0 && Math.floor(v) === v ? v : null);

  function paint(text, isSoon) {
    for (const el of nodes()) {
      el.textContent = text;
      el.classList.toggle('soon', !!isSoon);
    }
  }

  function sentence(n, lab) {
    const base = n.toLocaleString('en-GB') + (n === 1 ? ' bot trapped in the chimney' : ' bots trapped in the chimney');
    return lab ? base + ' (test data)' : base;
  }

  async function poll() {
    try {
      const r = await fetch('/api/stats', { cache: 'no-store', credentials: 'omit' });
      if (!r.ok) throw 0;
      const j = await r.json();
      const bots = num(j && j.tiers && j.tiers.visitor && j.tiers.visitor.count);
      if (bots === null || bots === 0) paint(soon, true);
      else paint(sentence(bots, j.source !== 'wild'), false);
    } catch (e) {
      paint(soon, true);
    }
    setTimeout(poll, 30000);
  }

  paint(soon, true);
  poll();
})();
