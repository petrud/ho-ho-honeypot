/* Injected inside the game's closure by tests/joint_check.py: every part must overlap its parent at the joint, in six poses. */
(function(){
const POSES={front:{rot:0,ov:{}},left:{rot:-38,ov:{4:[-40,-22],6:[24,10]}},right:{rot:38,ov:{4:[-24,10],6:[40,-22]}},
  tumble:{rot:125,ov:{3:[-26,-6],4:[-44,-18],5:[18,14],6:[30,24],7:[-16,50],8:[-30,66],9:[14,58],10:[26,80]}},
  upside:{rot:180,ov:{3:[-18,-10],4:[-24,-30],5:[18,-10],6:[24,-30]}},win:{rot:0,ov:{3:[-24,-2],4:[-34,-32],5:[24,-2],6:[34,-32]}}};
const JOINTS=[['torso','head'],['torso','upper_arm_L'],['torso','upper_arm_R'],['torso','thigh_L'],['torso','thigh_R'],['upper_arm_L','forearm_L'],['upper_arm_R','forearm_R'],['thigh_L','shin_L'],['thigh_R','shin_R']];
const R={rows:[],errors:[]};
addEventListener('error',e=>R.errors.push(e.message));
setTimeout(async()=>{
  try{
    await document.fonts.ready; await new Promise(r=>setTimeout(r,1500));
    update=()=>{}; show(null); state='play'; lives=3; invuln=0;
    const cv2=document.createElement('canvas'); cv2.width=W; cv2.height=H; const g=cv2.getContext('2d',{willReadFrequently:true});
    const alphaOf=(n)=>{g.setTransform(1,0,0,1,0,0);g.clearRect(0,0,W,H);drawPuppet(g,n);return g.getImageData(0,0,W,H).data;};
    for(const [name,p] of Object.entries(POSES)){
      initSanta(W/2,H*.45); const a=p.rot*Math.PI/180,c=Math.cos(a),s_=Math.sin(a),cx=W/2,cy=H*.45;
      SANTA_O.forEach(([x,y],i)=>{const o=p.ov[i]||[x,y]; pts[i].x=pts[i].ox=cx+(o[0]*c-o[1]*s_)*S*SK; pts[i].y=pts[i].oy=cy+(o[0]*s_+o[1]*c)*S*SK;});
      drawPuppet(g,'__none__'); const pos=PUP.pos, K=PUP.K, A_={};
      for(const n of Object.keys(pos))A_[n]=alphaOf(n);
      for(const [par,ch] of JOINTS){
        const jx=Math.round(pos[ch][0]), jy=Math.round(pos[ch][1]), rad=Math.round(28*K/.225);
        let both=0,pOnly=0,cOnly=0,pAt=0,cAt=0;
        for(let y=jy-rad;y<=jy+rad;y++)for(let x=jx-rad;x<=jx+rad;x++){
          if((x-jx)**2+(y-jy)**2>rad*rad||x<0||y<0||x>=W||y>=H)continue; const i=(y*W+x)*4+3, pa=A_[par][i]>128, ca=A_[ch][i]>128;
          if(pa&&ca)both++; else if(pa)pOnly++; else if(ca)cOnly++;
        }
        const i0=(jy*W+jx)*4+3; pAt=A_[par][i0]>128; cAt=A_[ch][i0]>128;
        R.rows.push({pose:name,joint:par+'>'+ch,both,pAt,cAt,disk:Math.round(Math.PI*rad*rad),rad});
      }
    }
  }catch(e){R.errors.push('exception '+e.stack);}
  const pre=document.createElement('pre'); pre.id='rep'; pre.textContent='@@'+JSON.stringify(R)+'@@'; document.body.appendChild(pre);
},300);
})();
