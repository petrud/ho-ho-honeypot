/* Injected INSIDE the game's closure by tests/shots.py. Builds one scene (from the #scene= hash) by stepping the game's own update/render. */
(function(){
const q=(k)=>{const m=location.hash.match(new RegExp(k+'=([\\w.-]+)'));return m&&m[1];};
const sc=q('scene'); if(!sc)return;
const step=sec=>{for(let i=0;i<Math.round(sec*60);i++)update(DT);render();};
const wait=ms=>new Promise(r=>setTimeout(r,ms));
setTimeout(async()=>{
  try{
    await document.fonts.ready; await wait(1200);
    const depth=parseFloat(q('depth')||'60');
    if(sc==='title'){step(.3);}
    else if(sc==='boost'){document.getElementById('bStart').click();invuln=1e9;tx=W/2;ty=H*.34;step(2);boost();step(.35);}
    else if(sc==='mid'||sc==='over'||sc==='win'){
      document.getElementById('bStart').click(); tx=W/2+shaftW*.12; ty=H*.34;
      invuln=1e9; while(cam/PPM<depth&&state==='play'){step(.25);tx=W/2+Math.sin(t*.7)*shaftW*.25;}
      if(sc==='over'){invuln=0;lives=1;faceT=0;step(.2);cam=cam;endGame();step(1.2);}
      if(sc==='win'){cam=TARGET_PX-H*.2;invuln=1e9;step(.5);while(state==='play')step(.1);while(state==='landing'&&landT<1.7)step(.1);winGame();step(.5);}
      if(sc==='mid'){step(.2);for(const [dy,tx2,col] of [[.55,'more soot here?',PENCIL_RED],[.82,'keep Santa floppy!!',GRAPH]]){queueNote({y:cam+H*dy,side:0,text:tx2,col,rot:-.04,seed:seedN++,ul:dy<.6});}for(const n of notes)n.a=1;step(.1);for(const n of notes)n.a=1;render();}
    }
    await wait(100); render();
  }catch(e){document.title='ERR '+e.message;}
  document.body.setAttribute('data-ready','1');
},300);
})();
