/* Injected inside the game's closure by tests/bot_play.py. A simple dodging bot plays full-length runs (1,225 m) to show the game stays playable. */
(function(){
const R={runs:[],errors:[]}; addEventListener('error',e=>R.errors.push(e.message));
const SKX=typeof SK==='undefined'?1:SK, HALF=()=>40*S*SKX;                      // half width the bot keeps clear around Santa's chest
setTimeout(async()=>{
  try{
    await document.fonts.ready; await new Promise(r=>setTimeout(r,1500));
    for(let run=0;run<8;run++){
      startGame(); lives=99; let steps=0;
      while((state==='play')&&steps<60*400){
        steps++; const y0=pts[1].y, x0=pts[1].x; let best=null,bestCost=1e9;
        const blocks=[];
        for(const o of obs){ if(o.dead||o.t==='pickup')continue; const ag=typeof artGeo==='function'?artGeo(o):null; if(ag){for(const [cx,cy,cr] of ag.circ)if(cy>y0-90*S*SKX&&cy<y0+(220+speed*.35)*S*SKX)blocks.push([cx-cr,cx+cr]);}
          else{const g=geo(o),cy=g.cy!==undefined?g.cy:g.y+g.h/2; if(cy>y0-90*S*SKX&&cy<y0+(220+speed*.35)*S*SKX){const w=(g.w||g.s||g.r*2||40)/2,cx=g.cx!==undefined?g.cx:g.x+g.w/2;blocks.push([cx-w,cx+w]);}} }
        for(let x=shaftL+HALF()*.7;x<=shaftR-HALF()*.7;x+=6){
          let free=true; for(const [a,b] of blocks)if(x+HALF()>a&&x-HALF()<b){free=false;break;}
          const cost=Math.abs(x-tx)+(free?0:1e5); if(cost<bestCost){bestCost=cost;best=x;}
        }
        tx=best; ty=H*.32; usingKeys=false; update(DT);
      }
      R.runs.push({run,hits:99-lives,state,depth:Math.floor(cam/PPM),seconds:Math.round(runT)});
    }
  }catch(e){R.errors.push('exception '+e.stack);}
  const pre=document.createElement('pre'); pre.id='rep'; pre.textContent='@@'+JSON.stringify(R)+'@@'; document.body.appendChild(pre);
},300);
})();
