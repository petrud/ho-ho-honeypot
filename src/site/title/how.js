/* Cabin for How it works. Only the fire behind Santa animates, and only gently. */
(() => {
  const L = window.HOW_LAYOUT;
  if (!L) return;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const howBtn = document.getElementById('bHow');
  const repo = (window.TITLE_CONFIG && window.TITLE_CONFIG.REPO_URL) || '';
  const repoReady = /^https?:\/\//.test(repo);
  const fires = L.fires || (L.fire ? [L.fire] : []);

  const root = document.createElement('div');
  root.id = 'how';
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.setAttribute('aria-labelledby', 'howTitle');
  root.innerHTML = `
    <div id="howScene">
      <div id="howStage">
        <img id="howBg" alt="">
        ${fires.map((_, i) => `<div class="howFlame" id="howFire${i}"><img alt=""><img alt=""><img alt=""></div>`).join('')}
        <img id="howSanta" alt="A glossy latex Santa lying by the fireplace, laughing">
      </div>
    </div>
    <div id="howCard">
      <div id="howCardBg"></div>
    </div>
    <div id="howText">
            <h2 id="howTitle">How it works</h2>
            <h3>The idea.</h3>
            <p>Researchers at Tracebit found that AI attack agents given a hacking task would stop to play games, even forgetting their mission.</p>
            <h3>The trap.</h3>
            <p>This site hides a bottomless chimney of web pages. A bot that ignores robots.txt, the site’s "keep out" sign, follows an invisible link and falls through floor after floor. Each page loads slowly. There is no bottom. Along the way it finds a fake Santa key, and any bot that tries to use it sets off an alarm.</p>
            <h3>Built to catch as many as possible.</h3>
            <p>Everything on the server is tuned to attract crawlers and agents and keep them busy as long as possible: bait names that sound valuable ("Rudolph’s Root Access" is one), pages that never end, and a speed limit per visitor so the chimney can’t be abused.</p>
            <h3>The counter.</h3>
            <p>The live counter shows how many bots are trapped in the chimney. If the count is not ready yet, it says counting starts soon. Lab tests are always shown separately.</p>
            <h3>The game.</h3>
            <p>Bots don’t see this game. They crawl the pages in code. The game is the human version of that fall, with a bottom, a hearth and a golden key.</p>
            <h3>Why share it.</h3>
            <p>Crawlers find sites through links. The more this page is linked and shared, the more bots find the chimney.</p>
            <p id="howBuilt">Built on: <a href="https://agentic.tracebit.com/agents-play-games/" target="_blank" rel="noopener noreferrer">Tracebit, "Agents Play Games" (Dec 2026)</a> · <a href="https://arxiv.org/abs/2411.02391" target="_blank" rel="noopener noreferrer">Zhang, Yu &amp; Yang, "Attacking Vision-Language Computer Agents via Pop-ups", ACL 2025 (arXiv 2411.02391)</a> · <a href="https://www.microsoft.com/en-us/research/blog/magentic-marketplace-an-open-source-simulation-environment-for-studying-agentic-markets/" target="_blank" rel="noopener noreferrer">Microsoft Research, Magentic Marketplace (Nov 2025)</a> · <a href="https://blog.cloudflare.com/ai-labyrinth/" target="_blank" rel="noopener noreferrer">Cloudflare, AI Labyrinth (Mar 2025)</a>.</p>
            ${repoReady ? `<p id="howSource"><a href="${repo}" target="_blank" rel="noopener noreferrer">Source code</a></p>` : ''}
    </div>
    <div id="howScroll" aria-hidden="true" title="Scroll for more">↓</div>
    <button id="howClose" type="button">close</button>`;
  document.body.appendChild(root);

  const stage = root.querySelector('#howStage');
  const bg = root.querySelector('#howBg');
  const flameEls = fires.map((_, i) => {
    const el = root.querySelector('#howFire' + i);
    const imgs = [...el.querySelectorAll('img')];
    imgs.forEach((im, n) => { if (!n) im.className = 'on'; });
    return { el, imgs, cur: 0, spec: fires[i] };
  });
  const santa = root.querySelector('#howSanta');
  const card = root.querySelector('#howCard');
  const cardBg = root.querySelector('#howCardBg');
  const text = root.querySelector('#howText');
  const scrollHint = root.querySelector('#howScroll');
  const closeBtn = root.querySelector('#howClose');

  const FIRE_SCALE = 1.4;   // 40% bigger than the laid-out fireplace flames
  const put = (el, o, k) => { el.style.left = (o.x * k) + 'px'; el.style.top = (o.y * k) + 'px'; el.style.width = (o.w * k) + 'px'; el.style.height = (o.h * k) + 'px'; };
  function placeCabin(k) {
    put(bg, L.bg, k); put(santa, L.santa, k);
    flameEls.forEach(f => {
      const o = f.spec, w = o.w * FIRE_SCALE, h = o.h * FIRE_SCALE;
      put(f.el, { x: o.x - (w - o.w) / 2, y: o.y - (h - o.h), w, h }, k);
    });
    stage.style.width = (L.canvas.w * k) + 'px';
    stage.style.height = (L.canvas.h * k) + 'px';
  }
  placeCabin(1);

  let open = false, looping = false, last = 0, tFire = 0, howRaf = 0;
  let W = 0, H = 0, scale = 1, ox = 0, oy = 0;
  const rand = Math.random, rr = (a, b) => a + rand() * (b - a);

  function syncScrollHint() {
    if (!scrollHint) return;
    const canScroll = text.scrollHeight - text.clientHeight > 8;
    const atBottom = text.scrollTop + text.clientHeight >= text.scrollHeight - 8;
    const show = open && canScroll && !atBottom;
    scrollHint.classList.toggle('show', show);
    if (!show) return;
    const box = text.getBoundingClientRect();
    scrollHint.style.left = Math.round(box.left + box.width / 2) + 'px';
    scrollHint.style.top = Math.round(box.bottom - 28) + 'px';
  }

  function layout() {
    W = innerWidth; H = innerHeight;
    const reserve = 96;
    if (W <= 700) {
      scale = W / L.canvas.w;
      ox = 0;
      oy = 8;
      placeCabin(scale);
      stage.style.transform = `translate(${ox}px,${oy}px)`;
      const cabinBottom = oy + L.canvas.h * scale;
      const cardTop = cabinBottom + 6;
      const cardH = Math.max(220, H - cardTop - 72);
      card.style.left = '10px';
      card.style.top = cardTop + 'px';
      card.style.width = (W - 20) + 'px';
      card.style.height = cardH + 'px';
      text.style.left = '28px';
      text.style.top = (cardTop + 22) + 'px';
      text.style.width = (W - 56) + 'px';
      text.style.height = (cardH - 40) + 'px';
      text.style.fontSize = '15px';
      closeBtn.style.top = Math.round(H - 60) + 'px';
      syncScrollHint();
      return;
    }
    scale = Math.min(W / L.canvas.w, (H - reserve) / L.canvas.h);
    ox = (W - L.canvas.w * scale) / 2;
    oy = Math.max(8, (H - reserve - L.canvas.h * scale) / 2);
    placeCabin(scale);
    stage.style.transform = `translate(${ox}px,${oy}px)`;
    card.style.left = (ox + L.card.x * scale) + 'px';
    card.style.top = (oy + L.card.y * scale) + 'px';
    card.style.width = (L.card.w * scale) + 'px';
    card.style.height = (L.card.h * scale) + 'px';
    const padX = L.card.w * 0.1 * scale, padY = L.card.h * 0.12 * scale;
    text.style.left = (ox + L.card.x * scale + padX) + 'px';
    text.style.top = (oy + L.card.y * scale + padY) + 'px';
    text.style.width = (L.card.w * scale - padX * 2) + 'px';
    text.style.height = (L.card.h * scale - padY * 2) + 'px';
    const body = Math.max(14, Math.min(18, L.card.w * scale * 0.018));
    text.style.fontSize = body + 'px';
    const cabinBottom = oy + L.canvas.h * scale;
    const gapTop = cabinBottom;
    const gapBot = H - 8;
    const btnH = closeBtn.offsetHeight || 48;
    closeBtn.style.top = Math.round(gapTop + Math.max(6, (gapBot - gapTop - btnH) / 2)) + 'px';
    syncScrollHint();
  }

  function swapFire() {
    flameEls.forEach(f => {
      f.cur = (f.cur + 1) % f.imgs.length;
      f.imgs.forEach((im, i) => { im.className = i === f.cur ? 'on' : ''; });
      f.el.style.transform = '';
    });
  }

  function stopHowLoop() {
    looping = false;
    if (howRaf) cancelAnimationFrame(howRaf);
    howRaf = 0;
  }

  function frame(now) {
    howRaf = 0;
    if (!open || document.hidden) { looping = false; return; }
    looping = true;
    howRaf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000 || 0); last = now;
    const fps = reduce ? 1 : 2;
    tFire += dt; if (tFire >= 1 / fps) { tFire = 0; swapFire(); }
  }

  function focusables() {
    return [...root.querySelectorAll('button, a[href]')].filter(el => !el.hidden && el.offsetParent !== null);
  }

  function loadHowArt() {
    if (bg.getAttribute('src') !== L.bg.src) bg.src = L.bg.src;
    if (santa.getAttribute('src') !== L.santa.src) santa.src = L.santa.src;
    flameEls.forEach(f => {
      f.imgs.forEach((im, n) => {
        const src = f.spec.frames[n];
        if (im.getAttribute('src') !== src) im.src = src;
      });
    });
    if (cardBg) cardBg.style.backgroundImage = 'url(how/card.webp)';
  }

  function releaseHowArt() {
    const drop = (im) => { im.removeAttribute('src'); im.removeAttribute('srcset'); };
    drop(bg); drop(santa);
    flameEls.forEach(f => f.imgs.forEach(drop));
    if (cardBg) cardBg.style.backgroundImage = 'none';
  }

  function openHow() {
    if (open) return;
    loadHowArt();
    open = true; root.classList.add('open'); document.body.classList.add('how-open');
    window.dispatchEvent(new CustomEvent('title:how-open'));
    layout(); last = performance.now();
    text.scrollTop = 0;
    syncScrollHint();
    if (!looping) howRaf = requestAnimationFrame(frame);
    closeBtn.focus();
  }

  function closeHow() {
    if (!open) return;
    open = false; root.classList.remove('open'); document.body.classList.remove('how-open');
    stopHowLoop();
    releaseHowArt();
    window.dispatchEvent(new CustomEvent('title:how-close'));
    howBtn.focus();
  }

  howBtn.addEventListener('click', e => { e.stopPropagation(); openHow(); });
  addEventListener('title:how', openHow);
  closeBtn.addEventListener('click', closeHow);
  root.addEventListener('click', e => {
    if (e.target === root || e.target.id === 'howScene' || e.target.id === 'howStage' || e.target.id === 'howBg' || e.target.id === 'howSanta') closeHow();
  });
  card.addEventListener('click', e => e.stopPropagation());
  text.addEventListener('click', e => e.stopPropagation());
  addEventListener('keydown', e => {
    if (!open) return;
    if (e.key === 'Escape') { e.preventDefault(); closeHow(); return; }
    if (e.key !== 'Tab') return;
    const list = focusables(); if (!list.length) return;
    const first = list[0], lastEl = list[list.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); lastEl.focus(); }
    else if (!e.shiftKey && document.activeElement === lastEl) { e.preventDefault(); first.focus(); }
  });
  text.addEventListener('scroll', syncScrollHint, { passive: true });
  let howResize = 0;
  addEventListener('resize', () => { if (!open) return; clearTimeout(howResize); howResize = setTimeout(layout, 120); });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { stopHowLoop(); return; }
    if (open && !looping) { last = performance.now(); howRaf = requestAnimationFrame(frame); }
  });
})();
