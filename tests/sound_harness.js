/* Injected INSIDE the game's closure by tests/sound_check.py. Renders every sound offline (as the game plays it, master volume 0.32) and posts the peak and RMS of each. */
(function(){
addEventListener('load',async()=>{
  const out={levels:null,sounds:{},error:null};
  try{
    sfx.start(); out.levels=sfx.levels;
    const defs={oof_gift:()=>sfx.hit('gift',true),oof_ball:()=>sfx.hit('ball',true),oof_tree:()=>sfx.hit('tree',true),oof_stocking:()=>sfx.hit('stocking',true),oof_phone:()=>sfx.hit('phone',true),bonk_cane:()=>sfx.hit('cane',true),huh_reindeer:()=>sfx.hit('reindeer',true),life_lost_gift_with_duck:()=>sfx.hit('gift',false),gameover:()=>sfx.over(),boost:()=>sfx.boost(),sleigh_bell:()=>sfx.bell(),pill_chime:()=>sfx.cookie(),level:()=>sfx.level(),win:()=>sfx.win()};
    for(const k in defs){const m=await sfx.measure(defs[k],k==='gameover'?2.4:2.2); out.sounds[k]=m;}
    out.sounds.music_loop=await sfx.measure(()=>sfx.musicSample(80),16.4);   // one full 16 s loop of the soundtrack
  }catch(e){out.error=e.message+' '+e.stack;}
  fetch(location.hash.slice(1),{method:'POST',mode:'no-cors',body:JSON.stringify(out)});
});
})();
