import * as T from 'three';
import * as P from './pool.js';
import {Z0,colOf} from './poolscene.js';
const nums=(a,n)=>Array.isArray(a)&&a.length===n&&a.every(Number.isFinite),ids=a=>Array.isArray(a)&&a.length<17&&a.every(i=>Number.isInteger(i)&&i>=0&&i<16);
const $=id=>document.getElementById(id),cl=(x,a,b)=>Math.max(a,Math.min(b,x)),r6=v=>Math.round(v*1e6)/1e6;
export function makePool(c){ // c: {g,stage,sfx,announce,endMatch,online,net,foeName}
  const S=c.stage.pool,ray=new T.Raycaster(),pl=new T.Plane(new T.Vector3(0,1,0),-P.R),v=new T.Vector3(),nd=new T.Vector2();
  let m=P.newMatch(1,1),ph='idle',t=0,ev=null,could=false,was=[],a=Math.PI,p=0,spin=[0,0],hold=null,top=false,ptr=null,it=null,plan=null,shot=null,acc=0,q={},ends={},sendT=0,seq=0,rs=0,note='',good=0,rest=Math.PI,lastMv=0,frozen=false,keyS=false,fine=0,stat={pot:0,run:0,best:0},key='',tgt=null;
  const mine=()=>m.turn>0,dir=()=>[Math.sin(a),Math.cos(a)],cue=()=>m.balls[0],isTop=()=>top||(ph==='place'&&mine());
  const nearest=()=>{let b=null,d=1e9;for(const o of m.balls)if(!o.in&&P.legal(m,o.id)){const k=Math.hypot(o.x-cue().x,o.z-cue().z);if(k<d){d=k;b=o;}}return b?Math.atan2(b.x-cue().x,b.z-cue().z):Math.PI;};
  function begin(seed,first){m=P.newMatch(seed,first);top=false;S.fall={};q={};ends={};rs=0;note='';stat={pot:0,run:0,best:0};c.g.state='play';c.g.paused=false;start(true);}
  function start(first){t=0;p=0;hold=null;it=plan=null;tgt=null;spin=[0,0];dot();ph=m.hand?'place':'aim';a=first?Math.PI:nearest();if(mine())stat.run=0;c.announce(mine()?m.hand?'Ball in hand':'Your shot':c.online()?'Their shot':'CPU\'s shot',mine()?'me':'foe');}
  function shoot(dx,dz,vel,s){ph='strike';t=0;hold=null;shot={dx,dz,v:vel,s,p};}
  function fire(){const o=shot;could=P.left(m,m.turn)===0;was=m.balls.filter(b=>P.legal(m,b.id)).map(b=>b.id);ev=P.newEv();P.strike(cue(),o.dx,o.dz,o.v,o.s[0],o.s[1]);ph='roll';acc=0;c.sfx.cue(o.v);}
  const cb={ball:(k,x)=>c.sfx.clack(k,x),cush:(k,x)=>{if(k>.4)c.sfx.wall(k,x);},pot:(b,p)=>{S.drop(b,p);c.sfx.pocket(p.x);}};
  function settle(e){ // both sides run this with the shooter's result
    const me=mine(),r=P.resolve(m,e,could,was.includes(e.first));
    if(me&&!r.foul){stat.pot+=r.pots||0;stat.run+=r.pots||0;stat.best=Math.max(stat.best,stat.run);}
    if(r.over){ph='over';t=0;const w=m.winner>0;c.count(w);c.announce(w?'You win!':'Black ball!',w?'me':'foe');return;}
    note=r.foul?`Foul: ${r.foul.toLowerCase()}. ${m.turn>0?'You have':c.online()?'They have':'CPU has'} ball in hand`:r.claimed?`${me?'You\'re':c.online()?'They\'re':'CPU is'} on ${r.claimed==='solid'?'solids':'stripes'}`:r.on?`${me?'You go':c.online()?'They go':'CPU goes'} again`:'';
    if(r.foul)c.sfx.drop();
    if(r.on){t=0;p=0;spin=[0,0];dot();ph='aim';a=nearest();it=plan=tgt=null;c.announce(r.claimed?(r.claimed==='solid'?'Solids':'Stripes'):'Nice',me?'me':'foe');}else start();
  }
  function tick(dt){
    t+=dt;const on=c.online();
    if(ph==='aim'||ph==='place'){
      if(mine()){edge(dt);}
      else if(on){const o=q[m.shots];if(o){delete q[m.shots];Object.assign(cue(),{x:o.c[0],z:o.c[1]});a=Math.atan2(o.d[0],o.d[1]);p=o.p;shoot(o.d[0],o.d[1],o.v,o.s);}
        else if(tgt){if(ph==='place'&&tgt.h===0){m.hand=false;ph='aim';}const k=1-Math.exp(-dt*12);let d=tgt.a-a;d-=Math.round(d/6.28318)*6.28318;a+=d*k;p+=(tgt.p-p)*k;if(ph==='place'&&tgt.c){cue().x+=(tgt.c[0]-cue().x)*k;cue().z+=(tgt.c[1]-cue().z)*k;}}}
      else cpu(dt);
      if(on&&mine()&&(sendT+=dt)>.05){sendT=0;c.net().send({k:'paim',i:m.shots,n:++seq,a:r6(a),p:r6(p),h:ph==='place'?1:0,c:[r6(cue().x),r6(cue().z)]});}
    }else if(ph==='strike'){if(t>.07)fire();}
    else if(ph==='roll'){acc+=dt;let live=true;while(acc>=1/600&&live){acc-=1/600;live=P.step(m.balls,ev,cb);}
      if(!live){ph='wait';t=0;for(const b of m.balls){b.vx=b.vz=b.wx=b.wy=b.wz=0;}
        if(on&&mine())c.net().send({k:'pend',i:m.shots,b:m.balls.map(b=>[b.in?1:0,b.x,b.z]),f:ev.first,o:ev.pots,u:ev.cush});}}
    else if(ph==='wait'){
      if(t<=.35)return;
      if(on&&!mine()){const e=ends[m.shots];if(!e)return;delete ends[m.shots];m.balls.forEach((b,i)=>{b.in=!!e.b[i][0];b.x=e.b[i][1];b.z=e.b[i][2];});ev={first:e.f,pots:e.o,cush:e.u};}
      settle(ev);}
    else if(ph==='over'&&t>1.6){ph='idle';const w=m.winner>0,why={black:w?'You sank the black':'They sank the black',foul8:w?'They fouled on the black':'You fouled on the black',early8:w?'They sank the black too early':'You sank the black too early'}[m.why];c.endMatch(w,why,`Balls potted: ${stat.pot} · best run: ${stat.best}`);}
  }
  function cpu(dt){
    if(!plan){it??=P.think(m,c.g.level);const end=performance.now()+5;do{const r=it.next();if(r.done){plan=r.value;plan.t=t;plan.a0=a;ph='aim';break;}}while(performance.now()<end);return;}
    const u=t-plan.t,k=1-Math.exp(-dt*5);let d=Math.atan2(plan.dx,plan.dz)-a;d-=Math.round(d/6.28318)*6.28318;a+=d*k;const full=cl(((plan.v-.5)/(P.VMAX-.5))**(1/1.5),0,1);p=u>.9?Math.min(full,(u-.9)*1.8*full):0;if(u>1.75){a=Math.atan2(plan.dx,plan.dz);const o=plan;plan=it=null;shoot(o.dx,o.dz,o.v,[o.a,o.b]);}}
  /* ---- mouse ---- */
  const table=(x,y)=>{nd.set(x/innerWidth*2-1,1-y/innerHeight*2);ray.setFromCamera(nd,c.stage.cam);return ray.ray.intersectPlane(pl,v)?[v.x,v.z-Z0]:null;};
  function edge(dt){if(!ptr||hold||isTop()||ph!=='aim')return;const e=ptr[0]/innerWidth;if(ptr[0]<=2)a+=dt*.9;else if(ptr[0]>=innerWidth-3)a-=dt*.9;}
  // Going over to the spin ball or view button must not cost you your aim: put it back, and stay put until the mouse settles.
  for(const id of['spin','pview']){const el=$(id);el.addEventListener('pointerenter',()=>{if(mine()&&ph==='aim'&&!hold)a=rest;});el.addEventListener('pointerleave',()=>{frozen=true;});}
  document.documentElement.addEventListener('pointerleave',()=>{if(!hold)ptr=null;});
  addEventListener('keyup',e=>{if(e.key==='s'||e.key==='S')keyS=false;});
  function move(e){const old=ptr,now=performance.now(),gap=now-lastMv;lastMv=now;ptr=[e.clientX,e.clientY];if(!mine())return;
    if(gap>180){rest=a;frozen=false;}
    if(e.target&&e.target.closest&&e.target.closest('#spin,#pview')&&!hold){return;}
    if(keyS&&ph==='aim'&&!hold){if(old){let x=spin[0]+(e.clientX-old[0])/160,y=spin[1]-(e.clientY-old[1])/160;const d=Math.hypot(x,y);if(d>.45){x*=.45/d;y*=.45/d;}spin=[r6(x),r6(y)];dot();}return;}
    if(frozen&&!hold&&ph==='aim')return;
    if(ph==='place'){const w=table(...ptr);if(w){const x=cl(w[0],P.R-P.HW,P.HW-P.R),z=cl(w[1],P.R-P.HL,P.HL-P.R);if(P.clear(m,x,z)){cue().x=x;cue().z=z;}}return;}
    if(ph!=='aim')return;
    if(hold){const dy=e.clientY-hold[1],d=isTop()?Math.hypot(e.clientX-hold[0],dy):dy;p=cl((d-8)/(isTop()?innerHeight*.32:Math.max(40,Math.min(innerHeight*.32,innerHeight-hold[1]-14))),0,1);return;}
    if(fine&&isTop()){if(Math.hypot(ptr[0]-fine[0],ptr[1]-fine[1])<5)return;fine=0;}
    if(isTop()){const w=table(...ptr);if(w&&Math.hypot(w[0]-cue().x,w[1]-cue().z)>.06)a=Math.atan2(w[0]-cue().x,w[1]-cue().z);}
    else if(old)a-=(e.clientX-old[0])*(e.shiftKey?.0005:.0026);}
  function down(e){if(e.button===2){if(!hold)top=!top;return;}if(e.button||!mine())return;if(ph==='place')move(e);else ptr=[e.clientX,e.clientY];if(ph==='place'){if(t<.25)return;m.hand=false;ph='aim';a=nearest();c.sfx.ui();return;}if(ph==='aim')hold=[e.clientX,e.clientY];}
  function up(){if(!hold)return;hold=null;if(p<.03||!mine()||ph!=='aim'){p=0;return;}good++;const vel=r6(.5+(P.VMAX-.5)*p**1.5),[x,z]=dir();if(c.online())c.net().send({k:'pshot',i:m.shots,d:[x,z],v:vel,s:spin.slice(),p,c:[cue().x,cue().z]});shoot(x,z,vel,spin.slice());}
  function wheel(e){if(mine()&&ph==='aim'&&!hold){fine=ptr||0;a+=Math.sign(e.deltaY||e.deltaX)*(e.shiftKey?.0006:.003);rest=a;}}
  function keyd(e){if((e.key==='v'||e.key==='V')&&!e.repeat&&!hold)top=!top;if(e.key==='s'||e.key==='S')keyS=true;if(mine()&&ph==='aim'&&!hold){const s=e.shiftKey?.001:.006;if(e.key.startsWith('Arrow')){fine=ptr||0;setTimeout(()=>{rest=a;},0);}if(e.key==='ArrowLeft')a+=s;if(e.key==='ArrowRight')a-=s;}}
  const sp=$('spin'),dot=()=>{sp.firstElementChild.style.transform=`translate(${spin[0]*72}px,${-spin[1]*72}px)`;};
  const setSpin=e=>{const r=sp.getBoundingClientRect();let x=(e.clientX-r.left-r.width/2)/72,y=-(e.clientY-r.top-r.height/2)/72;const d=Math.hypot(x,y);if(d>.45){x*=.45/d;y*=.45/d;}spin=[r6(x),r6(y)];dot();};
  sp.addEventListener('pointerdown',e=>{e.stopPropagation();sp.setPointerCapture(e.pointerId);sp.on=true;setSpin(e);});sp.addEventListener('pointermove',e=>{e.stopPropagation();if(sp.on)setSpin(e);});for(const n of['pointerup','pointercancel'])sp.addEventListener(n,()=>{sp.on=false;});sp.addEventListener('dblclick',()=>{spin=[0,0];dot();});
  $('pview').addEventListener('pointerdown',e=>e.stopPropagation());$('pview').addEventListener('click',()=>{if(!hold)top=!top;$('pview').blur();});
  /* ---- drawing ---- */
  const help=()=>c.online()?'short':{easy:'long',medium:'short',hard:'stub',cooked:'stub'}[c.g.level];
  function guide(){
    const show=ph==='aim'&&mine();S.gl.forEach(o=>o.visible=false);S.gh.visible=false;if(!show)return;
    const b=cue(),[dx,dz]=dir(),h=help();let best=1e9,hit=null;
    for(const o of m.balls){if(o.in||!o.id)continue;const ex=o.x-b.x,ez=o.z-b.z,al=ex*dx+ez*dz;if(al<=0)continue;const off=ex*ex+ez*ez-al*al;if(off>=4*P.R*P.R)continue;const d=al-Math.sqrt(4*P.R*P.R-off);if(d<best){best=d;hit=o;}}
    const wx=dx>0?(P.HW-P.R-b.x)/dx:dx<0?(P.R-P.HW-b.x)/dx:1e9,wz=dz>0?(P.HL-P.R-b.z)/dz:dz<0?(P.R-P.HL-b.z)/dz:1e9,w=Math.max(0,Math.min(wx,wz));if(w<best){best=w;hit=null;}
    const s0=P.R*1.1;if(h==='stub'){S.strip(0,b.x+dx*s0,b.z+dz*s0,b.x+dx*Math.min(best,.45),b.z+dz*Math.min(best,.45));return;}
    const gx=b.x+dx*best,gz=b.z+dz*best;S.strip(0,b.x+dx*s0,b.z+dz*s0,gx-dx*P.R,gz-dz*P.R);S.gh.visible=true;S.gh.position.x=gx;S.gh.position.z=gz;
    const ok=!hit||P.legal(m,hit.id);S.gh.material.color.set(ok?'#ffffff':'#ff2e63');
    if(hit&&ok){const nx=(hit.x-gx)/(2*P.R),nz=(hit.z-gz)/(2*P.R),cut=nx*dx+nz*dz,L=(h==='long'?1.3:.38)*cut;S.strip(1,hit.x+nx*P.R,hit.z+nz*P.R,hit.x+nx*(P.R+L),hit.z+nz*(P.R+L));
      if(h==='long'){let tx=dx-nx*cut,tz=dz-nz*cut;S.strip(2,gx+tx*P.R,gz+tz*P.R,gx+tx*.55,gz+tz*.55);}}}
  function view(dt,on){
    S.g.visible=on||c.g.mode==='menu';$('phud').hidden=!on||!!c.g.panel;if(!on){S.cue.visible=S.gh.visible=false;S.gl.forEach(o=>o.visible=false);S.lamp.visible=true;return;}
    S.draw(m.balls,dt,ph==='roll'?dt:0);guide();
    const b=cue(),[dx,dz]=dir(),vis=(ph==='aim'||ph==='strike')&&!b.in;S.cue.visible=vis;
    if(vis){const pull=ph==='strike'?(1-Math.min(1,t/.07))*(.03+shot.p*.42)-.0:.03+p*.42,rx=-dz,rz=dx,rail=Math.min(dx>0?(b.x+P.HW)/dx:dx<0?(b.x-P.HW)/dx:9,dz>0?(b.z+P.HL)/dz:dz<0?(b.z-P.HL)/dz:9),el=Math.max(.075,Math.min(.42,Math.atan(.075/Math.max(.02,rail)))),back=P.R+pull;S.cue.position.set(b.x-dx*back+rx*spin[0]*P.R,P.R+(ph==='strike'?0:spin[1]*P.R)+Math.sin(el)*back,b.z-dz*back+rz*spin[0]*P.R);S.cue.rotation.set(el,a,0,'YXZ');const col=mine()?'#b8ff1f':'#ff2e63';S.butt.color.set(col);S.butt.emissive.set(col);}
    // camera
    const tp=isTop();S.top=tp;S.lamp.visible=!tp;const A=innerWidth/innerHeight,want=S.w??=new T.Vector3(),lk=S.l??=new T.Vector3();
    if(tp){want.set(0,Math.max(1.72,2.5/A)/Math.tan(c.stage.cam.fov*Math.PI/360),Z0);lk.set(0,0,Z0);}
    else if(ph==='aim'||ph==='strike'||ph==='place'){want.set(b.x-dx*(1.05+p*.25),.6+p*.1,b.z-dz*(1.05+p*.25)+Z0);lk.set(b.x+dx*.75,0,b.z+dz*.75+Z0);}
    else{want.set(b.in?0:-dx*2.1,1.35,-dz*2.6+Z0);lk.set(0,-.1,Z0);}
    const k=1-Math.exp(-dt*((ph==='aim')&&!tp?t<.8?5:16:3.2));if(S.snap){S.pos.copy(want);S.look.copy(lk);S.snap=false;}else{S.pos.lerp(want,k);S.look.lerp(lk,k);}
    hud();
  }
  function hud(){
    $('pow').firstElementChild.style.height=`${p*100}%`;$('pow').style.opacity=ph==='aim'?1:.35;sp.style.opacity=mine()&&ph==='aim'?1:.35;
    $('phow').hidden=!mine()||good>=3;$('phow').textContent=ph==='place'?'Click to put the white ball down':ph==='aim'?hold?'Pull back for power, let go to shoot':'Move to aim, hold and pull back to shoot. Hold S and move for spin':'';
    const K=[m.turn,m.shots,m.group[1],note,c.foeName(),m.balls.filter(b=>b.in).length,ph==='place'].join('|');if(K===key)return;key=K;
    for(const[id,s,n]of[['pme',1,'You'],['pfo',-1,c.foeName()==='CPU'?'CPU':'Rival']]){const el=$(id),gp=m.group[s];el.className='pc'+(m.turn===s?' on':'');el.children[0].textContent=n;
      const ids=gp?(gp==='solid'?[1,2,3,4,5,6,7,8]:[9,10,11,12,13,14,15,8]):[];el.children[1].innerHTML=gp?ids.map(i=>`<i class="${i>8?'st ':i===8?'bk ':''}${m.balls.find(b=>b.id===i).in?'gone':''}" style="--c:${colOf(i)}"></i>`).join(''):'<em>table is open</em>';}
    $('pmsg').textContent=note;}
  function msg(o){if(o.k==='pshot'&&nums(o.d,2)&&nums(o.c,2)&&nums(o.s,2)&&nums([o.v,o.p],2)&&Math.abs(Math.hypot(...o.d)-1)<1e-6&&Math.hypot(...o.s)<.46&&Math.abs(o.c[0])<1&&Math.abs(o.c[1])<2){o.v=cl(o.v,0,P.VMAX);q[o.i]=o;}
    else if(o.k==='pend'&&Array.isArray(o.b)&&o.b.length===16&&o.b.every(r=>nums(r,3))&&ids(o.o)&&ids([o.f]))ends[o.i]=o;
    else if(o.k==='paim'&&nums([o.a,o.p],2)&&nums(o.c,2)&&o.n>rs&&o.i===m.shots&&!mine()&&(ph==='aim'||ph==='place')){rs=o.n;tgt=o;}}
  const blur=()=>{hold=null;p=0;ptr=null;keyS=false;};
  return{begin,tick,view,move,down,up,wheel,keyd,msg,blur,cursor:()=>!mine()||(ph!=='aim'&&ph!=='place')?'default':hold?'grabbing':ph==='place'?'grab':'crosshair',dbg:()=>({m,ph,a,p,top,t,spin}),set:(k,x)=>{if(k==='a')a=x;if(k==='top')top=x;if(k==='shot')shoot(...x);},auto:(lv)=>{let i=P.think(m,lv),r;do r=i.next();while(!r.done);const s=r.value;p=.5;if(ph==='place'){m.hand=false;ph='aim';}a=Math.atan2(s.dx,s.dz);const o={k:'pshot',i:m.shots,d:[s.dx,s.dz],v:s.v,s:[s.a,s.b],p:.5,c:[cue().x,cue().z]};if(c.online())c.net().send(o);shoot(s.dx,s.dz,s.v,o.s);}};
}
