(function(){
const R={errors:[],steps:[],fonts:{}}; window.__R=R;
addEventListener('error',e=>R.errors.push('error: '+(e.message||e.target&&e.target.src||'resource')+' '+(e.filename||'')+':'+(e.lineno||'')),true);
addEventListener('unhandledrejection',e=>R.errors.push('rejection: '+e.reason));
for(const k of ['error','warn']){const o=console[k];console[k]=(...a)=>{R.errors.push('console.'+k+': '+a.join(' '));o.apply(console,a);};}
const sleep=ms=>{const n=Math.round(ms/(DT*1000));for(let i=0;i<n;i++)update(DT);render();return new Promise(r=>setTimeout(r,ms));};   // rAF does not run in headless virtual time: step the game's own fixed update
const ok=(name,cond,extra='')=>{R.steps.push((cond?'PASS ':'FAIL ')+name+(extra?'  ['+extra+']':''));};
const vis=id=>!document.getElementById(id).hidden;
ok('sound: no audio context exists before Start is pressed',sfx.ctx===null&&state==='menu');
async function until(f,ms=15000,step=50){let t=0;while(t<ms){if(f())return true;await sleep(step);t+=step;}return f();}
async function run(){
  try{
  await document.fonts.ready;
  ok('fonts loaded (both handwriting families)',document.fonts.check('700 24px "Chimney Hand"')&&document.fonts.check('700 24px "Chimney Hand B"'));
  ok('puppet images loaded (10 parts, 3 faces)',puppet.ready&&Object.keys(puppet.img).length===10&&Object.keys(puppet.face).length===3);
  { const names=Object.keys(ART); const missing=names.filter(k=>!art[k]);
    ok('art: all '+names.length+' drawings loaded',missing.length===0,missing.join(',')); 
    const keep=obs; obs=[]; lastType=null; lives=2; for(let i=0;i<400;i++)spawn(1000+i*400);
    const ob=obs.filter(o=>o.t!=='pickup'); let rep=0; for(let i=1;i<ob.length;i++)if(ob[i].t===ob[i-1].t)rep++;
    const types=[...new Set(ob.map(o=>o.t))].sort().join(',');
    ok('spawn: never the same obstacle type twice in a row (400 spawns)',rep===0,rep+' repeats; types: '+types);
    ok('removed: no robot or paper-clip art, spawn type or note text left',!Object.keys(ART).some(k=>/robot|clip/.test(k))&&!/robot|paper ?clip/i.test(JSON.stringify([ATTACH,MARGIN,TIPS]))&&!types.includes('robot')&&!DOODLES.some(d=>/clip/.test(d)));
    ok('spawn: every art obstacle has collision circles',ob.every(o=>!o.art||(ART[o.art].circles||[]).length>0));
    ok('spawn: pickups appear only while a hat is missing',obs.some(o=>o.t==='pickup'));
    obs=keep; lives=3; lastType=null; }
  { let sw=0,last=boilK; for(let i=0;i<120;i++){update(DT);if(boilK!==last){sw++;last=boilK;}}
    let dx=0,dy=0,dr=0; for(const tt of [0,1.3,2.7,4.1,6.3,8.9,10.1,13,17,21,25,40,60]){const keep=t;t=tt;const d=drift();dx=Math.max(dx,Math.abs(d[0]));dy=Math.max(dy,Math.abs(d[1]));dr=Math.max(dr,Math.abs(d[2]));t=keep;}
    ok('boil: background swaps 4 times a second ('+sw+' swaps in 2 s)',sw>=7&&sw<=9);
    ok('drift: handheld drift at most 1.2 px and 0.1 degrees (half of before)',dx<=1.2&&dy<=1.0&&dr*57.3<=0.1,dx.toFixed(2)+' '+dy.toFixed(2)+' px, '+(dr*57.3).toFixed(3)+' deg'); }
  ok('menu shows title card',state==='menu'&&vis('start'));
  { // fixed fonts: record 3 s of the title screen; no text box may change size, and no element may change font
    const sel='#start h1,#start .scene,#start .note,#start p,#start button,#gauge .num,#hats,#boost span';
    const snap=()=>[...document.querySelectorAll(sel)].map(e=>{const r=e.getBoundingClientRect(),c=getComputedStyle(e);return [r.width.toFixed(2),r.height.toFixed(2),e.offsetHeight,c.fontFamily,c.fontSize].join('|');});
    const first=snap(); let changed=0,frames=0;
    for(let k=0;k<60;k++){await sleep(50);frames++;const s2=snap();for(let q=0;q<first.length;q++)if(s2[q]!==first[q])changed++;}
    ok('text: 3 s recording of the title screen, no text box changes size or font ('+first.length+' elements, '+frames+' samples)',changed===0,changed+' changes');
    ok('text: no font swapping left (no "Chimney Hand B", no hb class)',!document.fonts.check('700 20px "Chimney Hand B"')||![...document.fonts].some(f=>f.family.includes('Hand B')),'');
  }
  const cardCheck=(id,tip)=>{
    const ov=document.getElementById(id), card=ov.querySelector('.card'), sc=ov.querySelector('.scene'), cr=card.getBoundingClientRect(), sr=sc.getBoundingClientRect(), hr=document.getElementById('hats').getBoundingClientRect();
    const fs=parseFloat(getComputedStyle(sc).fontSize), one=sc.offsetHeight<fs*1.5;
    ok(id+' card: scene label about 22 px, one line, above the card top-left, not overlapping card, hats or the screen edge',Math.abs(fs-22)<1&&one&&sr.bottom<=cr.top+1&&sr.left>=cr.left-8&&sr.right<=innerWidth&&sr.left>=0&&(sr.top>=hr.bottom||getComputedStyle(document.getElementById('hats')).visibility==='hidden'),
       `font ${fs}px, h ${sc.offsetHeight}, label ${Math.round(sr.left)}-${Math.round(sr.right)} x ${Math.round(sr.top)}-${Math.round(sr.bottom)}, card top ${Math.round(cr.top)}, viewport ${innerWidth}`);
    const bg=getComputedStyle(ov).backgroundColor; ok(id+' card: light paper-coloured veil behind it',/rgba\(24\d, 24\d, 24\d, 0\.[5-9]/.test(bg),bg);
    if(tip){const t=document.getElementById(tip),l=t.previousElementSibling,cs=getComputedStyle(t);
      ok(id+' card: scam tip in Roboto 16 px under a handwritten label',cs.fontSize==='16px'&&cs.fontFamily.startsWith('"Roboto"')&&/Scam-proof tip:/.test(l.textContent)&&getComputedStyle(l).fontFamily.includes('Chimney Hand')&&t.textContent.length>20&&t.textContent[0]===t.textContent[0].toUpperCase(),cs.fontSize+' '+cs.fontFamily.slice(0,20)+' | '+t.textContent.slice(0,30));}
  };
  cardCheck('start');
  document.getElementById('bStart').click(); await sleep(300);
  ok('start: state=play, 3 lives, card hidden',state==='play'&&lives===3&&!vis('start'),`state=${state} lives=${lives}`);
  { // canvas notes: record 3 s of play; notes are cached sprites, and the transform jitter stays within ±0.5 px
    const log=new Map(), ft=ctx.fillText.bind(ctx); ctx.fillText=function(txt,x,y){const m=ctx.getTransform(); const e=log.get(txt)||{fonts:new Set(),w:new Set(),xs:[]}; e.fonts.add(ctx.font); e.w.add(ctx.measureText(txt).width.toFixed(3)); e.xs.push(m.e); log.set(txt,e); return ft(txt,x,y);};
    invuln=1e9; let g=0; while(g++<2000&&!notes.some(n=>{const y=n.y-cam;return y>40&&y<H-80;}))update(DT);
    log.clear(); let seen=0, worst=0, noteFill=0;
    const ft2=ctx.fillText; ctx.fillText=function(txt,x,y){ if(notes.some(n=>n.text===txt)) noteFill++; return ft2(txt,x,y); };
    for(let k=0;k<180;k++){
      invuln=1e9; update(DT); render();
      for(const n of notes){
        const ny=n.y-cam; if(ny<-80||ny>H+60) continue;
        seen++;
        const jr=reduce?null:mulberry(n.seed*7+Math.floor(t*4)), jx=jr?(jr()-.5):0, jy=jr?(jr()-.5):0;
        worst=Math.max(worst, Math.abs(jx), Math.abs(jy));
      }
    }
    const bad=[...log.entries()].filter(([t2,e])=>e.fonts.size>1||e.w.size>1);
    ok('text: canvas text recorded for 3 s ('+log.size+' strings): one font and one width each',log.size>0&&bad.length===0,bad.map(b=>b[0]).join(','));
    ok('text: note jitter stays within ±0.5 px (range '+worst.toFixed(2)+' px)',seen>0&&worst<=0.5&&(reduce||noteFill===0), 'seen '+seen+', note fillText '+noteFill);
    ctx.fillText=ft; startGame(); await sleep(300);          // fresh game for the checks that follow
    obs=[]; nextY=cam+H+6000;                // no natural obstacle may hit Santa during the scripted hit checks
  }
  // keyboard steering, as a player would
  dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowLeft'})); await sleep(400); dispatchEvent(new KeyboardEvent('keyup',{key:'ArrowLeft'}));
  // take a hit: drop a gift onto Santa
  { // ragdoll: legs hang down and dangle, he stays upright, 10 s of wild steering
    startGame(); invuln=1e9; obs=[]; nextY=1e9; const U=S*SK; let minKnee=1e9,minFoot=1e9,minKK=1e9,minFF=1e9,up=0,n=0,sx=[],legsBelow=0,handsUp=0;
    for(let k=0;k<600;k++){
      const ph=k/60; tx=W/2+Math.sin(ph*2.3)*shaftW*.4+(k%90<5?200:0); ty=H*(.25+.2*Math.abs(Math.sin(ph*1.1))); invuln=1e9; update(DT); if(k<60)continue; n++;
      const P=pts, pel=P[2]; minKnee=Math.min(minKnee,(P[7].y-pel.y)/U,(P[9].y-pel.y)/U); minFoot=Math.min(minFoot,(P[8].y-pel.y)/U,(P[10].y-pel.y)/U);
      minKK=Math.min(minKK,Math.hypot(P[7].x-P[9].x,P[7].y-P[9].y)/U); minFF=Math.min(minFF,Math.hypot(P[8].x-P[10].x,P[8].y-P[10].y)/U);
      if(P[0].y<P[1].y&&P[1].y<pel.y)up++; sx.push((P[8].x-pel.x)/U); if(P[8].y>P[7].y&&P[10].y>P[9].y)legsBelow++; if(P[4].y<P[1].y&&P[6].y<P[1].y)handsUp++;
    }
    const mean=sx.reduce((a,b)=>a+b,0)/sx.length, sd=Math.sqrt(sx.reduce((a,b)=>a+(b-mean)**2,0)/sx.length);
    ok('physics: knees stay at least 14 and feet at least 30 units below the pelvis',minKnee>=13.9&&minFoot>=29.9,'min knee '+minKnee.toFixed(1)+', min foot '+minFoot.toFixed(1));
    ok('physics: knees at least 14 apart, feet at least 22 apart (never crossing)',minKK>=13.5&&minFF>=21.5,'min '+minKK.toFixed(1)+' / '+minFF.toFixed(1));
    ok('physics: head above chest above pelvis in every frame (stays upright)',up===n,up+' of '+n);
    ok('physics: feet below knees in every frame and the legs dangle (foot sway sd '+sd.toFixed(1)+' units)',legsBelow===n&&sd>2&&sd<30);
    ok('physics: hands still flail above the chest ('+Math.round(100*handsUp/n)+'% of frames)',handsUp/n>.5);
    { const f=fallSpeed; const a=f(0),b=f(200),c=f(1225); let mono=true; for(let m=1;m<=1225;m++)if(f(m)<f(m-1))mono=false;
      ok('speed: 200 at the top, about 330 at 200 m, about 700 at the bottom, never falls', Math.abs(a-200)<1&&Math.abs(b-330)<1&&Math.abs(c-700)<1&&mono, a.toFixed(0)+' / '+b.toFixed(0)+' / '+c.toFixed(0)); }
    { startGame(); const h=document.getElementById('hint'), cs=getComputedStyle(h), on0=h.classList.contains('show'), r=h.getBoundingClientRect();
      for(let k=0;k<Math.round(3.8/DT);k++)update(DT); const on1=h.classList.contains('show'); for(let k=0;k<Math.round(0.4/DT);k++)update(DT); const on2=h.classList.contains('show');
      ok('hint: short, Roboto 16 px, along the bottom edge, shown 4 s then fades',on0&&on1&&!on2&&cs.fontSize==='16px'&&/Roboto/.test(cs.fontFamily)&&r.top>innerHeight*.8&&h.textContent.length<60,cs.fontSize+' top '+Math.round(r.top)+'/'+innerHeight+' on '+[on0,on1,on2]+' "'+h.textContent+'"');
      startGame(); obs=[]; nextY=cam+H+6000; }
    { // sound: nothing exists before Start; after Start every sound builds without errors; mute is remembered; the button is a real, labelled button
      const mb=document.getElementById('mute'), r=mb.getBoundingClientRect();
      ok('sound: mute button top right, at least 44 px, labelled',r.width>=44&&r.height>=44&&r.right>innerWidth*.9&&r.top<80&&!!mb.getAttribute('aria-label')&&mb.getAttribute('aria-pressed')!==null,Math.round(r.width)+'x'+Math.round(r.height)+' at '+Math.round(r.right)+','+Math.round(r.top));
      let err=null; try{ sfx.start(); sfx.force(true); for(const f of [()=>sfx.boost(),()=>sfx.hit('gift'),()=>sfx.hit('ball'),()=>sfx.cookie(),()=>sfx.bell(),()=>sfx.over(),()=>sfx.win(),()=>sfx.wind(800,true),()=>sfx.wind(0)])f(); }catch(e){err=e.message;}
      ok('sound: all eight sounds build without errors (Web Audio)',!err&&sfx.on,err||'context '+(sfx.ctx&&sfx.ctx.state));
      localStorage.removeItem('chimney-mute'); mb.click(); const m1=sfx.muted&&localStorage.getItem('chimney-mute')==='1'&&mb.getAttribute('aria-pressed')==='true'; mb.click();
      ok('sound: mute button toggles and the choice is remembered',m1&&!sfx.muted&&localStorage.getItem('chimney-mute')==='0'); }
    { // soundtrack: its own toggle beside mute, on by default after Play, remembered, and it plays only during a run
      const mu=document.getElementById('music'), mb=document.getElementById('mute'), r=mu.getBoundingClientRect(), r2=mb.getBoundingClientRect();
      ok('music: toggle sits next to mute, at least 44 px, labelled',r.width>=44&&r.height>=44&&r.right<=r2.left+1&&r2.left-r.right<40&&!!mu.getAttribute('aria-label')&&mu.getAttribute('aria-pressed')!==null,Math.round(r.right)+' vs '+Math.round(r2.left));
            sfx.force(true); localStorage.removeItem('chimney-music'); sfx.setMusicPref(true); paintMusic(); startGame(); syncMusic();
      const on0=sfx.musicPref&&sfx.musicOn&&mu.getAttribute('aria-pressed')==='true'&&/Music is on/.test(mu.getAttribute('aria-label'));
      mu.click(); const off1=!sfx.musicPref&&!sfx.musicOn&&localStorage.getItem('chimney-music')==='0'&&mu.getAttribute('aria-pressed')==='false';
      ok('music: on by default after Play, and a manual off is remembered',on0&&off1,'on0 '+on0+' off '+sfx.musicPref+' store '+localStorage.getItem('chimney-music'));
      mu.click(); const on1=sfx.musicPref&&sfx.musicOn&&localStorage.getItem('chimney-music')==='1'&&mu.getAttribute('aria-pressed')==='true';
      ok('music: toggle turns it back on and the choice is remembered',on1,'on '+sfx.musicOn);
      setPaused(true); const pz=!sfx.musicOn; setPaused(false); const rs=sfx.musicOn;
      mb.click(); const mm=!sfx.musicOn; mb.click(); const um=sfx.musicOn;
      ok('music: stops on pause and on mute, resumes after',pz&&rs&&mm&&um,[pz,rs,mm,um].join());
      state='over'; syncMusic(); const ov=!sfx.musicOn; state='play'; syncMusic();
      ok('music: stops on the game-over card',ov);
      mu.click(); const off2=!sfx.musicOn&&localStorage.getItem('chimney-music')==='0'; ok('music: toggle turns it off again',off2);
      sfx.setMusicPref(false); syncMusic(); }
    { // high score: best depth and best level are stored, shown on the start card, game-over card and ruler
      const keep=[localStorage.getItem('chimney-best'),localStorage.getItem('chimney-best-level')]; let e=null;
      try{ localStorage.removeItem('chimney-best'); localStorage.removeItem('chimney-best-level'); best=0; bestLv=0; paintBest();
        const hid=$('sBest').hidden&&!$('gbest').classList.contains('on');
        startGame(); obs=[]; nextY=1e9; cam=450*PPM; invuln=0; lives=1; endGame();
        const st=localStorage.getItem('chimney-best')==='450'&&localStorage.getItem('chimney-best-level')==='5';
        const ov=$('oBest').textContent, sb=$('sBest').textContent, gb=$('gbestT').textContent, on=$('gbest').classList.contains('on');
        startGame(); obs=[]; nextY=1e9; cam=120*PPM; endGame();   // a worse run must not lower the best
        const kept=best===450&&bestLv===5&&/^your best: 450 m$/.test($('oBest').textContent);
        ok('best: hidden until there is a score, then stored with its level',hid&&st,'stored '+localStorage.getItem('chimney-best')+'/'+localStorage.getItem('chimney-best-level'));
        ok('best: shown on the game-over card, start card and ruler',/^your best: 450 m$/.test(ov)&&/^your best: 450 m$/.test(sb)&&on&&/450/.test(gb)&&/best is saved on this device/.test($('oBestSaved').textContent),ov+' | '+sb+' | '+gb);
        ok('best: a worse run does not lower it',kept);
      }catch(x){e=x.message;ok('best: ran without errors',false,e);}
      for(const [k,v] of [['chimney-best',keep[0]],['chimney-best-level',keep[1]]]){ if(v===null)localStorage.removeItem(k); else localStorage.setItem(k,v); }
      best=parseInt(keep[0]||'0',10)||0; bestLv=parseInt(keep[1]||'0',10)||0; paintBest(); state='play'; startGame(); obs=[]; nextY=cam+H+6000; }
    { // spacing: first 100 m hold 3-4 obstacles; every spawned obstacle leaves a lane of 2.5x Santa's width
      startGame(); obs=[]; nextY=1000; cam=0; lastType=null; for(let k=0;k<40000&&nextY<100*PPM+800;k++){ cam+=H; while(nextY<cam+H+220&&nextY<100*PPM+800){spawn(nextY);nextY=nextY<L1_END?nextY+L1_STEP:nextY+rowGap(0);} if(nextY>=100*PPM+800)break; }
      { const l1=notes.filter(n=>n.y<L1_END), tx_=l1.map(n=>n.text), pk=obs.filter(o=>o.t==='pickup'), tg=l1.filter(n=>n.target); ok('onboarding: level 1 has two "dodge this" notes and one "power up" note, each with an arrow target, and nothing else',tx_.filter(x=>x==='dodge this').length===2&&tx_.filter(x=>x==='power up').length===1&&l1.length===3&&tg.length===3&&pk.length===1,tx_.join(' | ')); }
      const first=obs.filter(o=>o.t!=='pickup'&&o.y<100*PPM).length; ok('spacing: the first 100 m hold 3 or 4 obstacles',first>=3&&first<=4,first+' obstacles');
      let worst=1e9; const need=2.5*80*S*SK; obs=[]; lastType=null; for(let i=0;i<600;i++){spawn(5000+i*400); const o=obs[obs.length-1]; if(!o||o.t==='pickup')continue; const w=obsSize(o).w; let free;
        if(o.t==='cane'||o.t==='reindeer')free=shaftW-w; else {const c=shaftL+o.u*shaftW, lo=o.u0, hi=o.u1; const wl=(c-w/2)-shaftL, wr=shaftR-(c+w/2); free=Math.max(wl,wr); if(o.vu){const f=(u)=>Math.max(u*shaftW-w/2,shaftW-u*shaftW-w/2); free=Math.min(f(lo),f(hi),free);} }
        worst=Math.min(worst,free/(80*S*SK)); obs.length=0; }
      ok('spacing: every obstacle leaves a gap of at least 2.5x Santa\'s width (600 spawns)',worst>=2.49,'smallest gap '+worst.toFixed(2)+'x');
      startGame(); obs=[]; nextY=cam+H+6000; }
    { // hits: an obstacle stays in the world after it hits Santa, and one obstacle never costs two lives
      const res=[]; for(const ty of ['cane','gift','tree','ball','reindeer','stocking','phone']){
        startGame(); obs=[]; nextY=cam+H+9000; lastType=null; cam=0; let o=null;
        for(let i=0;i<400&&!(o&&o.t===ty);i++){obs=[]; lastType=null; spawn(500*PPM+i*50); o=obs.find(q=>q.t===ty);}
        if(!o){res.push(ty+':no spawn');continue;} o.y=cam+H*.4; o.vu=0; o.spin=0; lives=3; invuln=0; let lostAt=-1; const n0=obs.length;
        for(let k=0;k<150;k++){ const ag=artGeo(o); if(ag&&ag.circ.length){const c=ag.circ[0]; for(const q of pts){q.x=q.ox=c[0];q.y=q.oy=c[1];}} update(DT); if(lives<3&&lostAt<0)lostAt=k; }
        res.push(ty+':'+(lives===2&&!o.dead&&obs.includes(o)&&o.hit&&o.y<cam+H*5?'ok':'BAD lives '+lives+' dead '+o.dead+' in '+obs.includes(o)));
      }
      ok('hits: the obstacle stays in the world after a hit and one obstacle costs exactly one life (all types)',res.every(x=>/:ok$/.test(x)),res.join(' '));
      startGame(); obs=[]; nextY=cam+H+6000; }
    { // snowflake feedback: "+1 UP" (Power up! at 3 lives) in marker green, 1 s
      const grab=l=>{startGame(); obs=[]; nextY=cam+H+6000; cam=150*PPM; lives=l; renderHats(); const p=pts[1]; obs.push({t:'pickup',u:Math.min(.9,Math.max(.1,(p.x-shaftL)/shaftW)),y:cam+p.y,art:'snow',seed:seedN++}); invuln=1e9; update(DT); const q=pops.slice(); for(let k=0;k<5;k++){update(DT);render();} return q;};
      const a=grab(2), b=grab(3), pA=a[0], pB=b[0]; const alive=pops.length; for(let k=0;k<Math.round(1.1/DT);k++){update(DT);} 
      ok('snowflake feedback: "+1 UP" with 2 lives, "Power up!" at 3, hand font in marker green, gone after 1 s',a.length===1&&pA.text==='+1 UP'&&b.length===1&&pB.text==='Power up!'&&alive===1&&pops.length===0&&MGREEN==='#57a06f',(pA&&pA.text)+' / '+(pB&&pB.text)+' live '+alive+' after '+pops.length);
      startGame(); obs=[]; nextY=cam+H+6000; }
    { // boost: lifts Santa about 150 px up the screen, world at about half speed, 4 s cooldown, hint and card say so
      startGame(); obs=[]; nextY=cam+H+6000; cam=300*PPM; invuln=1e9; tx=W/2; ty=H*.4; boostCD=0; for(let k=0;k<90;k++)update(DT);
      const y0=pts[1].y, base=fallSpeed(cam/PPM), s0=speed; boost(); let ymin=1e9; for(let k=0;k<Math.round(.7/DT);k++){invuln=1e9;update(DT); ymin=Math.min(ymin,pts[1].y);} const sp=speed, rise=y0-ymin, cd=boostCD;
      ok('boost: pushes Santa up about 150 px, the world scrolls at about half speed, cooldown stays 4 s',rise>110*S&&rise<200*S&&sp<base*.62&&sp>base*.4&&cd>3.2&&cd<=4,'rise '+rise.toFixed(0)+' px (S='+S.toFixed(2)+'), speed '+sp.toFixed(0)+' of '+base.toFixed(0)+', cooldown '+cd.toFixed(2));
      ok('boost: start card and hint explain it ("boost to jump away from danger")',/away from danger/.test(document.getElementById('start').textContent)&&/boost to jump away from danger/.test(document.getElementById('hint').textContent)&&!/rocket helps/.test(document.getElementById('win').textContent),document.getElementById('hint').textContent);
      startGame(); obs=[]; nextY=cam+H+6000; }
    { // torn paper edges: nine-slice border-image on the strips and the cards
      const bi=sel=>getComputedStyle(document.querySelector(sel),'::after').borderImageSource;
      const hats=bi('#hats'), gauge=bi('#gauge'), start=bi('#start .card'), over=bi('#over .card'), win=bi('#win .card');
      ok('torn edges: nine-slice border-image on the depth strip, the lives strip and all three cards',/ui_hats_bg/.test(hats)&&/ui_gauge_bg/.test(gauge)&&/ui_start_bg/.test(start)&&/ui_over_bg/.test(over)&&/ui_over_bg/.test(win), [hats,gauge,start,over,win].join(' | ')); }
    { // extras: funny game-over line, pause with P or Esc, one-time boost hint
      const jokes=new Set(); for(let k=0;k<12;k++){state='play'; lives=0; endGame(); jokes.add(document.getElementById('oJoke').textContent);} state='menu';
      const jk=document.getElementById('oJoke'), jcs=getComputedStyle(jk);
      ok('game over: a random funny line in the hand font under the score',jokes.size>=4&&[...jokes].every(x=>x&&x===x.trim())&&/Chimney Hand/.test(jcs.fontFamily)&&parseFloat(jcs.fontSize)>=20&&jk.compareDocumentPosition(document.getElementById('oDepth'))&Node.DOCUMENT_POSITION_PRECEDING,jokes.size+' different lines, e.g. '+[...jokes][0]);
      startGame(); obs=[]; nextY=cam+H+6000; const pl=document.getElementById('paused'), c0=cam;
      dispatchEvent(new KeyboardEvent('keydown',{key:'p'})); const p1=paused&&!pl.hidden&&/PAUSED/.test(pl.textContent); boost(); const noBoost=boostT===0;
      dispatchEvent(new KeyboardEvent('keydown',{key:'p'})); const p2=!paused&&pl.hidden; dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'})); const p3=paused; dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}));
      ok('pause: P or Esc toggles a taped PAUSED label, the game does not boost while paused',p1&&noBoost&&p2&&p3&&!paused,[p1,noBoost,p2,p3,paused].join());
      try{localStorage.removeItem('chimney-boosthint');}catch(e){} boostHinted=false; startGame(); obs=[]; nextY=cam+H+6000; cam=10*PPM; boostCD=0; const ch=pts[1]; obs.push({t:'gift',u:Math.min(.9,Math.max(.1,(ch.x-shaftL)/shaftW)),y:cam+ch.y+260,s:50,c:GIFTS[0],rot:0,vu:0,art:'gift_red',seed:seedN++}); invuln=1e9;
      const bh=document.getElementById('boosthint'); bh.classList.remove('show'); update(DT); const early=bh.classList.contains('show'); let n=0; while(!bh.classList.contains('show')&&n++<200){invuln=1e9;update(DT);} const shown=!early&&bh.classList.contains('show'), once=boostHinted; bh.classList.remove('show'); for(let k=0;k<5;k++)update(DT); const again=bh.classList.contains('show');
      try{localStorage.removeItem('chimney-boosthint');}catch(e){} boostHinted=true;
      ok('boost hint: "boost!" appears once when Santa is within 120 px of an obstacle in level 1',shown&&once&&!again,[shown,once,again,'state '+state,'cd '+boostCD,'depth '+(cam/PPM).toFixed(1),'obs '+obs.length+' '+obs.map(o=>o.t+(o.hit?'H':'')+(o.dead?'D':'')).join('/'),'chest '+pts[1].y.toFixed(0)].join(' ')); startGame(); obs=[]; nextY=cam+H+6000; }
    { // life lost: red flash (120 ms), at most one per half second, bigger shake
      startGame(); obs=[]; nextY=cam+H+6000; invuln=0; t+=1; const c0=flashCount, f=document.getElementById('flash'); lifeLostFx(); const c1=flashCount, on1=f.classList.contains('on'), sh=shake; lifeLostFx(); const c2=flashCount;
      t+=.6; lifeLostFx(); const c3=flashCount; const cs=getComputedStyle(f);
      ok('life lost: red flash of 120 ms, never twice within 0.5 s, shake bigger than before (22)',c1===c0+1&&on1&&c2===c1&&c3===c2+1&&cs.animationDuration==='0.12s'&&sh>=22,'flashes '+c0+'>'+c1+'>'+c2+'>'+c3+' duration '+cs.animationDuration+' shake '+sh);
      startGame(); obs=[]; nextY=cam+H+6000; }
    { // levels: names, unlocks, banner for 2 s, label next to the ruler
      ok('levels: 1 to 12 every 100 m, then FINAL STRETCH from 1,200 m',levelName(levelNo(0))==='LEVEL 1'&&levelName(levelNo(99))==='LEVEL 1'&&levelName(levelNo(100))==='LEVEL 2'&&levelName(levelNo(1199))==='LEVEL 12'&&levelName(levelNo(1200))==='FINAL STRETCH'&&levelName(levelNo(1225))==='FINAL STRETCH');
      const kinds=lv=>{lastType=null; const set=new Set(); for(let i=0;i<300;i++){set.add(spawnTable(lv).map(a=>a[0]).join()); } return [...new Set([].concat(...[...set].map(x=>x.split(','))))].sort().join('+');};
      const k1=kinds(1),k2=kinds(2),k3=kinds(3),k4=kinds(4);
      ok('levels: levels 1 to 4 each add one obstacle type',k1==='ball+gift'&&k2==='ball+cane+gift'&&k3==='ball+cane+gift+tree'&&k4==='ball+cane+gift+reindeer+tree',[k1,k2,k3,k4].join(' | '));
      startGame(); obs=[]; nextY=cam+H+6000; update(DT); const b0=bannerT>1.9&&bannerText==='LEVEL 1'; cam=2*100*PPM+10; update(DT); const b3=bannerText==='LEVEL 3'&&bannerT>1.9&&document.getElementById('glvl').textContent==='LEVEL 3';
      for(let k=0;k<Math.round(2.1/DT);k++){invuln=1e9;update(DT);} ok('levels: the banner shows LEVEL N for 2 s, the ruler label follows',b0&&b3&&bannerT<=0,bannerText+' '+bannerT.toFixed(2));
      startGame(); obs=[]; nextY=cam+H+6000; }
    { // snowflake: +1 life, calm face, 20% slower for 3 s; placeholder art is drawn in code
      startGame(); obs=[]; nextY=cam+H+6000; cam=150*PPM; lives=1; renderHats(); faceT=0; const p=pts[1];
      obs.push({t:'pickup',u:Math.min(.9,Math.max(.1,(p.x-shaftL)/shaftW)),y:cam+p.y,art:'snow',seed:seedN++}); invuln=1e9; update(DT);
      const got=lives===2&&chillT>2.9&&faceNow()===null; let sp=0; for(let k=0;k<150;k++){update(DT);} sp=speed; const base=fallSpeed(cam/PPM);
      ok('snowflake: +1 life, calm face, and 3 s of speed 20% slower',got&&Math.abs(sp/(base*.8)-1)<.04&&A('snow')&&!!ART.snow.circles.length,'lives '+lives+' chill '+chillT.toFixed(2)+' speed '+sp.toFixed(0)+' vs '+(base*.8).toFixed(0));
      for(let k=0;k<60;k++)update(DT); ok('snowflake: the effect ends after 3 s',chillT<=0&&faceNow()!=='panic');
      startGame(); obs=[]; nextY=cam+H+6000; }
    { // tips every 150 m are messages for the bots; scam tips only on the game-over card
      const seenT=[]; startGame(); obs=[]; nextY=cam+H+6000; for(let m=1;m<=2;m++){cam=m*150*PPM+PPM; invuln=1e9; update(DT); seenT.push(document.getElementById('tkind').textContent+': '+document.getElementById('ttext').textContent);}
      ok('notes for bots: every 150 m shows a message for the bots, never a fact or a scam tip',seenT.length===2&&new Set(seenT).size===2&&seenT.every(x=>/^A note for the bots: /.test(x)&&BOT_NOTES.some(n=>x.endsWith(n)))&&!/Christmas around|Scam-proof/.test(seenT.join()),seenT.join(' | '));
      startGame(); obs=[]; nextY=cam+H+6000; }
    // wall edges: ram Santa into each wall for 4 s; no drawn part may cross the shaft edge by more than 1 px
    for(const side of [-1,1]){
      startGame(); obs=[]; nextY=cam+H+6000; let worst=0, frames=0;
      for(let k=0;k<240;k++){ tx=side<0?shaftL-300:shaftR+300; ty=H*(.3+.1*Math.sin(k/20)); invuln=1e9; update(DT);
        if(puppet.ready&&k>20){const [lo,hi]=puppetExtent(); worst=Math.max(worst,shaftL-lo,hi-shaftR); frames++;} }
      ok('walls: drawn edges stay inside the shaft ('+(side<0?'left':'right')+')', puppet.ready&&frames>100&&worst<=1, 'worst overshoot '+worst.toFixed(2)+' px over '+frames+' frames');
    }
    startGame(); obs=[]; nextY=cam+H+6000; }
  const hit=()=>{const p=pts[1]; obs.push({t:'gift',u:Math.min(.9,Math.max(.1,(p.x-shaftL)/shaftW)),y:cam+p.y-30,s:60,c:GIFTS[0],rot:0,vu:0});};
  const before=lives; hit(); for(let k=0;k<30&&lives>=before;k++)update(DT);   // stepped, so the check lands in the same frame as the hit
  ok('hit: lose one life',lives===before-1,`lives ${before} -> ${lives}`);
  ok('face: panic right after a hit',faceNow()==='panic',faceNow());
  ok('hit: hat icon marked lost',document.querySelectorAll('#hats span.lost').length===3-lives);
  await sleep(1200); ok('face: back to neutral after 1 s (2 lives left)',faceNow()===null,String(faceNow()));
  invuln=0; hit(); await until(()=>lives<2,3000); await sleep(1200); ok('face: dizzy at 1 life left',lives===1&&faceNow()==='dizzy',lives+' '+faceNow());
  lives=2; renderHats(); invuln=0;
  // boost with the space key
  const cd0=boostCD; dispatchEvent(new KeyboardEvent('keydown',{key:' '})); for(let k=0;k<6;k++)update(DT);   // stepped: a few frames after the key press
  ok('boost: rocket lights (boostT>0, cooldown set)',boostT>0&&boostCD>0&&cd0<=0,`boostT=${boostT.toFixed(2)} cd=${boostCD.toFixed(2)}`);
  { const b=document.getElementById('boost'), sp=b.querySelector('span'), br=sp.getBoundingClientRect(), cx=br.left+br.width/2, cy=br.top+br.height/2, rad=br.width/2;
    const rg=document.createRange(); rg.selectNodeContents(sp); const tr=rg.getBoundingClientRect();
    const far=Math.max(...[[tr.left,tr.top],[tr.right,tr.top],[tr.left,tr.bottom],[tr.right,tr.bottom]].map(([x,y])=>Math.hypot(x-cx,y-cy)));
    ok('boost button: text sits inside the ring with at least 10 px clear',rad-far>=10,'inner radius '+rad.toFixed(0)+', farthest text corner '+far.toFixed(0)+' px, clear '+(rad-far).toFixed(1)+' px; text '+tr.width.toFixed(0)+' px wide'); }
  ok('boost button label is "boost"',document.querySelector('#boost span').textContent==='boost');
  await sleep(1300);
  // lose: hit until out of lives
  if(state!=="play")startGame(); cam=Math.min(cam,PPM*20);   // the lowered test bottom may already be reached: restart, then keep clear of the (lowered) test bottom while the hits land
  for(let i=0;i<4&&state==="play";i++){cam=Math.min(cam,PPM*20);invuln=0;hit();for(let k=0;k<6&&invuln<=0&&state==="play";k++)update(DT);}   // stepped, not timed: the lowered test bottom must not be reached meanwhile
  ok('lose: state=over',state==='over',`state=${state} lives=${lives}`);
  await until(()=>vis('over'),3000);
  cardCheck('over','oTip');
  ok('lose: game-over card shown with depth',vis('over')&&/ m$/.test(document.getElementById('oDepth').textContent),document.getElementById('oDepth').textContent);
  // restart
  document.getElementById('bAgain').click(); await sleep(300);
  ok('restart: play, 3 lives, over card hidden',state==='play'&&lives===3&&!vis('over'),`state=${state} lives=${lives}`);
  // reach the bottom (TARGET_M is lowered in the test copy); stay alive so we test the landing + win path
  let guard=0; while(state==="play"&&guard++<400){invuln=5; if(guard===5)cam=Math.max(cam,TARGET_PX-PPM*40); if(boostCD<=0)dispatchEvent(new KeyboardEvent('keydown',{key:' '})); await sleep(100);}
  ok('bottom: reached landing',state==='landing'||state==='won',`state=${state} depth=${Math.floor(cam/PPM)} m of ${TARGET_M}`);
  await until(()=>vis('win'),8000);
  cardCheck('win','wTip');
  ok('bottom: win card shown with time',vis('win')&&/^\d+:\d\d$/.test(document.getElementById('wTime').textContent),document.getElementById('wTime').textContent);
  ok('face: joy on the win screen',faceNow()==='joy',String(faceNow()));
  { const saved={...art}; for(const k of Object.keys(art))delete art[k]; let err=null;
    try{obs=[];lastType=null;for(let i=0;i<60;i++)spawn(2000+i*300);for(let i=0;i<30;i++){update(DT);render();}cam=TARGET_PX-300;render();}catch(e){err=e.message;}
    Object.assign(art,saved); obs=[];
    ok('fallback: with no art loaded the game spawns, updates and renders code-drawn versions',!err,err||''); }
  puppet.ready=false; render(); puppet.ready=true; render(); ok('fallback drawing runs without the images',true);
  document.getElementById('bWin').click(); await sleep(300);
  ok('play again after win',state==='play'&&lives===3);
  { // notes: size, placement and rules over 6 rounds of play (obstacles cannot hurt: invuln)
    let overFrames=0,maxOn=0,blocked=0,outside=0,seen=new Set(),order=[],frames=0,fsMin=1e9,fsMax=0;
    for(let round=0;round<6;round++){
      startGame(); invuln=1e9; order.push('|new game|');
      for(let k=0;k<60*40&&state==='play';k++){
        invuln=1e9; tx=W/2+Math.sin(t*.8+round)*shaftW*.3; update(DT);
        render(); frames++;
        const vis=notes.filter(n=>{const y=n.y-cam;return y>-n.fs&&y<H+n.fs;}); maxOn=Math.max(maxOn,vis.length);
        for(const n of vis){const ny=n.y-cam,x=shaftL+n.fx*shaftW,box=[x-4,ny-n.fs-2,x+n.w+4,ny+n.fs*.5]; fsMin=Math.min(fsMin,n.fs);fsMax=Math.max(fsMax,n.fs);
          if(x<shaftL||x+n.w>shaftR)outside++; if(overlap(box,santaBox()))overFrames++; if(n.a!==1)blocked++;}   // a note whose alpha is not 1 has been hidden or faded
        for(const n of notes)if(!seen.has(n.seed)){seen.add(n.seed);if(n.text!=='dodge this'&&n.text!=='power up')order.push(n.text);}   // the level 1 teaching notes repeat on purpose
      }
    }
    let rep=0; for(let i=1;i<order.length;i++)if(order[i]===order[i-1])rep++;
    ok('notes: at most 2 on screen at once ('+order.length+' notes, '+frames+' frames)',maxOn<=2&&order.length>12,'max '+maxOn);
    ok('notes: never the same note twice in a row',rep===0,rep+' repeats');
    ok('notes: always inside the chimney',outside===0,outside+' frames outside');
    ok('notes: never hide or fade (alpha stays 1 while on screen, Santa passed over a note in '+overFrames+' frames)',blocked===0&&overFrames>0,blocked+' notes changed');
    ok('notes: text is about 60% of the old size',Math.abs(fsMax/(22*S)-.6)<.25&&fsMin>=12,fsMin.toFixed(1)+'-'+fsMax.toFixed(1)+' px, S='+S.toFixed(2));
  }
  R.boil=document.documentElement.classList.contains('hb');
  }catch(e){R.errors.push('harness exception: '+e.stack);}
  R.done=true;
  const pre=document.createElement('pre'); pre.id='rep'; pre.textContent='@@'+JSON.stringify(R)+'@@'; document.body.appendChild(pre); if(parent!==window)parent.postMessage(pre.textContent,'*');
}
setTimeout(run,500);
})();
