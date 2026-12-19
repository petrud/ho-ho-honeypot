/* Injected INSIDE the game's closure by tests/shots.py. Builds one scene (from the #scene= hash) by stepping the game's own update/render. */
(function(){
const q=(k)=>{const m=location.hash.match(new RegExp(k+'=([\\w.-]+)'));return m&&m[1];};
const sc=q('scene'); if(!sc)return;
let keepInv=false; const step=sec=>{for(let i=0;i<Math.round(sec*60);i++)update(DT);if(keepInv)invuln=1e9+1/12;render();};   // the odd value keeps the blink on its visible frame
const wait=ms=>new Promise(r=>setTimeout(r,ms));
setTimeout(async()=>{
  try{
    await document.fonts.ready; await wait(1200);
    const depth=parseFloat(q('depth')||'60');
    if(sc==='title'){step(.3);}
    else if(sc==='pose'){
      const h=q('pose')||'front';
      const POSES={front:{rot:0,ov:{}},left:{rot:-38,ov:{4:[-40,-22],6:[24,10]}},right:{rot:38,ov:{4:[-24,10],6:[40,-22]}},
        tumble:{rot:125,ov:{3:[-26,-6],4:[-44,-18],5:[18,14],6:[30,24],7:[-16,50],8:[-30,66],9:[14,58],10:[26,80]}},
        upside:{rot:180,ov:{3:[-18,-10],4:[-24,-30],5:[18,-10],6:[24,-30]}},win:{rot:0,ov:{3:[-24,-2],4:[-34,-32],5:[24,-2],6:[34,-32]}}};
      const p=POSES[h]; update=()=>{}; show(null); state=h==='win'?'won':'play'; lives=3; invuln=0; faceT=h==='tumble'?0.6:0; if(h==='upside')lives=1;
      initSanta(W/2,H*.45); const a=p.rot*Math.PI/180,c=Math.cos(a),s_=Math.sin(a),cx=W/2,cy=H*.45;
      SANTA_O.forEach(([x,y],i)=>{const o=p.ov[i]||[x,y]; pts[i].x=pts[i].ox=cx+(o[0]*c-o[1]*s_)*S*SK; pts[i].y=pts[i].oy=cy+(o[0]*s_+o[1]*c)*S*SK;});
      cam=700; t=h==='win'?3.45:h==='front'?3.6:1.7; boilK=0; render();
    }
    else if(sc==='boost'){document.getElementById('bStart').click();invuln=1e9;tx=W/2;ty=H*.34;step(2);boost();step(.35);}
    else if(sc==='level1'||sc==='level3'||sc==='pill'){
      document.getElementById('bStart').click(); tx=W/2; ty=H*.34; invuln=1e9; keepInv=true;
      if(sc==='level1'){while(cam<1500&&state==='play'){step(.2);tx=W/2+Math.sin(t*.7)*shaftW*.2;} step(.1);}
      else if(sc==='level3'){cam=200*PPM-40; obs=[]; notes=[]; nextY=cam+H+300; nextNoteY=cam+H+900; step(.5);}
      else {cam=150*PPM; obs=[]; notes=[]; nextY=cam+H+3000; nextNoteY=cam+H+3000; tx=W/2-shaftW*.18; step(.4); obs.push({t:'pickup',u:.62,y:cam+H*.5,art:'pill',seed:seedN++,tutor:true}); bannerT=0; queueNote({y:cam+H*.5-60,side:1,text:'grab this',col:PENCIL_RED,rot:.03,target:obs[obs.length-1],seed:seedN++}); step(.15);}
    }
    else if(sc==='flash'||sc==='plusone'){
      document.getElementById('bStart').click(); tx=W/2; ty=H*.34; invuln=1e9; keepInv=true;
      while(cam<1500&&state==='play'){step(.2);tx=W/2+Math.sin(t*.7)*shaftW*.2;} bannerT=0;
      if(sc==='flash'){keepInv=false; lives=2; renderHats(); lifeLostFx(); const f=document.getElementById('flash'); f.style.animation='none'; f.style.opacity='1'; step(.05);}   // frozen at the peak of the 120 ms flash
      else {const c=pts[1]; lives=2; renderHats(); obs.push({t:'pickup',u:Math.min(.9,Math.max(.1,(c.x-shaftL)/shaftW)),y:cam+c.y,art:'pill',seed:seedN++}); step(.06); for(let i=0;i<14;i++)step(.016);}
    }
    else if(sc==='mid'||sc==='over'||sc==='win'){
      document.getElementById('bStart').click(); tx=W/2+shaftW*.12; ty=H*.34;
      invuln=1e9; keepInv=true; while(cam/PPM<depth&&state==='play'){step(.25);tx=W/2+Math.sin(t*.7)*shaftW*.25;}
      if(sc==='over'){keepInv=false;invuln=0;lives=1;faceT=0;step(.2);cam=cam;endGame();step(1.2);}
      if(sc==='win'){keepInv=false;cam=TARGET_PX-H*.2;invuln=1e9;step(.5);while(state==='play')step(.1);while(state==='landing'&&landT<1.7)step(.1);winGame();step(.5);}
      if(sc==='mid'){step(.2);for(const [dy,tx2,col] of [[.55,'more soot here?',PENCIL_RED],[.82,'keep Santa floppy!!',GRAPH]]){queueNote({y:cam+H*dy,side:0,text:tx2,col,rot:-.04,seed:seedN++,ul:dy<.6});}for(const n of notes)n.a=1;step(.1);for(const n of notes)n.a=1;render();}
    }
    await wait(100); render();
  }catch(e){document.title='ERR '+e.message;}
  document.body.setAttribute('data-ready','1');
},300);
})();
