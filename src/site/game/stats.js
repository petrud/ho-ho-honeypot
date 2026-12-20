/* Stats client for the live counter. Polls GET /api/stats every 30 s and never invents numbers:
   anything missing, unreachable, malformed or zero shows "counting starts soon". Set window.STATS_URL to point at another host. */
(function(){
  const URL_=window.STATS_URL||'/api/stats', EVERY=30000, TIMEOUT=8000, MAX_FAILS=3;   // a stale real number is kept for up to 3 failed polls (about 90 s)
  const C=window.STATS_COPY||{soon:'counting starts soon'};
  const el={p:document.getElementById('stats'),n:document.getElementById('statsNum'),h:document.getElementById('statsHum'),t:document.getElementById('statsTitle'),s:document.getElementById('statsNote')};
  let fails=0,timer=0,last=null;
  const num=v=>(typeof v==='number'&&isFinite(v)&&v>=0&&Math.floor(v)===v)?v:null;
  function parse(j){
    if(!j||typeof j!=='object')return null;
    const bots=num(j.tiers&&j.tiers.visitor&&j.tiers.visitor.count);   // "Bots that fell in": bots that requested a chimney page. Tiers are not added together.
    if(bots===null||bots===0)return null;
    return {bots,humans:num(j.curious_humans),partial:j.counts_complete===false,lab:j.source!=='wild'};
  }
  function paint(d){
    if(!el.p)return;
    el.t.textContent=C.title||'bots trapped in the chimney';
    if(!d){ el.n.textContent=C.soon; el.n.classList.add('soon'); el.h.hidden=true; el.s.hidden=true; return; }
    el.n.classList.remove('soon'); el.n.textContent=(d.partial?(C.atLeast||'at least '):'')+d.bots.toLocaleString('en-GB');
    const h=d.humans; el.h.hidden=!(h>0); if(h>0)el.h.textContent=h.toLocaleString('en-GB')+' '+(C.humans||'curious humans');
    el.s.hidden=!d.lab; el.s.textContent=C.test||'test data';
  }
  async function poll(){
    clearTimeout(timer);
    if(!document.hidden){
      const ac=new AbortController(), to=setTimeout(()=>ac.abort(),TIMEOUT);
      try{ const r=await fetch(URL_,{signal:ac.signal,cache:'no-store',credentials:'omit'}); if(!r.ok)throw 0; const d=parse(await r.json()); fails=0; last=d; paint(d); }
      catch(e){ if(++fails>=MAX_FAILS){last=null;paint(null);} else if(!last)paint(null); }
      finally{ clearTimeout(to); }
    }
    timer=setTimeout(poll,EVERY);
  }
  document.addEventListener('visibilitychange',()=>{ if(!document.hidden)poll(); });
  paint(null); poll();
})();
