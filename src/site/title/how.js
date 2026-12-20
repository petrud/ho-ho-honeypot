/* Animated cabin for How it works. Runs only while the screen is open and the tab is visible. */
(() => {
  const L = window.HOW_LAYOUT;
  if (!L) return;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const howBtn = document.getElementById('bHow');
  const repo = (window.TITLE_CONFIG && window.TITLE_CONFIG.REPO_URL) || '#';

  const root = document.createElement('div');
  root.id = 'how';
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.setAttribute('aria-labelledby', 'howTitle');
  root.innerHTML = `
    <div id="howScene">
      <div id="howStage">
        <img id="howBg" alt="">
        <div id="howFire"><img alt=""><img alt=""><img alt=""></div>
        <div id="howLightMul"></div>
        <div id="howLightScr"></div>
        <canvas id="howEmbers" aria-hidden="true"></canvas>
        <img id="howSanta" alt="A glossy latex Santa lying by the fireplace, laughing">
        <img id="howGlow" alt="">
      </div>
    </div>
    <div id="howCard">
      <div id="howCardBg"></div>
    </div>
    <div id="howText">
            <h2 id="howTitle">How it works</h2>
            <h3>The idea.</h3>
            <p>Researchers at Tracebit found that AI attack agents given a hacking task would stop to play games, even forgetting their mission. Agents took about 2.7 times longer and completed 21% fewer objectives. We took that idea and built it for Christmas.</p>
            <h3>The trap.</h3>
            <p>This site hides a bottomless chimney of web pages. A bot that ignores robots.txt, the site’s "keep out" sign, follows an invisible link and falls through floor after floor. Each page loads slowly. There is no bottom. Along the way it finds a fake Santa key, and any bot that tries to use it sets off an alarm.</p>
            <h3>Built to catch as many as possible.</h3>
            <p>Everything on the server is tuned to attract crawlers and agents and keep them busy as long as possible: bait names that sound valuable ("Rudolph’s Root Access" is one), pages that never end, and a speed limit per visitor so the chimney can’t be abused.</p>
            <h3>The counter.</h3>
            <p>It shows three honest numbers: bots that fell in, bots that ignored Santa’s rules, and bots that tried the fake key. Bot names are self-reported and can be faked. Lab tests are always shown separately.</p>
            <h3>The game.</h3>
            <p>Bots don’t see this game. They crawl the pages in code. The game is the human version of that fall, with a bottom, a hearth and a golden key.</p>
            <h3>Why share it.</h3>
            <p>Crawlers find sites through links. The more this page is linked and shared, the more bots find the chimney.</p>
            <h3>Be honest about the limits.</h3>
            <p>It slows bots down and raises alarms earlier. It can’t stop scammers or protect your phone. For that: hang up and call back on a number you know, never pay with gift cards, and agree a family code word.</p>
            <p id="howBuilt">Built on: <a href="https://agentic.tracebit.com/agents-play-games/" target="_blank" rel="noopener noreferrer">Tracebit, "Agents Play Games" (Dec 2026)</a> · <a href="https://arxiv.org/abs/2411.02391" target="_blank" rel="noopener noreferrer">Zhang, Yu &amp; Yang, "Attacking Vision-Language Computer Agents via Pop-ups", ACL 2025 (arXiv 2411.02391)</a> · <a href="https://www.microsoft.com/en-us/research/blog/magentic-marketplace-an-open-source-simulation-environment-for-studying-agentic-markets/" target="_blank" rel="noopener noreferrer">Microsoft Research, Magentic Marketplace (Nov 2025)</a> · <a href="https://blog.cloudflare.com/ai-labyrinth/" target="_blank" rel="noopener noreferrer">Cloudflare, AI Labyrinth (Mar 2025)</a>.</p>
            <p id="howSource"><a href="${repo}" target="_blank" rel="noopener noreferrer">Source code</a></p>
    </div>
    <div id="howFrame" aria-hidden="true"></div>
    <button id="howClose" type="button">close</button>`;
  document.body.appendChild(root);

  const stage = root.querySelector('#howStage');
  const bg = root.querySelector('#howBg');
  const fire = root.querySelector('#howFire');
  const fireImgs = [...fire.querySelectorAll('img')];
  const lightMul = root.querySelector('#howLightMul');
  const lightScr = root.querySelector('#howLightScr');
  const embersCv = root.querySelector('#howEmbers');
  const santa = root.querySelector('#howSanta');
  const glow = root.querySelector('#howGlow');
  const card = root.querySelector('#howCard');
  const cardBg = root.querySelector('#howCardBg');
  const text = root.querySelector('#howText');
  const closeBtn = root.querySelector('#howClose');
  const ectx = embersCv.getContext('2d');

  bg.src = L.bg.src;
  fireImgs.forEach((im, i) => { im.src = L.fire.frames[i]; if (!i) im.className = 'on'; });
  santa.src = L.santa.src;
  glow.src = L.santa.glow;

  const boil = ['how/bg.webp', 'how/bg_boil_1.webp', 'how/bg_boil_2.webp', 'how/bg_boil_3.webp'];
  const put = (el, o) => { el.style.left = o.x + 'px'; el.style.top = o.y + 'px'; el.style.width = o.w + 'px'; el.style.height = o.h + 'px'; };
  put(bg, L.bg); put(fire, L.fire); put(santa, L.santa); put(glow, L.santa);
  lightMul.style.cssText = 'left:0;top:0;width:' + L.canvas.w + 'px;height:' + L.canvas.h + 'px';
  lightScr.style.cssText = lightMul.style.cssText;
  stage.style.width = L.canvas.w + 'px';
  stage.style.height = L.canvas.h + 'px';

  let open = false, looping = false, last = 0, tFire = 0, tBoil = 0, fireI = 0, boilI = 0;
  let fireRand = 0.5, phone = false, W = 0, H = 0, scale = 1, ox = 0, oy = 0;
  let embersOn = true, boilOn = true, frameMs = 0, samples = 0;
  const embers = [];
  const COLS = ['#e2434b', '#f39a4c', '#f7d84a', '#f2c14e'];
  const rand = Math.random, rr = (a, b) => a + rand() * (b - a);

  function layout() {
    W = innerWidth; H = innerHeight; phone = W < 700;
    const sx = W / L.canvas.w, sy = H / L.canvas.h;
    scale = phone ? Math.max(sx, sy) : Math.min(sx, sy);
    ox = (W - L.canvas.w * scale) / 2;
    oy = (H - L.canvas.h * scale) / 2;
    stage.style.transform = `translate(${ox}px,${oy}px) scale(${scale})`;
    const d = Math.min(devicePixelRatio || 1, 2);
    embersCv.width = L.canvas.w * d; embersCv.height = L.canvas.h * d;
    ectx.setTransform(d, 0, 0, d, 0, 0);
    if (!phone) {
      card.style.left = (ox + L.card.x * scale) + 'px';
      card.style.top = (oy + L.card.y * scale) + 'px';
      card.style.width = (L.card.w * scale) + 'px';
      card.style.height = (L.card.h * scale) + 'px';
      const padX = L.card.w * 0.12 * scale, padY = L.card.h * 0.14 * scale;
      text.style.left = (ox + L.card.x * scale + padX) + 'px';
      text.style.top = (oy + L.card.y * scale + padY) + 'px';
      text.style.width = (L.card.w * scale - padX * 2) + 'px';
      text.style.height = (L.card.h * scale - padY * 2) + 'px';
    } else {
      card.style.left = ''; card.style.top = ''; card.style.width = ''; card.style.height = '';
      text.style.left = ''; text.style.top = ''; text.style.width = ''; text.style.height = '';
    }
  }

  function spawn() {
    const x = L.fire.x + L.fire.w * rr(0.3, 0.7);
    const y = L.fire.y + L.fire.h * rr(0.15, 0.45);
    embers.push({ x, y, vx: rr(-18, 18), vy: -rr(28, 70), life: 0, max: rr(1.1, 2.4), r: rr(1.3, 2.8), c: COLS[Math.floor(rand() * 4)], ph: rand() * 6 });
  }

  function drawEmbers(dt) {
    const target = phone ? 6 : 12;
    if (embersOn && !reduce && embers.length < target && rand() < 0.45) spawn();
    ectx.clearRect(0, 0, L.canvas.w, L.canvas.h);
    if (!embersOn || reduce) return;
    for (let i = embers.length - 1; i >= 0; i--) {
      const e = embers[i]; e.life += dt; if (e.life > e.max) { embers.splice(i, 1); continue; }
      e.x += (e.vx + Math.sin(e.life * 3 + e.ph) * 16) * dt; e.y += e.vy * dt;
      ectx.globalAlpha = Math.min(1, e.life * 5) * (1 - e.life / e.max);
      ectx.fillStyle = e.c;
      ectx.beginPath(); ectx.ellipse(e.x, e.y, e.r, e.r * 1.4, 0.3, 0, 6.3); ectx.fill();
    }
    ectx.globalAlpha = 1;
  }

  function swapFire() {
    fireRand = rand();
    fireI = (fireI + 1) % fireImgs.length;
    fireImgs.forEach((im, i) => { im.className = i === fireI ? 'on' : ''; });
    if (reduce) { fire.style.transform = ''; }
    else {
      const jx = rr(-4, 4), jy = rr(-4, 4), sc = 1 + rr(-0.03, 0.03), deg = rr(-2, 2);
      fire.style.transform = `translate(${jx}px,${jy}px) rotate(${deg}deg) scale(${sc})`;
    }
    lightMul.style.opacity = String(0.28 + fireRand * 0.22);
    lightScr.style.opacity = String(0.32 + fireRand * 0.28);
    glow.style.opacity = String(0.55 + fireRand * 0.4);
  }

  function frame(now) {
    if (!open || document.hidden) { looping = false; return; }
    looping = true;
    requestAnimationFrame(frame);
    const t0 = performance.now();
    const dt = Math.min(0.05, (now - last) / 1000 || 0); last = now;
    const fps = reduce ? 2 : 8;
    tFire += dt; if (tFire >= 1 / fps) { tFire = 0; swapFire(); }
    if (!reduce && boilOn) {
      tBoil += dt;
      if (tBoil >= 0.25) {
        tBoil = 0; boilI = (boilI + 1) % boil.length; bg.src = boil[boilI];
        const m = phone ? 0.75 : 1.5;
        bg.style.transform = `translate(${rr(-m, m)}px,${rr(-m, m)}px)`;
      }
    } else bg.style.transform = '';
    if (!reduce) {
      const t = now / 1000;
      const breath = 1 + 0.01 * Math.sin(t * 2.1);
      const shake = rr(-1, 1);
      santa.style.transform = `translate(${shake}px,${rr(-1, 1)}px) scale(${breath})`;
      glow.style.transform = santa.style.transform;
      cardBg.style.transform = `rotate(${0.3 * Math.sin(t * 0.7)}deg)`;
    }
    drawEmbers(dt);
    const cost = performance.now() - t0;
    frameMs += cost; samples++;
    if (samples === 90) {
      const avg = frameMs / samples;
      window.HOW_FRAME_MS = avg;
      if (avg > 3 && embersOn) { embersOn = false; embers.length = 0; }
      else if (avg > 3 && boilOn) boilOn = false;
      frameMs = 0; samples = 0;
    }
  }

  function focusables() {
    return [...root.querySelectorAll('button, a[href]')].filter(el => !el.hidden && el.offsetParent !== null);
  }

  function openHow() {
    if (open) return;
    open = true; root.classList.add('open');
    layout(); last = performance.now();
    if (!looping) requestAnimationFrame(frame);
    closeBtn.focus();
  }

  function closeHow() {
    if (!open) return;
    open = false; root.classList.remove('open');
    howBtn.focus();
  }

  howBtn.addEventListener('click', e => { e.stopPropagation(); openHow(); });
  addEventListener('title:how', openHow);
  closeBtn.addEventListener('click', closeHow);
  root.addEventListener('click', e => {
    if (e.target === root || e.target.id === 'howScene' || e.target.id === 'howStage' || e.target.id === 'howBg') closeHow();
    if (phone && (e.target.id === 'howSanta' || e.target.id === 'howFire' || e.target.closest('#howFire'))) closeHow();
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
  addEventListener('resize', () => { if (open) layout(); });
  document.addEventListener('visibilitychange', () => {
    if (open && !document.hidden && !looping) { last = performance.now(); requestAnimationFrame(frame); }
  });
})();
