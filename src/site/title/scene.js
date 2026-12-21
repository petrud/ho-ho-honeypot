/* Title scene on one viewport canvas. Design-pixel layers are never laid out in the DOM. */
(() => {
  const CONFIG = {
    LOGO_IN_FRONT_OF_HEAD: false,
    LOGO_FIRE_THROUGH: true,
    LOGO_FIRE_STRENGTH: .38,
    FLAME_FPS: 8,
    FLAME_JITTER: {px:6, scale:.03, deg:2},
    PENCIL_SWAPS: 4,
    EMBERS: {desktop:40, phone:20},
    SPARKS: {desktop:18, phone:10},
    PARALLAX: {bg:.2, flames:.6, logo:.8, head:1, px:14},
    HEAD_FIT: .8,
    TOP_SAFE: 150,
    HEAD_MOTION: {tremblePx:.735, breath:.02, leanDeg:6, screamMul:3},
    MOUTH_BUTTON: {x:.50, y:.558},
  };
  const L = window.TITLE_LAYERS;
  if (!L) return;
  const DW = L.design.w, DH = L.design.h;
  const $ = id => document.getElementById(id);
  const rand = Math.random, rr = (a,b) => a + rand()*(b-a);
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const coarse = matchMedia('(pointer: coarse)').matches;
  const lite = !!(window.TITLE_LITE || /[?&]lite(?:&|$)/.test(location.search) || coarse || innerWidth < 600);
  const DEBUG = /[?&]debug(?:&|$)/.test(location.search);
  const dbg = { ft: [], el: null, t0: 0 };
  if (lite) CONFIG.FLAME_FPS = 6;
  const root = $('title'), btn = $('bStart'), howBtn = $('bHow'), backBtn = $('bBack');
  const cv = $('sceneCv');
  if (!root || !cv) return;

  function showStaticFallback() {
    cv.hidden = true;
    const stack = document.createElement('div');
    stack.id = 'staticFallback';
    stack.setAttribute('aria-hidden', 'true');
    stack.style.cssText = 'position:absolute;inset:0;overflow:hidden;background:#f6f5f1;';
    [['bg', L.bg], ['logo', L.logo], ['head', L.head]].forEach(([id, o]) => {
      const im = document.createElement('img');
      im.src = o.src; im.alt = '';
      im.style.cssText = 'position:absolute;left:50%;bottom:8%;transform:translateX(-50%);max-width:92%;max-height:70%;object-fit:contain;';
      if (id === 'bg') im.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;object-fit:cover;';
      stack.appendChild(im);
    });
    root.insertBefore(stack, root.firstChild);
  }

  let ctx = null;
  try {
    ctx = cv.getContext('2d', { alpha: false });
  } catch (e) {
    ctx = null;
  }
  if (!ctx) { showStaticFallback(); return; }
  window.setupTitleWebGL = function setupTitleWebGL() {
    try {
      return null; // rubber-face WebGL is not built; keep the canvas composite
    } catch (e) {
      showStaticFallback();
      return null;
    }
  };
  window.setupTitleWebGL();

  const phoneCap = () => innerWidth < 700 || coarse;
  const dprNow = () => Math.min(devicePixelRatio || 1, phoneCap() ? 1.5 : 2);

  function loadImg(src, fallback) {
    const im = new Image();
    im.decoding = 'async';
    if (fallback) im.onerror = () => { if (im.src.indexOf(fallback) < 0) im.src = fallback; };
    im.src = src;
    return im;
  }

  const bgImg = loadImg(L.bg.src);
  const headImg = loadImg(L.head.src);
  const logoImg = loadImg(L.logo.src);
  const logoMask = loadImg(L.logo.mask, 'art/logo_mask.png');
  const flames = L.flames.slice().sort((a,b) => b.depth - a.depth).map(f => ({
    spec: f,
    imgs: f.frames.map(s => loadImg(s)),
    cur: 0,
    jx: 0, jy: 0, rot: 0, sc: 1,
  }));

  const fireThrough = CONFIG.LOGO_FIRE_THROUGH && !/[?&]plain=1(?:&|$)/.test(location.search);
  let logoReady = null;

  function paintLogoFire() {
    if (!fireThrough || !logoImg.naturalWidth || !logoMask.naturalWidth) return;
    try {
      const w = logoImg.naturalWidth, h = logoImg.naturalHeight;
      const srcC = document.createElement('canvas'); srcC.width = w; srcC.height = h;
      const sc = srcC.getContext('2d'); sc.drawImage(logoImg, 0, 0);
      const src = sc.getImageData(0, 0, w, h);
      const mc = document.createElement('canvas'); mc.width = w; mc.height = h;
      const mx = mc.getContext('2d'); mx.drawImage(logoMask, 0, 0, w, h);
      const maskPix = mx.getImageData(0, 0, w, h).data;
      const amount = CONFIG.LOGO_FIRE_STRENGTH;
      const dst = src.data;
      for (let i = 0; i < dst.length; i += 4) {
        const letter = maskPix[i] / 255;
        const edge = maskPix[i+1] / 255;
        const keep = letter > .35 ? 1 : 1 - amount * (.2 + .8*edge);
        dst[i+3] = dst[i+3] * keep;
      }
      sc.putImageData(src, 0, 0);
      logoReady = srcC;
    } catch (e) {
      logoReady = null;
    }
  }
  function readyLogoFire() {
    if (logoImg.complete && logoMask.complete) paintLogoFire();
  }
  logoImg.addEventListener('load', readyLogoFire);
  logoMask.addEventListener('load', readyLogoFire);
  if (logoImg.complete) readyLogoFire();

  let W = 0, H = 0, DPR = 1, sB = 1, sC = 1, cx = 0, cy = 0, logoK = 1, phone = false;
  let par = {x:0, y:0}, tpar = {x:0, y:0};
  let btnX = 0, btnY = 0, aiming = false;
  const BTN_H = 66, HOW_H = 74, HOW_GAP = 4;
  let bgJit = [0,0], flare = 1, T = 0, scream = 0;
  let lightMulOp = .3, lightScrOp = .4;
  let gone = 0, started = false, running = true, looping = false, raf = 0;
  let last = 0, tL = 0, tR = .5/CONFIG.FLAME_FPS, tP = 0, tS = 0;
  let fire = .5;
  const embers = [], sparks = [];
  const COLS = ['#e2434b','#f39a4c','#f7d84a','#f2c14e'];

  const BACK = {
    TEXT: 'SEE THE BACKEND',
    LIGHT: '#ffffff', DARK: '#1a1a1a',
    GLYPH: {
      ' ': ['00000','00000','00000','00000','00000','00000','00000'],
      A: ['01110','10001','10001','11111','10001','10001','10001'],
      B: ['11110','10001','10001','11110','10001','10001','11110'],
      C: ['01110','10001','10000','10000','10000','10001','01110'],
      D: ['11110','10001','10001','10001','10001','10001','11110'],
      E: ['11111','10000','10000','11110','10000','10000','11111'],
      H: ['10001','10001','10001','11111','10001','10001','10001'],
      K: ['10001','10010','10100','11000','10100','10010','10001'],
      N: ['10001','11001','10101','10011','10001','10001','10001'],
      S: ['01111','10000','10000','01110','00001','00001','11110'],
      T: ['11111','00100','00100','00100','00100','00100','00100'],
    },
    cells: [], m: null, h: 40,
  };

  function backMetrics() {
    const phoneBar = W < 700;
    const dot = 2, gap = 1, letterGap = phoneBar ? 2 : 4, pitch = dot + gap;
    const textW = BACK.TEXT.length * (5 * pitch - gap + letterGap) - letterGap;
    const textH = 7 * pitch - gap;
    const padY = phoneBar ? 10 : 9;
    return {dot, gap, letterGap, pitch, textW, textH, padY, w: W, h: textH + padY * 2};
  }

  function buildBack() {
    const m = backMetrics();
    BACK.m = m; BACK.h = m.h;
    BACK.cells = [];
    const cell = W < 700 ? 6 : 10;
    const cols = Math.ceil(m.w / cell), rows = Math.ceil(m.h / cell);
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const n = ((x * 17 + y * 31) ^ (x * y * 7)) & 255;
        BACK.cells.push({
          x: x * cell, y: y * cell, cell,
          light: ((x + y) & 1) === 0 || n < 80,
          phase: (x * 0.73 + y * 1.17) % (Math.PI * 2),
          speed: 1.125 + ((x * 3 + y * 5) % 7) * 0.1,
        });
      }
    }
    if (backBtn) backBtn.style.height = m.h + 'px';
  }

  function sizeCanvas() {
    const d = dprNow();
    const bw = Math.max(1, Math.round(W * d)), bh = Math.max(1, Math.round(H * d));
    DPR = d;
    if (cv.width !== bw || cv.height !== bh) {
      cv.width = bw; cv.height = bh;
    }
    cv.style.width = W + 'px';
    cv.style.height = H + 'px';
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  }

  function layout() {
    W = innerWidth; H = innerHeight; phone = W < 700;
    sB = Math.max(W/DW, H/DH);
    const headFit = CONFIG.HEAD_FIT*W/L.head.w;
    const reserve = phone ? 250 : 56;
    sC = Math.min(sB, (H - reserve)/(DH - CONFIG.TOP_SAFE), headFit);
    if (phone) sC = Math.min(sC, (H - reserve - 48)/(L.head.y + L.head.h - L.logo.y));
    if (phone && H < 760) sC = Math.min(sC, (H - reserve - 20)/(L.head.y + L.head.h - L.logo.y));
    cx = W/2 - sC*DW/2;
    const beard = L.head.y + L.head.h;
    cy = (H - reserve) - sC*beard;
    if (cy + sC*L.logo.y < 28) cy = 28 - sC*L.logo.y;
    logoK = Math.min(1, .96*W/(L.logo.w*sC));
    if (phone) {
      btnX = W/2;
      btnY = cy + sC*beard + 10 + BTN_H/2;
    } else {
      btnX = cx + sC*(L.head.x + CONFIG.MOUTH_BUTTON.x*L.head.w);
      btnY = cy + sC*(L.head.y + CONFIG.MOUTH_BUTTON.y*L.head.h);
    }
    btn.style.left = Math.round(btnX) + 'px';
    btn.style.top = Math.round(btnY) + 'px';
    howBtn.style.left = Math.round(btnX) + 'px';
    howBtn.style.top = Math.round(btnY + BTN_H/2 + HOW_GAP + HOW_H/2) + 'px';
    sizeCanvas();
    buildBack();
  }

  let resizeTimer = 0;
  function onResize() {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(layout, 120);
  }

  function swapSide(side) {
    fire = rand();
    for (const f of flames) if (f.spec.side === side) {
      let n = Math.floor(rand()*(f.imgs.length-1)); if (n >= f.cur) n++;
      f.cur = n;
      const J = CONFIG.FLAME_JITTER, s = (1 + rr(-J.scale, J.scale) + (fire-.5)*.02)*flare;
      f.jx = rr(-J.px,J.px)/sC; f.jy = rr(-J.px,J.px)/sC; f.rot = rr(-J.deg,J.deg); f.sc = s;
    }
    lightMulOp = (.24 + fire*.12)*Math.min(flare,1.3);
    lightScrOp = .3 + fire*.25;
  }
  function slowFlicker() { fire = rand(); lightMulOp = .26 + fire*.06; lightScrOp = .32 + fire*.1; }

  function spawn(burst) {
    const f = L.flames[Math.floor(rand()*L.flames.length)];
    const x = cx + sC*(f.x + f.w*rr(.25,.75)), y = cy + sC*(f.y + f.h*rr(.2,.7));
    embers.push({x, y, vx:rr(-14,14)*(burst?3:1), vy:-rr(30,80)*(burst?1.8:1), life:0, max:rr(1.2,2.8), r:rr(1.4,3.4), c:COLS[Math.floor(rand()*4)], ph:rand()*6});
  }
  function spawnSpark() {
    const f = L.flames[Math.floor(rand()*L.flames.length)];
    const x = cx + sC*(f.x + f.w*rr(.2,.8)), y = cy + sC*(f.y + f.h*rr(.15,.55));
    sparks.push({x, y, vx:rr(-28,28), vy:-rr(50,120), life:0, max:rr(.25,.7), r:rr(.7,1.6)});
  }

  function drawLights() {
    const x = L.bg.x, y = L.bg.y, w = L.bg.w, h = L.bg.h;
    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    ctx.globalAlpha = lightMulOp;
    const g1 = ctx.createRadialGradient(x + w*.50, y + h*.52, 0, x + w*.50, y + h*.52, Math.max(w,h)*.46);
    g1.addColorStop(0, '#f39a4c'); g1.addColorStop(.38, '#f7c58f'); g1.addColorStop(.72, '#fff'); g1.addColorStop(1, '#fff');
    ctx.fillStyle = g1; ctx.fillRect(x, y, w, h);
    ctx.globalCompositeOperation = 'screen';
    ctx.globalAlpha = lightScrOp;
    const g2 = ctx.createRadialGradient(x + w*.50, y + h*.56, 0, x + w*.50, y + h*.56, Math.max(w,h)*.30);
    g2.addColorStop(0, 'rgba(247,216,74,.5)'); g2.addColorStop(.45, 'rgba(243,154,76,.18)'); g2.addColorStop(.75, 'rgba(0,0,0,0)');
    ctx.fillStyle = g2; ctx.fillRect(x, y, w, h);
    ctx.restore();
  }

  function drawFlames() {
    const px = par.x*CONFIG.PARALLAX.px, py = par.y*CONFIG.PARALLAX.px;
    ctx.save();
    ctx.translate(cx + px*CONFIG.PARALLAX.flames, cy + py*CONFIG.PARALLAX.flames);
    ctx.scale(sC, sC);
    ctx.globalAlpha = Math.max(0, 1 - gone);
    for (const f of flames) {
      const im = f.imgs[f.cur];
      if (!im.naturalWidth) continue;
      const o = f.spec;
      const ox = o.root[0] - o.x, oy = o.root[1] - o.y;
      ctx.save();
      ctx.translate(o.x + ox + f.jx, o.y + oy + f.jy);
      ctx.rotate(f.rot * Math.PI/180);
      ctx.scale(f.sc, f.sc);
      ctx.drawImage(im, -ox, -oy, o.w, o.h);
      ctx.restore();
    }
    ctx.restore();
  }

  function drawLogo() {
    const P = CONFIG.PARALLAX, px = par.x*P.px, py = par.y*P.px;
    const ax = DW/2, ay = L.logo.midBottom;
    const im = (fireThrough && logoReady) ? logoReady : logoImg;
    if (!im || !(im.naturalWidth || im.width)) return;
    ctx.save();
    ctx.translate(cx + px*P.logo + sC*ax*(1-logoK), cy + py*P.logo + sC*ay*(1-logoK));
    ctx.scale(sC*logoK, sC*logoK);
    const logoTurnY = -6*Math.max(0, scream - .7)/.3/(sC*logoK);
    ctx.translate(0, logoTurnY);
    ctx.rotate((.5*Math.sin(T*.7)) * Math.PI/180);
    if (gone) {
      ctx.translate(0, -2600*gone);
      ctx.rotate(-4*gone * Math.PI/180);
    }
    ctx.drawImage(im, L.logo.x, L.logo.y, L.logo.w, L.logo.h);
    ctx.restore();
  }

  function drawHead() {
    if (!headImg.naturalWidth) return;
    const P = CONFIG.PARALLAX, px = par.x*P.px, py = par.y*P.px;
    ctx.save();
    ctx.translate(cx + px*P.head, cy + py*P.head);
    ctx.scale(sC, sC);
    const M = CONFIG.HEAD_MOTION, loud = aiming ? 1 : scream;
    let hx = 0, hy = 0, lean = -par.x*M.leanDeg, sc = 1;
    if (!reduce) {
      const k = M.tremblePx*(1 + loud*(M.screamMul - 1))/sC;
      hx = rr(-k,k); hy = rr(-k,k);
      if (aiming) {
        const hcx = cx + sC*(L.head.x + L.head.w*.5);
        lean = Math.max(-M.leanDeg, Math.min(M.leanDeg, (btnX - hcx)/(W*.25)*M.leanDeg));
      }
      sc = 1 + M.breath*Math.sin(T*2.2) + loud*.03;
    }
    const ox = L.head.x + L.head.w/2, oy = L.head.y + L.head.h;
    ctx.translate(ox + hx, oy + hy);
    ctx.rotate(lean * Math.PI/180);
    ctx.scale(sc * (gone ? .8 : 1), sc * (gone ? 1.25 : 1));
    if (gone) ctx.translate(0, -4200*gone/sC);
    ctx.drawImage(headImg, L.head.x - ox, L.head.y - oy, L.head.w, L.head.h);
    ctx.restore();
  }

  function updateEmbers(dt) {
    if (reduce) return;
    const target = phone ? CONFIG.EMBERS.phone : CONFIG.EMBERS.desktop;
    const sparkTarget = phone ? CONFIG.SPARKS.phone : CONFIG.SPARKS.desktop;
    if (embers.length < target && rand() < .5) spawn(false);
    if (sparks.length < sparkTarget && rand() < .7) spawnSpark();
    for (let i = embers.length-1; i >= 0; i--) {
      const e = embers[i]; e.life += dt; if (e.life > e.max) { embers.splice(i,1); continue; }
      e.x += (e.vx + Math.sin(e.life*3 + e.ph)*18)*dt; e.y += e.vy*dt; e.vy *= 1 - .3*dt;
    }
    for (let i = sparks.length-1; i >= 0; i--) {
      const s = sparks[i]; s.life += dt; if (s.life > s.max) { sparks.splice(i,1); continue; }
      s.x += s.vx*dt; s.y += s.vy*dt; s.vy += 18*dt;
    }
  }

  function paintEmbers() {
    if (reduce) return;
    for (const e of embers) {
      ctx.globalAlpha = Math.min(1, e.life*6)*(1 - e.life/e.max); ctx.fillStyle = e.c;
      ctx.beginPath(); ctx.ellipse(e.x, e.y, e.r, e.r*1.5, .4, 0, 6.3); ctx.fill();
    }
    for (const s of sparks) {
      const a = Math.min(1, s.life*10)*(1 - s.life/s.max);
      ctx.globalAlpha = a; ctx.fillStyle = '#fff6c8';
      ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, 6.3); ctx.fill();
      ctx.globalAlpha = a*.7; ctx.strokeStyle = '#f7d84a'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(s.x-3, s.y); ctx.lineTo(s.x+3, s.y); ctx.moveTo(s.x, s.y-3); ctx.lineTo(s.x, s.y+3); ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  function drawBack(now) {
    const m = BACK.m; if (!m) return;
    const y0 = H - m.h;
    ctx.save();
    ctx.globalAlpha = Math.max(0, 1 - gone);
    ctx.fillStyle = '#000';
    ctx.fillRect(0, y0, W, m.h);
    const t = now / 1000;
    const still = reduce;
    const textX = Math.round((W - m.textW) / 2);
    const textY = Math.round(y0 + (m.h - m.textH) / 2);
    const bandL = textX - 16, bandR = textX + m.textW + 16;
    for (const cell of BACK.cells) {
      const pulse = 0.5 + 0.5 * Math.sin(t * cell.speed + cell.phase);
      const travel = 0.5 + 0.5 * Math.sin(t * 1.4375 - cell.y * 0.045 + cell.x * 0.08);
      const wave = still ? 1 : Math.max(0, 0.18 + 1.025 * (0.55 * pulse + 0.45 * travel) - 0.205);
      let alpha = cell.light ? wave : 0.28 + 0.69 * wave;
      const mid = cell.x + cell.cell / 2;
      if (mid >= bandL && mid <= bandR) alpha *= 0.1;
      else if (mid >= bandL - 20 && mid <= bandR + 20) alpha *= 0.4;
      ctx.globalAlpha = alpha * Math.max(0, 1 - gone);
      ctx.fillStyle = cell.light ? BACK.LIGHT : BACK.DARK;
      ctx.fillRect(cell.x, y0 + cell.y, cell.cell, cell.cell);
    }
    ctx.globalAlpha = Math.max(0, 1 - gone);
    ctx.fillStyle = '#fff';
    let x0 = textX;
    BACK.TEXT.split('').forEach((ch) => {
      const g = BACK.GLYPH[ch] || BACK.GLYPH[' '];
      for (let r = 0; r < 7; r++) {
        for (let c = 0; c < 5; c++) {
          if (g[r][c] === '1') ctx.fillRect(x0 + c * m.pitch, textY + r * m.pitch, m.dot, m.dot);
        }
      }
      x0 += 5 * m.pitch - m.gap + m.letterGap;
    });
    ctx.restore();
  }

  function draw(now) {
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.fillStyle = '#f6f5f1';
    ctx.fillRect(0, 0, W, H);
    ctx.save();
    if (gone) ctx.translate(0, 0.6 * H * gone);
    const P = CONFIG.PARALLAX, px = par.x*P.px, py = par.y*P.px;
    ctx.save();
    ctx.translate(W/2 - sB*1.02*DW/2 + px*P.bg + bgJit[0], H - sB*1.02*DH + 4 + py*P.bg + bgJit[1]);
    ctx.scale(sB*1.02, sB*1.02);
    if (bgImg.naturalWidth) ctx.drawImage(bgImg, L.bg.x, L.bg.y, L.bg.w, L.bg.h);
    drawLights();
    ctx.restore();
    if (CONFIG.LOGO_IN_FRONT_OF_HEAD) { drawFlames(); drawHead(); drawLogo(); }
    else { drawFlames(); drawLogo(); drawHead(); }
    ctx.restore();
    if (!lite) paintEmbers();
    drawBack(now);
  }

  function frame(now) {
    raf = 0;
    if (!running || document.hidden) { looping = false; return; }
    looping = true;
    raf = requestAnimationFrame(frame);
    const dt = Math.min(.05, (now - last)/1000 || 0); last = now;
    if (started) gone = Math.min(1, gone + dt / (reduce ? .45 : .7));
    if (reduce) { tS += dt; if (tS > 1.2) { tS = 0; slowFlicker(); } draw(now); return; }
    const step = 1/CONFIG.FLAME_FPS;
    tL += dt; if (tL >= step) { tL %= step; swapSide('left'); }
    tR += dt; if (tR >= step) { tR %= step; swapSide('right'); }
    if (!lite) { tP += dt; if (tP >= 1/CONFIG.PENCIL_SWAPS) { tP = 0; bgJit = [Math.round(rr(-1,1)), Math.round(rr(-1,1))]; } }
    par.x += (tpar.x - par.x)*Math.min(1, dt*6); par.y += (tpar.y - par.y)*Math.min(1, dt*6);
    if (flare > 1) flare = Math.max(1, flare - dt*.35);
    T += dt; if (!aiming) scream = Math.max(0, scream - dt);
    if (!lite) updateEmbers(dt);
    draw(now);
    if (DEBUG) debugTick(now, dt);
  }

  function debugTick(now, dt) {
    if (!dbg.el) {
      dbg.el = document.createElement('pre');
      dbg.el.style.cssText = 'position:fixed;left:6px;bottom:48px;z-index:99;margin:0;padding:6px 8px;background:rgba(0,0,0,.72);color:#9f9;font:12px/1.35 ui-monospace,Menlo,monospace;pointer-events:none;border-radius:4px;';
      document.body.appendChild(dbg.el);
    }
    dbg.ft.push(dt * 1000); if (dbg.ft.length > 120) dbg.ft.shift();
    if (now - dbg.t0 < 250) return; dbg.t0 = now;
    const avg = dbg.ft.reduce((a,b)=>a+b,0) / dbg.ft.length;
    const mem = window.TITLE_SCENE ? TITLE_SCENE.imageMemoryMB().toFixed(1) : 'n/a';
    dbg.el.textContent = 'lite ' + (lite ? 'on' : 'off') + '\nframe ' + avg.toFixed(1) + ' ms\nimage+canvas ' + mem + ' MB\ncanvas ' + cv.width + 'x' + cv.height + '  dpr ' + DPR;
  }

  function startLoop() {
    if (!looping && running && !document.hidden) {
      last = performance.now();
      raf = requestAnimationFrame(frame);
    }
  }

  addEventListener('pointermove', e => { tpar.x = (e.clientX/W - .5)*-2; tpar.y = (e.clientY/H - .5)*-2; });
  addEventListener('resize', onResize);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      running = false; if (raf) cancelAnimationFrame(raf); raf = 0; looping = false;
    } else if (!document.body.classList.contains('how-open')) {
      running = true; startLoop(); tryFireSound();
    }
  });
  addEventListener('title:how-open', () => {
    running = false; if (raf) cancelAnimationFrame(raf); raf = 0; looping = false;
  });
  addEventListener('title:how-close', () => {
    if (!document.hidden) { running = true; startLoop(); startFireSound(); }
  });

  function startFireSound() {
    if (typeof window.__startFireSound === 'function') window.__startFireSound();
  }
  function tryFireSound() {
    if (typeof window.__tryFireSound === 'function') window.__tryFireSound();
    else startFireSound();
  }
  tryFireSound();

  function aimOn() { aiming = true; if (!reduce) { scream = 1; flare = Math.max(flare, 1.2); } }
  function aimOff() { aiming = false; }
  btn.addEventListener('pointerenter', aimOn);
  btn.addEventListener('pointerleave', aimOff);
  btn.addEventListener('focus', aimOn);
  btn.addEventListener('blur', aimOff);
  root.addEventListener('click', e => {
    if (e.target.closest('#bStart,#bHow,#bBack') || started || reduce) return;
    flare = 1.35; scream = 1; if (!lite) for (let i = 0; i < 24; i++) spawn(true);
  });
  const GAME_URL = (window.TITLE_CONFIG && window.TITLE_CONFIG.GAME_URL) || '../game/';
  howBtn.addEventListener('click', () => { window.dispatchEvent(new CustomEvent('title:how')); });
  btn.addEventListener('click', () => {
    if (started) return; started = true; root.classList.add('gone');
    startFireSound();
    setTimeout(() => { running = false; window.dispatchEvent(new CustomEvent('title:start')); location.href = GAME_URL; }, reduce ? 450 : 1000);
  });
  btn.addEventListener('touchend', startFireSound, {passive:true});
  function restoreTitle() {
    started = false; gone = 0; running = true;
    root.classList.remove('gone');
    layout();
    tryFireSound();
    startLoop();
  }
  addEventListener('pageshow', () => {
    if (started || root.classList.contains('gone') || !running) restoreTitle();
    else tryFireSound();
  });
  if (window.GAME_NAME) document.title = window.GAME_NAME;

  window.TITLE_SCENE = {
    canvas: cv,
    imageMemoryMB() {
      let bytes = 0;
      const add = im => { if (im && im.naturalWidth) bytes += im.naturalWidth * im.naturalHeight * 4; };
      add(bgImg); add(headImg); add(logoImg); add(logoMask);
      flames.forEach(f => f.imgs.forEach(add));
      if (logoReady) bytes += logoReady.width * logoReady.height * 4;
      bytes += cv.width * cv.height * 4;
      return bytes / 1048576;
    },
  };

  layout();
  startLoop();
})();
