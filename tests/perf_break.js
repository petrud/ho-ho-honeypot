/* Injected by tests/perf.py --break: per-function share of render() time at 600 m */
(function(){
const names=['drawWalls','drawSides','drawStack','drawSantaAll','drawHearth','drawNote','drawDoodle','drawArt','drawHearth'];
const acc={}, R={};
const flush=()=>{try{ctx.getImageData(0,0,1,1);}catch(e){}};
for(const n of new Set(names)){ try{ const f=eval(n); eval(n+'=function(){const a=performance.now();const r=f.apply(this,arguments);flush();acc["'+n+'"]=(acc["'+n+'"]||0)+performance.now()-a;return r;}'); }catch(e){R[n]='skip '+e.message;} }
addEventListener('load',()=>{try{
  startGame(); cam=600*PPM; nextY=cam+H+200; nextNoteY=cam+H+600; const N=150; let tot=0;
  for(let i=0;i<N+30;i++){ if(i===30){for(const k in acc)acc[k]=0;tot=0;} invuln=1e9; tx=W/2+Math.sin(t*.7)*shaftW*.3; ty=H*.34; update(DT); const a=performance.now(); render(); flush(); if(i>=30)tot+=performance.now()-a; }
  R.totalPerFrame=+(tot/N).toFixed(2); for(const k in acc)R[k]=+(acc[k]/N).toFixed(2);
  R.canvas=[cv.width,cv.height]; R.DPR=DPR;
}catch(e){R.error=e.message;}
const pre=document.createElement('pre');pre.id='perf';pre.textContent='@@'+JSON.stringify({dpr:devicePixelRatio,W:0,H:0,phases:{},series:[],error:null,brk:R})+'@@';document.body.appendChild(pre);});
})();
