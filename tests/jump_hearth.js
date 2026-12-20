/* Injected INSIDE the game's closure by tests/jump_hearth.py. Test-only: jump Santa to the hearth or force a game-over card.
   Not shipped with the site. */
(function(){
const q=(k)=>{const m=location.hash.match(new RegExp(k+'=([\\w.-]+)'));return m&&m[1];};
const sc=q('scene'); if(!sc)return;
const step=sec=>{for(let i=0;i<Math.round(sec*60);i++)update(DT); render();};
const wait=ms=>new Promise(r=>setTimeout(r,ms));
setTimeout(async()=>{
  try{
    await document.fonts.ready; await wait(1200);
    document.getElementById('bStart').click();
    tx=W/2; ty=H*.34; invuln=1e9; obs=[]; notes=[]; nextY=cam+H+8000; nextNoteY=cam+H+8000;
    if(sc==='hearth'){
      cam=TARGET_PX-H*.15; step(.2);
      while(state==='play')step(.1);
      while(state==='landing'&&landT<1.7)step(.1);
      if(state!=='won')winGame();
      step(.45);
    }else if(sc==='over'){
      cam=180*PPM; lives=1; invuln=0; endGame(); step(1.2);
    }
    await wait(80); render();
    const card=document.getElementById(sc==='hearth'?'win':'over');
    const lines=[...card.querySelectorAll('.scene,h2,p,.tip-label,button.go')].map(el=>el.textContent.trim()).filter(Boolean);
    document.body.setAttribute('data-card', JSON.stringify(lines));
  }catch(e){ document.title='ERR '+e.message; }
  document.body.setAttribute('data-ready','1');
},300);
})();
