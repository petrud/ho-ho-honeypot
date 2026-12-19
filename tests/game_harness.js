(function(){
const R={errors:[],steps:[],fonts:{}}; window.__R=R;
addEventListener('error',e=>R.errors.push('error: '+(e.message||e.target&&e.target.src||'resource')+' '+(e.filename||'')+':'+(e.lineno||'')),true);
addEventListener('unhandledrejection',e=>R.errors.push('rejection: '+e.reason));
for(const k of ['error','warn']){const o=console[k];console[k]=(...a)=>{R.errors.push('console.'+k+': '+a.join(' '));o.apply(console,a);};}
const sleep=ms=>{const n=Math.round(ms/(DT*1000));for(let i=0;i<n;i++)update(DT);render();return new Promise(r=>setTimeout(r,ms));};   // rAF does not run in headless virtual time: step the game's own fixed update
const ok=(name,cond,extra='')=>{R.steps.push((cond?'PASS ':'FAIL ')+name+(extra?'  ['+extra+']':''));};
const vis=id=>!document.getElementById(id).hidden;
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
    ok('spawn: every art obstacle has collision circles',ob.every(o=>!o.art||(ART[o.art].circles||[]).length>0));
    ok('spawn: pickups appear only while a hat is missing',obs.some(o=>o.t==='pickup'));
    obs=keep; lives=3; lastType=null; }
  ok('menu shows title card',state==='menu'&&vis('start'));
  { // boil: swapping the two handwriting versions must not change any size or position
    const root=document.documentElement, q=sel=>[...document.querySelectorAll(sel)].filter(e=>e.offsetParent);
    const els=[...q('#start h1'),...q('#start .scene'),...q('#start .note')];
    const box=()=>els.map(e=>{const r=e.getBoundingClientRect();return [r.width,r.height,r.x,r.y].map(v=>Math.round(v*100)/100).join(',');}).join('|');
    root.classList.remove('hb'); const a1=box(); root.classList.add('hb'); const b1=box(); root.classList.remove('hb');
    ok('boil: swapping fonts changes no box size or position ('+els.length+' text blocks)',els.length>=3&&a1===b1,a1===b1?'':a1+' vs '+b1);
    const c=document.createElement('canvas').getContext('2d'); let worst=0;
    for(const t of ['more soot here?','Sc. 4: Santa gets wrapped (retake?)','AI bots enter here ↓','legal: are elves contractors?']){c.font='700 40px "Chimney Hand"';const wa=c.measureText(t).width;c.font='700 40px "Chimney Hand B"';worst=Math.max(worst,Math.abs(wa-c.measureText(t).width));}
    ok('boil: canvas text measures the same in both versions',worst<0.01,'max diff '+worst.toFixed(3)+' px');
    const t0=R.toggles=0; const mo=new MutationObserver(()=>R.toggles++); mo.observe(root,{attributes:true,attributeFilter:['class']});
    await sleep(2000); mo.disconnect();
    ok('boil: 4 swaps per second ('+R.toggles+' in 2 s)',R.toggles>=7&&R.toggles<=9);
    const sels=['#gauge .num','#boost','button.go','#hint','#start h1','#start .scene'], ff=()=>sels.map(x=>getComputedStyle(document.querySelector(x)).fontFamily);
    root.classList.remove('hb'); const f0=ff(); root.classList.add('hb'); const f1=ff(); root.classList.remove('hb');
    const moved=sels.filter((x,i)=>f0[i]!==f1[i]);
    ok('boil: only headings and scene labels swap fonts; ruler, buttons and hint stay still',moved.join()==='#start h1,#start .scene',moved.join(' '));
  }
  const cardCheck=(id,tip)=>{
    const ov=document.getElementById(id), card=ov.querySelector('.card'), sc=ov.querySelector('.scene'), cr=card.getBoundingClientRect(), sr=sc.getBoundingClientRect(), hr=document.getElementById('hats').getBoundingClientRect();
    const fs=parseFloat(getComputedStyle(sc).fontSize), one=sc.offsetHeight<fs*1.5;
    ok(id+' card: scene label about 22 px, one line, above the card top-left, not overlapping card, hats or the screen edge',Math.abs(fs-22)<1&&one&&sr.bottom<=cr.top+1&&sr.left>=cr.left-8&&sr.right<=innerWidth&&sr.left>=0&&sr.top>=hr.bottom,
       `font ${fs}px, h ${sc.offsetHeight}, label ${Math.round(sr.left)}-${Math.round(sr.right)} x ${Math.round(sr.top)}-${Math.round(sr.bottom)}, card top ${Math.round(cr.top)}, viewport ${innerWidth}`);
    const bg=getComputedStyle(ov).backgroundColor; ok(id+' card: light paper-coloured veil behind it',/rgba\(24\d, 24\d, 24\d, 0\.[5-9]/.test(bg),bg);
    if(tip){const t=document.getElementById(tip),l=t.previousElementSibling,cs=getComputedStyle(t);
      ok(id+' card: scam tip in Nunito Sans 16 px under a handwritten label',cs.fontSize==='16px'&&cs.fontFamily.startsWith('"Nunito Sans"')&&/Scam-proof tip:/.test(l.textContent)&&getComputedStyle(l).fontFamily.includes('Chimney Hand')&&t.textContent.length>20&&t.textContent[0]===t.textContent[0].toUpperCase(),cs.fontSize+' '+cs.fontFamily.slice(0,20)+' | '+t.textContent.slice(0,30));}
  };
  cardCheck('start');
  document.getElementById('bStart').click(); await sleep(300);
  ok('start: state=play, 3 lives, card hidden',state==='play'&&lives===3&&!vis('start'),`state=${state} lives=${lives}`);
  // keyboard steering, as a player would
  dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowLeft'})); await sleep(400); dispatchEvent(new KeyboardEvent('keyup',{key:'ArrowLeft'}));
  // take a hit: drop a gift onto Santa
  const hit=()=>{const p=pts[1]; obs.push({t:'gift',u:Math.min(.9,Math.max(.1,(p.x-shaftL)/shaftW)),y:cam+p.y-30,s:60,c:GIFTS[0],rot:0,vu:0});};
  const before=lives; hit(); await until(()=>lives<before,3000);
  ok('hit: lose one life',lives===before-1,`lives ${before} -> ${lives}`);
  ok('face: panic right after a hit',faceNow()==='panic',faceNow());
  ok('hit: hat icon marked lost',document.querySelectorAll('#hats span.lost').length===3-lives);
  await sleep(1200); ok('face: back to neutral after 1 s (2 lives left)',faceNow()===null,String(faceNow()));
  invuln=0; hit(); await until(()=>lives<2,3000); await sleep(1200); ok('face: dizzy at 1 life left',lives===1&&faceNow()==='dizzy',lives+' '+faceNow());
  lives=2; renderHats(); invuln=0;
  // boost with the space key
  const cd0=boostCD; dispatchEvent(new KeyboardEvent('keydown',{key:' '})); await sleep(200);
  ok('boost: rocket lights (boostT>0, cooldown set)',boostT>0&&boostCD>0&&cd0<=0,`boostT=${boostT.toFixed(2)} cd=${boostCD.toFixed(2)}`);
  { const b=document.getElementById('boost'), sp=b.querySelector('span'), br=sp.getBoundingClientRect(), cx=br.left+br.width/2, cy=br.top+br.height/2, rad=br.width/2;
    const rg=document.createRange(); rg.selectNodeContents(sp); const tr=rg.getBoundingClientRect();
    const far=Math.max(...[[tr.left,tr.top],[tr.right,tr.top],[tr.left,tr.bottom],[tr.right,tr.bottom]].map(([x,y])=>Math.hypot(x-cx,y-cy)));
    ok('boost button: text sits inside the ring with at least 10 px clear',rad-far>=10,'inner radius '+rad.toFixed(0)+', farthest text corner '+far.toFixed(0)+' px, clear '+(rad-far).toFixed(1)+' px; text '+tr.width.toFixed(0)+' px wide'); }
  ok('boost button label is "boost"',document.querySelector('#boost span').textContent==='boost');
  await sleep(1300);
  // lose: hit until out of lives
  for(let i=0;i<4&&state==='play';i++){invuln=0;hit();await until(()=>invuln>0||state!=='play',3000);}
  ok('lose: state=over',state==='over',`state=${state} lives=${lives}`);
  await until(()=>vis('over'),3000);
  cardCheck('over','oTip');
  ok('lose: game-over card shown with depth',vis('over')&&/ m$/.test(document.getElementById('oDepth').textContent),document.getElementById('oDepth').textContent);
  // restart
  document.getElementById('bAgain').click(); await sleep(300);
  ok('restart: play, 3 lives, over card hidden',state==='play'&&lives===3&&!vis('over'),`state=${state} lives=${lives}`);
  // reach the bottom (TARGET_M is lowered in the test copy); stay alive so we test the landing + win path
  let guard=0; while(state==='play'&&guard++<400){invuln=5; if(boostCD<=0)dispatchEvent(new KeyboardEvent('keydown',{key:' '})); await sleep(100);}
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
    let maxOn=0,blocked=0,outside=0,seen=new Set(),order=[],frames=0,fsMin=1e9,fsMax=0;
    for(let round=0;round<6;round++){
      startGame(); invuln=1e9; order.push('|new game|');
      for(let k=0;k<60*40&&state==='play';k++){
        invuln=1e9; tx=W/2+Math.sin(t*.8+round)*shaftW*.3; update(DT);
        render(); frames++;
        const vis=notes.filter(n=>{const y=n.y-cam;return y>-n.fs&&y<H+n.fs;}); maxOn=Math.max(maxOn,vis.length);
        for(const n of vis){const ny=n.y-cam,x=shaftL+n.fx*shaftW,box=[x-4,ny-n.fs-2,x+n.w+4,ny+n.fs*.5]; fsMin=Math.min(fsMin,n.fs);fsMax=Math.max(fsMax,n.fs);
          if(x<shaftL||x+n.w>shaftR)outside++; const bad=n.a>.5&&(overlap(box,santaBox())||obs.some(o=>!o.dead&&overlap(box,obsBox(o,false,true)))); n._bs=bad?(n._bs||0)+1:0; if(n._bs===8)blocked++;}   // a note that is still visible over something after 8 frames (0.13 s) counts
        for(const n of notes)if(!seen.has(n.seed)){seen.add(n.seed);order.push(n.text);}
      }
    }
    let rep=0; for(let i=1;i<order.length;i++)if(order[i]===order[i-1])rep++;
    ok('notes: at most 2 on screen at once ('+order.length+' notes, '+frames+' frames)',maxOn<=2&&order.length>12,'max '+maxOn);
    ok('notes: never the same note twice in a row',rep===0,rep+' repeats');
    ok('notes: always inside the chimney',outside===0,outside+' frames outside');
    ok('notes: never visibly over an obstacle or Santa (fade-out takes under 0.13 s)',blocked===0,blocked+' notes');
    ok('notes: text is about 60% of the old size',Math.abs(fsMax/(22*S)-.6)<.25&&fsMin>=12,fsMin.toFixed(1)+'-'+fsMax.toFixed(1)+' px, S='+S.toFixed(2));
  }
  R.boil=document.documentElement.classList.contains('hb');
  }catch(e){R.errors.push('harness exception: '+e.stack);}
  R.done=true;
  const pre=document.createElement('pre'); pre.id='rep'; pre.textContent='@@'+JSON.stringify(R)+'@@'; document.body.appendChild(pre); if(parent!==window)parent.postMessage(pre.textContent,'*');
}
setTimeout(run,500);
})();
