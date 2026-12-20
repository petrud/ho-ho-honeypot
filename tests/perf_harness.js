/* Injected INSIDE the game's closure by tests/perf.py. Real wall-clock profile of the game's own update() + render().
   Runs synchronously on load (headless virtual time would report 0 ms). Output: JSON in <pre id="perf">. */
(function(){
const R={dpr:devicePixelRatio,W:0,H:0,phases:{},series:[]};
const flush=()=>{try{ctx.getImageData(0,0,1,1);}catch(e){}};          // force the canvas to finish drawing so the time is honest
const mem=()=>performance.memory?performance.memory.usedJSHeapSize/1048576:-1;
const keep=()=>{invuln=1e9; tx=W/2+Math.sin(t*.7)*shaftW*.3; ty=H*.34;};
const stat=a=>{const s=[...a].sort((x,y)=>x-y),n=s.length,sum=a.reduce((x,y)=>x+y,0);return {avg:+(sum/n).toFixed(2),p95:+s[Math.floor(n*.95)].toFixed(2),p99:+s[Math.floor(n*.99)].toFixed(2),worst:+s[n-1].toFixed(2),over25:a.filter(x=>x>25).length,n};};
let fcount=0; function perfExtra(){return 'audio nodes live '+(typeof sfx!=='undefined'?sfx.live:'?')+(typeof qual!=='undefined'?', quality '+qual+', dpr '+DPR:'');}
function churn(){ if(typeof sfx==='undefined')return; const k=fcount%240; if(k===0)sfx.boost(); if(k===60)sfx.hit('gift'); if(k===120)sfx.cookie(); if(k===180)sfx.bell(); try{burst(W/2,H*.3,['#e2434b','#f7d84a']);}catch(e){} }   // the sounds and particles a busy game makes
function frames(n){const u=[],r=[],a=[];for(let i=0;i<n;i++){if(state!=='play'){startGame();}keep();fcount++;if(fcount%60===0)churn();const t0=performance.now();update(DT);const t1=performance.now();render();flush();const t2=performance.now();u.push(t1-t0);r.push(t2-t1);a.push(t2-t0);}return {update:stat(u),render:stat(r),total:stat(a)};}
function go(){
  R.W=W;R.H=H;
  try{ if(typeof sfx!=='undefined'){sfx.start();sfx.force(true);} }catch(e){}   // force: build the nodes even though headless audio stays suspended, to count them
  startGame(); obs=[]; frames(120);                                   // warm-up
  startGame(); R.phases.m0=frames(600);
  startGame(); cam=600*PPM; nextY=cam+H+200; nextNoteY=cam+H+600; frames(60); R.phases.m600=frames(600);
  startGame(); cam=1000*PPM; nextY=cam+H+200; nextNoteY=cam+H+600; frames(60); R.phases.m1000=frames(600);
  // 3 minutes of play: 10,800 frames, restarting when the bottom is reached; sample every 10 s
  startGame(); const live=()=>({parts:parts.length,notes:notes.length,obs:obs.length,doodles:doodles.length,motes:motes.length});
  for(let s=0;s<18;s++){const f=frames(600); R.series.push({t:(s+1)*10,heapMB:+mem().toFixed(1),avg:f.total.avg,worst:f.total.worst,depth:Math.floor(cam/PPM),...live(),extra:(typeof perfExtra==='function'?perfExtra():null)});}
  R.done=true;
}
addEventListener('load',()=>{try{go();}catch(e){R.error=e.message+' '+e.stack;}const pre=document.createElement('pre');pre.id='perf';pre.textContent='@@'+JSON.stringify(R)+'@@';document.body.appendChild(pre);});
})();
