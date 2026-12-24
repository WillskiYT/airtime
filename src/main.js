import * as T from 'three';
import * as P from './physics.js';
import {AI,LEVELS} from './ai.js';
import * as D from './darts.js';
import {BY,BZ,OCHE,LOOK} from './dartscene.js';
import {makeTT} from './ttgame.js';
import {makePool} from './poolgame.js';
import {Net} from './net.js';
import {unlock,setMuted,audio,sfx} from './audio.js';
import {Stage,ME,FOE,HOT} from './scene.js';
const $=id=>document.getElementById(id), WIN=7, H=1/480;
let stage;try{stage=new Stage($('c'));}catch(e){$('menu').hidden=true;$('nogl').hidden=false;throw e;}
document.fonts.load('40px "Tilt Neon"').then(()=>document.fonts.load('600 40px "Barlow Semi Condensed"')).then(()=>{stage.drawSign();stage.d.paint();stage.arc.paint();stage.pool.rp.forEach(f=>f());stage.tt.key='';stage.bk='';});

const puck=P.newPuck(), me=P.newMallet(1), foe=P.newMallet(-1);
const g={mode:'menu',game:'hockey',opt:{start:101,dbl:false},tally:[0,0],ask:null,note:'',state:'play',t:0,score:[0,0],level:'medium',paused:false,own:true,epoch:0,seq:0,rseq:0,err:{x:0,z:0},hits:0,rhits:0,top:0,count:0,serve:1};
let net=null, ai=new AI('medium'), ai2=new AI('hard'), acc=0, sendT=0, foeT={x:0,z:-1.45};
const darts=()=>g.game==='darts'&&g.mode!=='menu', foeName=()=>online()?'RIVAL':'CPU';
const pool=()=>g.game==='pool'&&g.mode!=='menu', tt=()=>g.game==='tt'&&g.mode!=='menu', freeMouse=()=>darts()||pool()||tt();
const online=()=>g.mode==='online';
const store={get(k){try{return localStorage.getItem(k)}catch(e){return null}},set(k,v){try{localStorage.setItem(k,v)}catch(e){}}};
g.level=LEVELS[store.get('at-level')]?store.get('at-level'):'medium';

const ev={
  wall(v,x,z){if(v<.35)return;fxWall(v,x,z);g.hits++;g.lh=[1,v,x,z];},
  mallet(v,x,z,m){if(v<.3)return;fxHit(v,x,z,m.side>0);g.hits++;g.lh=[2,v,x,z];if(m.side>0&&g.mode!=='menu')g.top=Math.max(g.top,Math.hypot(puck.vx,puck.vz));}
};
function fxWall(v,x,z){if(g.mode!=='menu')sfx.wall(v,x);const c=z>0?ME:FOE;if(v>2)stage.sparks(x,z,Math.min(14,v*2|0),v*.22,c);}
function fxHit(v,x,z,mine){if(g.mode!=='menu')sfx.hit(v,x);if(v>1.5)stage.sparks(x,z,Math.min(26,v*3|0),v*.25,HOT);if(v>6&&g.mode!=='menu')stage.shake=Math.max(stage.shake,.02);}

/* ---------- match flow ---------- */
const announce=(t,c='')=>{const a=$('say');a.textContent=t;a.className=c;void a.offsetWidth;if(t)a.classList.add('go');};
function place(side){Object.assign(puck,P.newPuck());puck.z=side*.62;g.err.x=g.err.z=0;stage.clearTrail();g.own=side>0;ai.reset();ai2.reset();}
function begin(serve){ // start of a match
  g.score=[0,0];g.top=0;g.state='count';g.t=0;g.count=-1;g.paused=false;place(serve);
  Object.assign(me,P.newMallet(1));Object.assign(foe,P.newMallet(-1));foeT={x:0,z:-1.45};me.tx=0;me.tz=1.45;show(null);
}
function goal(end){ // end=+1 : went in my goal
  const mine=end<0;g.score[mine?0:1]++;g.state='goal';g.t=0;g.end=end;stage.goalFx(mine);
  if(g.mode!=='menu'){if(Math.max(...g.score)>=WIN)count(mine);sfx.goal(mine);sfx.drop();const w=Math.max(...g.score)>=WIN;announce(w?'':mine?'Goal!':online()?'They scored':'CPU scores',mine?'me':'foe');}
}
const count=w=>{if(online())g.tally[w?0:1]++;}; // counted the moment it's decided, on both sides
function finish(){
  if(g.mode==='menu'){g.score=[0,0];g.state='play';place(1);return;}
  endMatch(g.score[0]>g.score[1],`${g.score[0]} – ${g.score[1]}`,`Your fastest shot: ${(g.top*.6*3.6).toFixed(1)} km/h`);
}
function endMatch(w,line,stat){
  g.state='over';g.won=w;sfx.win(w);
  $('ot').textContent=w?'You win':'You lose';$('ot').className=w?'me':'foe';$('os').textContent=line;$('of').textContent=stat;
  $('again').textContent=online()?'Ask for a rematch':'Play again';$('toroom').hidden=!online();$('tomenu').textContent=online()?'Leave room':'Main menu';
  $('on').textContent=online()?tallyText():'';show('over');late();
}
const tallyText=()=>`Room score: you ${g.tally[0]}, them ${g.tally[1]}`;

/* ---------- pool ---------- */
const PG=makePool({g,stage,sfx,announce,endMatch,count:w=>count(w),online,net:()=>net,foeName});
/* ---------- table tennis ---------- */
const TT=makeTT({g,stage,sfx,announce,endMatch,count:w=>count(w),online,net:()=>net,foeName});
/* ---------- darts ---------- */
let dg=D.newGame(101,false,1);
const dt_={phase:'aim',t:0,q:{},aim:{1:{x:0,y:0,p:0},[-1]:{x:0,y:0,p:0}},hold:null,fly:null,wait:0,good:0,mood:{1:'',[-1]:''}};
// Direction of the flick picks left/right, speed picks how high it lands. `power` is the flick speed (screen heights
// per second) that reaches the bull; it only shifts when a throw sails clean over or under the board, to suit your mouse.
let power=2.4;{const v=parseFloat(store.get('at-power'));if(v>.3&&v<20)power=v;}
const REST=-.17, unitsH=()=>2*OCHE*Math.tan(stage.cam.fov*Math.PI/360); // resting height of the dart; board units per screen height
function beginDarts(first,o){g.opt={...o};dg=D.newGame(o.start,o.dbl,first);g.state='play';g.paused=false;g.best=0;dt_.q={};dt_.fly=dt_.hold=null;dt_.mood={1:'',[-1]:''};dt_.feel='';$('call').textContent='';stage.d.clear();for(const p of[1,-1])dt_.aim[p]={x:0,y:0,p:0};show(null);turn();}
function turn(){dt_.mood[dg.turn]='';dt_.phase='aim';dt_.t=0;dt_.wait=1.1;dt_.cpu=null;dt_.hold=null;stage.d.clear();announce(dg.turn>0?'Your throw':online()?'Their throw':'CPU\'s throw',dg.turn>0?'me':'foe');}
function launch(p,x,y,late){
  const from=heldPos(p,new T.Vector3());dt_.aim[p]={x:0,y:0,p:0};dt_.phase='fly';dt_.t=0;dt_.hold=null;dt_.cpu=null;const d=stage.d.stick(p);d.position.copy(from);dt_.fly={p,x,y,from,d,T:late?.22:.36};sfx.whoosh();}
function throwMine(v,slope){
  const A=dt_.aim[1],U=unitsH(),y=cl(Math.log(v/power)*.24,-.6,.6),x=cl((A.x+cl(slope,-2,2)*((y-LOOK)/U-REST-A.y))*U,-1.1,1.1);
  if(Math.abs(y)>D.D1){power=cl(power*Math.exp((y-Math.sign(y)*.2)*2),.4,16);store.set('at-power',power);}
  dt_.good++;dt_.feel=y>D.D1?'too hard':y<-D.D1?'too soft':'';sendDart(r4(x),r4(y));}
function sendDart(x,y){if(online())net.send({k:'dart',i:dg.total,x,y});launch(1,x,y);}
function heldPos(p,o){ // a spot on screen, just in front of the camera
  const a=dt_.aim[p],c=stage.cam;o.set(a.x*2/c.aspect,(REST+a.y)*2,.5).unproject(c).sub(c.position).normalize();const f=c.getWorldDirection(new T.Vector3());return o.multiplyScalar(1.02/o.dot(f)).add(c.position);}
function dartsTick(dt){
  dt_.t+=dt;
  if(dt_.phase==='aim'){
    if(dg.turn<0&&dt_.t>dt_.wait){
      if(online()){const m=dt_.q[dg.total];if(m){delete dt_.q[dg.total];launch(-1,m.x,m.y);}}
      else{if(!dt_.cpu){dt_.cpu=D.cpuThrow(dg,g.level);}
        const a=dt_.aim[-1],u=dt_.t-dt_.wait;a.x=dt_.cpu[0]*.12*Math.min(1,u*2.5);a.y=u<.5?-.05*Math.sin(Math.min(1,u/.5)*Math.PI/2):-.05+(u-.5)*2.2;if(u>.6)launch(-1,...dt_.cpu);}}
  }else if(dt_.phase==='fly'){
    const f=dt_.fly,k=Math.min(1,dt_.t/f.T),z=BZ+.055;f.d.position.set(f.from.x+(f.x-f.from.x)*k,f.from.y+(BY+f.y-f.from.y)*k+Math.sin(k*Math.PI)*.16,f.from.z+(z-f.from.z)*k);f.d.rotation.set(Math.cos(k*Math.PI)*.12,0,k*5);
    if(k>=1)land(f);
  }else if(dt_.phase==='end'&&dt_.t>1.5){D.next(dg);turn();}
  else if(dt_.phase==='won'&&dt_.t>1.5){
    dt_.phase='done';const w=dg.winner>0,my=dg.thrown[1],av=(dg.start-dg.rem[1])/Math.max(1,my)*3;
    endMatch(w,w?`${dg.rem[-1]} left for them`:`You had ${dg.rem[1]} left`,`Your 3-dart average: ${av.toFixed(1)} · best turn: ${g.best}`);
  }
  if(online()){sendT+=dt;if(sendT>.05){sendT=0;if(dg.turn>0&&dt_.phase==='aim')net.send({k:'aim',i:dg.total,n:++g.seq,a:[r4(dt_.aim[1].x),r4(dt_.aim[1].y),r4(dt_.aim[1].p)]});}}
}
function land(f){
  stage.d.rest(f.d,f.x,f.y);const h=D.hit(f.x,f.y),res=D.play(dg,h);sfx.thunk();stage.d.flash(h);stage.shake=Math.max(stage.shake,h.s>=40?.03:.012);
  const sum=dg.darts.reduce((a,d)=>a+d.s,0);dt_.t=0;
  dt_.mood[f.p]=res==='bust'?'bad':res==='win'?'win':res==='end'?(sum>=60?'win':sum<15?'bad':''):h.s>=40?'win':h.s===0?'bad':'';if(res==='win')dt_.mood[-f.p]='bad';
  $('call').textContent=h.label+(f.p>0&&dt_.feel?`  (${dt_.feel})`:'');
  if(res==='win'){dt_.phase='won';count(f.p>0);if(f.p>0)g.best=Math.max(g.best,sum);announce('Finished!',f.p>0?'me':'foe');sfx.goal(f.p>0);}
  else if(res==='bust'){dt_.phase='end';announce('Bust!','foe');sfx.drop();}
  else if(res==='end'){dt_.phase='end';if(f.p>0)g.best=Math.max(g.best,sum);announce(sum===180?'180!':String(sum),f.p>0?'me':'foe');if(sum>=100)sfx.goal(f.p>0);}
  else{dt_.phase='aim';dt_.wait=.35;}
}
function dartDown(e){if(e.button===0)dt_.down=true;if(dt_.phase!=='aim'||dg.turn<0||e.button!==0)return;dt_.hold={px:e.clientX,py:e.clientY,x:0,y:0,lx:0,ly:0,s:[[e.timeStamp,0,0]]};}
function dartMove(cx,cy,t){ // the dart follows your hand while held; a fast upward flick lets go of it
  if(!dt_.hold&&dt_.down&&dt_.phase==='aim'&&dg.turn>0)dt_.hold={px:cx,py:cy,x:0,y:0,lx:0,ly:0,s:[[t,0,0]]};
  const a=dt_.aim[1],h=dt_.hold;if(!h)return;if(dt_.phase!=='aim'){dt_.hold=null;return;}
  const mx=cx-h.px,my=cy-h.py;h.px=cx;h.py=cy;
  if(t-h.s[h.s.length-1][0]>100){h.s=[[t-16,h.x,h.y]];h.lx=h.x;h.ly=h.y;} // a pause isn't part of the flick
  h.x=cl(h.x+mx/innerHeight,-.4,.4);h.y=cl(h.y-my/innerHeight,-.2,.5);if(h.y<=h.ly){h.ly=h.y;h.lx=h.x;}
  a.x=h.x;a.y=Math.min(h.y,.3);h.s.push([t,h.x,h.y]);while(h.s.length>4&&t-h.s[0][0]>200)h.s.shift();
  if(h.y-h.ly>.2&&speed(h,t)>.6)release(t);}
const speed=(h,t)=>{const s=h.s,e=s[s.length-1];let i=s.length-2;while(i>0&&(t-s[i][0]<80)&&s[i-1][2]<s[i][2])i--;return i<0?0:(e[2]-s[i][2])/Math.max(.006,(e[0]-s[i][0])/1000);};
function release(t){const h=dt_.hold;if(!h)return;dt_.hold=null;const v=speed(h,t),up=h.y-h.ly,late=t-h.s[h.s.length-1][0]>120;
  if(late||up<.04||v<.4){dt_.back=1;return;}throwMine(v,(h.x-h.lx)/up);}
const faces={1:{'':'😎',win:'🤩',bad:'😭'},cpu:{'':'🤖',win:'😈',bad:'💀'},mate:{'':'😏',win:'😈',bad:'😭'}};
function dartView(dt){
  cv.style.cursor=tt()&&!g.panel?'none':pool()&&!g.panel?PG.cursor():!darts()||g.panel?'':dt_.hold?'grabbing':dg.turn>0&&dt_.phase==='aim'?'grab':'default';
  const on=darts(),S=stage.d;if(!dt_.hold&&dg.turn>0){const k=Math.exp(-dt*14);dt_.aim[1].x*=k;dt_.aim[1].y*=k;}
  for(const p of[1,-1]){const act=on&&dg.turn===p&&dt_.phase==='aim'&&g.state==='play',d=S.held[p];d.visible=act;d.scale.setScalar(.72);
    if(act){heldPos(p,d.position);d.position.y+=Math.sin(stage.time*2.2)*.004;const b=1-Math.min(1,dt_.t*5);d.position.y-=b*b*.25;d.rotation.set(.62,-dt_.aim[p].x*.9,Math.PI/4+.05*Math.sin(stage.time*1.3));}}
  if(on){S.panel(1,'YOU',dg,dg.turn>0,faces[1][dt_.mood[1]]);S.panel(-1,foeName(),dg,dg.turn<0,faces[online()?'mate':'cpu'][dt_.mood[-1]]);}
  $('call').hidden=!on||!!g.panel;$('how').hidden=!(on&&!g.panel&&dg.turn>0&&dt_.phase==='aim'&&dt_.good<4);
}
/* the hockey table plays itself, silently, while you're at the darts board or the pool table */
const bg={on:false,t:0,end:0,acc:0,score:[0,0]};
const bgEv={wall(v,x,z){if(v>2)stage.sparks(x,z,Math.min(10,v*1.5|0),v*.2,z>0?ME:FOE);},mallet(v,x,z){if(v>1.5)stage.sparks(x,z,Math.min(16,v*2|0),v*.22,HOT);}};
function bgHockey(dt){
  if(!bg.on){bg.on=true;bg.end=0;bg.acc=0;bg.score=[0,0];ai=new AI('medium');ai2=new AI('medium');Object.assign(me,P.newMallet(1));Object.assign(foe,P.newMallet(-1));place(Math.random()<.5?1:-1);}
  ai.update(foe,puck,me,dt);ai2.update(me,puck,foe,dt);
  if(bg.end){bg.t+=dt;puck.z=bg.end*Math.min(P.L+.17,Math.abs(puck.z)+dt*.5);puck.y-=dt*(.15+bg.t*1.2);if(bg.t>1.5){if(Math.max(...bg.score)>=WIN)bg.score=[0,0];place(bg.end);bg.end=0;}}
  bg.acc+=dt;while(bg.acc>=H){bg.acc-=H;P.stepMallet(me,H);P.stepMallet(foe,H);P.sepMallets(me,foe);if(bg.end)continue;
    const r=P.stepPuck(puck,[me,foe],H,bgEv);if(r){bg.end=r;bg.t=0;bg.score[r<0?0:1]++;const c=r<0?ME:FOE;for(let i=0;i<3;i++)stage.ripple(0,r*P.L,1.4-i*.3,c);stage.sparks(0,r*(P.L-.05),60,2.4,c,1.5);}}
}
function tick(dt){
  if(freeMouse())bgHockey(dt);else bg.on=false;
  if(darts()){if(g.state==='play')dartsTick(dt);return;}
  if(pool()){TT.idle(dt);if(g.state==='play')PG.tick(dt);return;}
  if(tt()){if(g.state==='play')TT.tick(dt);return;}
  g.t+=dt;
  if(g.state==='count'){const n=Math.floor(g.t/.75);if(n!==g.count){g.count=n;if(n<3){announce(String(3-n));sfx.beep(0);}else{announce('Go!');sfx.beep(1);g.state='play';}}}
  else if(g.state==='goal'){
    const sl=g.t<.5?.3:1;puck.x+=puck.vx*dt*.25*sl;puck.x=Math.max(-P.G+P.PR,Math.min(P.G-P.PR,puck.x));puck.z+=Math.sign(g.end)*dt*.5*sl;puck.z=Math.sign(g.end)*Math.min(Math.abs(puck.z),P.L+.17);puck.y-=dt*(.15+g.t*1.2)*sl;puck.a+=puck.w*dt*sl;
    if(g.t>1.5){
      if(Math.max(...g.score)>=WIN)finish();
      else if(!online()){place(g.end);g.state='play';}
      else if(g.end>0){place(1);g.state='play';g.epoch++;net.send({k:'serve',e:g.epoch});} // whoever conceded serves
    }}
  if(g.mode==='menu'||(g.mode==='ai'))ai.update(foe,puck,me,dt);
  if(g.mode==='menu')ai2.update(me,puck,foe,dt);
  if(g.state!=='play'&&g.mode!=='menu'){foe.max=Math.min(foe.max,3);if(!online()){foe.tx=0;foe.tz=-1.45;}}
  acc+=dt;
  while(acc>=H){acc-=H;
    P.stepMallet(me,H);if(online()){foe.tx=foeT.x;foe.tz=foeT.z;foe.max=16;}P.stepMallet(foe,H);P.sepMallets(me,foe);
    if(g.state!=='play')continue;
    if(online()&&!g.own){ // the other side owns the puck: coast it locally until their next update
      P.stepPuck(puck,[],H);const z=Math.max(-P.L-.08,Math.min(P.L+.08,puck.z));if(z!==puck.z){puck.z=z;puck.vz=0;}continue;}
    const r=P.stepPuck(puck,[me,foe],H,ev);
    if(r){if(online()){if(r<0){puck.z=-P.L;continue;}g.epoch++;net.send({k:'goal',e:g.epoch,s:[g.score[0],g.score[1]+1]});}goal(r);break;}
    if(online()&&puck.z<0){g.own=false;g.epoch++;sendState();} // crossed the line: hand it over
  }
  const k=Math.exp(-dt*13);g.err.x*=k;g.err.z*=k;
  if(online()){sendT+=dt;if(sendT>1/60){sendT=0;sendState();}}
}
/* ---------- online: whoever's half the puck is in runs its physics, so your own hits never lag ---------- */
const r4=v=>Math.round(v*1e4)/1e4;
function sendState(){
  const m={k:'s',n:++g.seq,e:g.epoch,m:[r4(me.x),r4(me.z)]};
  // own=1: I still run it. own=0: yours now (repeated until I hear back)
  if(g.state==='play'&&(g.own||g.acked!==g.epoch)){m.p=[puck.x,puck.z,puck.vx,puck.vz,puck.a,puck.w].map(r4);m.o=g.own?1:0;m.h=g.hits;m.l=g.lh;}
  net.send(m);
}
function onMsg(m){try{handle(m);}catch(e){console.warn('ignored a bad message',e);}}
const nums=(a,n)=>Array.isArray(a)&&a.length===n&&a.every(Number.isFinite),GAMES=['hockey','darts','pool','tt'];
function late(){if(g.later){const m=g.later;g.later=null;onMsg(m);}}
function handle(m){
  if(m.k==='start'){if(!GAMES.includes(m.g)||Math.abs(m.s)!==1||!Number.isFinite(m.e)||(m.g==='pool'&&!Number.isInteger(m.o&&m.o.seed))||(m.g==='darts'&&!(m.o&&m.o.start===101)))return;if(nums(m.t,2))g.tally=[m.t[1],m.t[0]];g.later=null;g.ask=null;g.epoch=m.e;g.rseq=0;g.mode='online';g.game=m.g;startGame(m.s,m.o);return;}
  if(m.k==='ask'){if(!GAMES.includes(m.g))return;if(g.mode==='online'&&g.state!=='over'){g.later=m;return;}if(g.ask&&g.ask.mine&&net.isHost)return;g.ask={g:m.g,o:m.o,id:m.id};if(g.mode==='online')toLobby();$('aq').textContent=gameName(m.g,m.o);sfx.beep(1);show('asked');return;}
  if(m.k==='yes'){if(g.ask&&g.ask.mine&&m.id===g.ask.id&&net.isHost)hostStart();return;}
  if(m.k==='no'){if(g.ask&&g.ask.mine&&m.id===g.ask.id){g.ask=null;g.note='They passed on that one. Pick something else?';lobby();}return;}
  if(m.k==='cancel'){g.later=null;if(g.ask&&!g.ask.mine){g.ask=null;g.note='They changed their mind.';show('lobby');lobby();}return;}
  if(m.k==='stop'){if(g.mode==='online'){const mid=g.state!=='over';toLobby(mid?'They ended the match.':'');}return;}
  if(g.mode!=='online')return;
  if(g.game==='pool'){PG.msg(m);return;}
  if(g.game==='tt'){TT.msg(m);return;}
  if(g.game==='darts'){if(m.k==='dart'&&Math.abs(m.x)<9&&Math.abs(m.y)<9)dt_.q[m.i]={x:m.x,y:m.y};else if(m.k==='aim'&&nums(m.a,3)&&m.n>g.rseq&&dg.turn<0&&dt_.phase==='aim'&&m.i===dg.total){g.rseq=m.n;Object.assign(dt_.aim[-1],{x:m.a[0],y:m.a[1],p:m.a[2]});}return;}
  if(m.k==='goal'){if(!nums(m.s,2)||!Number.isFinite(m.e))return;if(m.e<=g.epoch)return;g.epoch=m.e;g.score=[m.s[1]-1,m.s[0]];puck.z=-P.L-.05;goal(-1);return;}
  if(m.k==='serve'){if(m.e<=g.epoch)return;g.epoch=m.e;place(-1);g.state='play';return;}
  if(m.k!=='s'||!nums(m.m,2)||(m.p&&(!nums(m.p,6)||!Number.isFinite(m.e))))return;
  if(m.n>g.rseq){g.rseq=m.n;foeT={x:-m.m[0],z:-m.m[1]};}else if(m.o!==0)return;
  if(!m.p||m.e<g.epoch||(m.e===g.epoch&&g.own)||g.state==='goal'||g.state==='over')return;
  if(m.o===1)g.acked=m.e; // they have it, stop repeating the handover
  const ox=puck.x+g.err.x,oz=puck.z+g.err.z;g.epoch=m.e;
  const[x,z,vx,vz,a,w]=m.p;Object.assign(puck,{x:-x,z:-z,vx:-vx,vz:-vz,a:a+Math.PI,w,y:0});
  const n=Math.min(60,Math.round(Math.min(.12,net.rtt/2000)*240));for(let i=0;i<n;i++)P.stepPuck(puck,[],1/240); // catch up to now
  if(m.o===0)g.own=true;
  g.err.x=ox-puck.x;g.err.z=oz-puck.z;if(Math.hypot(g.err.x,g.err.z)>1.1)g.err.x=g.err.z=0;
  if(m.h!==g.rhits&&m.l){g.rhits=m.h;const[t,v,hx,hz]=m.l;if(t===1)fxWall(v,-hx,-hz);else fxHit(v,-hx,-hz,false);}
}
function startGame(s,o){if(g.game==='darts')beginDarts(s,o);else if(g.game==='pool'){fade();show(null);PG.begin(o.seed,s);}else if(g.game==='tt'){fade();show(null);TT.begin(s);}else begin(s);}
function fade(){stage.pool.snap=stage.tt.snap=true;const f=$('fade');f.classList.remove('go');void f.offsetWidth;f.classList.add('go');}
function hostStart(){const{g:gm}=g.ask,o=gm==='pool'?{seed:Math.floor(Math.random()*2e9)}:g.ask.o,s=Math.random()<.5?1:-1;g.ask=null;g.epoch+=10;net.send({k:'start',t:g.tally,g:gm,o,e:g.epoch,s:-s});g.mode='online';g.game=gm;g.rseq=0;startGame(s,o);}
/* ---------- the room: both players stay in it between matches until someone leaves ---------- */
const gameName=(gm,o)=>gm==='tt'?'Table tennis':gm==='pool'?'8-ball pool':gm==='darts'?'Darts 101':'Air hockey';
function ask(gm,o){if(!net||!net.open)return;const id=Math.random().toString(36).slice(2);g.ask={mine:true,g:gm,o,id};net.send({k:'ask',g:gm,o,id});if(g.mode==='online')toLobby();else{show('lobby');lobby();}}
function attract(){if(pool()||tt())fade();g.mode='menu';g.state='play';g.score=[0,0];g.paused=false;ai=new AI('medium');me.max=P.MMAX;stage.d.clear();place(Math.random()<.5?1:-1);g.own=true;}
function toLobby(note=''){attract();g.note=note;show('lobby');lobby();late();}
function lobby(){if(!net)return;const up=net.open,w=g.ask&&g.ask.mine;$('lc').textContent=net.code;$('lt').textContent=tallyText();
  $('ln').textContent=!up?'Lost the connection. Trying to get them back…':w?`Waiting for them to accept ${gameName(g.ask.g,g.ask.o)}…`:g.note||'Pick a game and they\'ll get asked to join.';
  $('l-h').disabled=$('l-d').disabled=$('l-p').disabled=$('l-t').disabled=!up;$('l-x').hidden=!(up&&w);}
function leaveRoom(){if(net){net.met?net.leave():net.close();net=null;}g.ask=null;toMenu();}
function newNet(){if(net)net.close();g.tally=[0,0];g.ask=null;const n=net=new Net({
  code(c){$('code').textContent=c;$('hs').textContent='Waiting for them to join…';$('copy').hidden=false;},
  fail(m){net=null;if(g.panel==='host'){$('hs').textContent=m;}else{$('js').textContent=m;$('jgo').disabled=false;}},
  ready(){sfx.beep(1);toLobby('You\'re both in. Pick a game.');},
  drop(){g.ask=g.later=null;const mid=g.mode==='online'&&g.state!=='over';toLobby();g.note=mid?'They\'re back. That match got cut off, so start a new one.':'They\'re back.';},
  back(){sfx.beep(1);if(g.panel==='lobby')lobby();},
  msg:onMsg,left(){if(net===n)net=null;g.ask=null;toMenu();show('left');}});return n;}

/* ---------- menus ---------- */
const panels=['main','pick','level','online','host','join','lobby','asked','pause','over','left'];
function show(p){g.panel=p;panels.forEach(n=>$('p-'+n).hidden=n!==p);$('menu').hidden=!p;$('menu').className=(g.mode==='menu')?'side':'mid';document.body.classList.toggle('playing',!p);
  if(p){announce('');if(document.pointerLockElement)document.exitPointerLock();}else if(g.mode!=='menu')capture();tip();if(p){const f=$('p-'+p).querySelector('[data-f],button');f&&f.focus({preventScroll:true});}}
function toMenu(){attract();g.game='hockey';show('main');}
function startAI(l){g.level=l;store.set('at-level',l);g.mode='ai';if(g.game==='darts')beginDarts(Math.random()<.5?1:-1,g.opt);else if(g.game==='pool'||g.game==='tt')startGame(Math.random()<.5?1:-1,{seed:Math.floor(Math.random()*2e9)});else{ai=new AI(l);me.max=P.MMAX;begin(Math.random()<.5?1:-1);}}
function pause(on){if(on){PG.blur();TT.blur();}if(g.mode==='menu'||g.state==='over')return;g.paused=on&&!online();dt_.hold=null;dt_.down=false;dt_.aim[1].p=0;$('ph').textContent=online()?'Match menu':'Paused';$('pn').textContent=online()?'The match keeps going while this is open.':'';$('stop').hidden=!online();$('pq').textContent=online()?'Leave room':'Quit to menu';if(on)g.pauseAt=performance.now();show(on?'pause':null);}
const click=(id,f)=>$(id).addEventListener('click',()=>{unlock();sfx.ui();f();});
const pickLevel=()=>{show('level');const b=document.querySelector(`[data-l=${g.level}]`);b&&b.focus();};
click('b-ai',()=>show('pick'));click('k-h',()=>{g.game='hockey';pickLevel();});click('k-d',()=>{g.game='darts';pickLevel();});
click('k-t',()=>{g.game='tt';pickLevel();});click('l-t',()=>ask('tt',null));
click('k-p',()=>{g.game='pool';pickLevel();});click('l-p',()=>ask('pool',null));
click('l-h',()=>ask('hockey',null));click('l-d',()=>ask('darts',{start:101,dbl:false}));click('l-x',()=>{g.ask=null;net.send({k:'cancel'});g.note='';lobby();});
click('a-yes',()=>{if(!g.ask||!net)return;if(net.isHost)hostStart();else{net.send({k:'yes',id:g.ask.id});$('aq').textContent='Starting…';}});
click('a-no',()=>{net&&g.ask&&net.send({k:'no',id:g.ask.id});g.ask=null;g.note='';show('lobby');lobby();});
click('stop',()=>{net&&net.send({k:'stop'});toLobby();});click('toroom',()=>{net&&net.send({k:'stop'});toLobby();});
document.querySelectorAll('[data-l]').forEach(b=>b.addEventListener('click',()=>{unlock();startAI(b.dataset.l);}));
click('b-on',()=>show('online'));
click('b-host',()=>{$('code').textContent='·····';$('hs').textContent='Making a room…';$('copy').hidden=true;show('host');newNet().host();});
click('b-join',()=>{$('js').textContent='';$('jgo').disabled=false;show('join');});
$('jf').addEventListener('submit',e=>{e.preventDefault();unlock();const c=$('ji').value.trim().toUpperCase();if(c.length!==5){$('js').textContent='Room codes are 5 characters.';return;}$('js').textContent='Connecting…';$('jgo').disabled=true;newNet().join(c);});
click('copy',async()=>{const c=$('code').textContent;try{await navigator.clipboard.writeText(c);$('copy').textContent='Copied';}catch(e){$('copy').textContent='Select it and copy';}setTimeout(()=>$('copy').textContent='Copy code',1600);});
document.querySelectorAll('[data-back]').forEach(b=>b.addEventListener('click',()=>{unlock();sfx.ui();const t=b.dataset.back;if(t==='menu')leaveRoom();else{if(net){net.close();net=null;}show(t);}}));
click('resume',()=>pause(false));
click('again',()=>{if(online())ask(g.game,g.game==='darts'?{...g.opt}:null);else if(g.game==='darts')beginDarts(g.won?-1:1,g.opt);else if(g.game==='pool'||g.game==='tt')startGame(g.won?-1:1,{seed:Math.floor(Math.random()*2e9)});else begin(g.won?-1:1);});
const mute=()=>{setMuted(!audio.muted);store.set('at-mute',audio.muted?1:0);$('mute').textContent=audio.muted?'Sound off':'Sound on';$('mute').setAttribute('aria-pressed',audio.muted);};
if(store.get('at-mute')==='1')mute();
$('mute').addEventListener('click',()=>{unlock();mute();});
$('full').addEventListener('click',()=>{document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen&&document.documentElement.requestFullscreen().catch(()=>{});});
addEventListener('keydown',e=>{if(e.target.tagName==='INPUT'&&e.key!=='Escape')return;if(e.key==='m'||e.key==='M')mute();if(pool()&&!g.panel)PG.keyd(e);if(e.key==='Escape'&&!e.repeat){if(g.panel==='pause'){if(performance.now()-g.pauseAt>300)pause(false);}else if(!g.panel)pause(true);}});
addEventListener('blur',()=>{if(g.mode==='ai'&&!g.panel)pause(true);});

/* ---------- input ---------- */
// The mouse is captured and moves the mallet's target directly. The target is clamped to the reachable area,
// so overshooting halfway never banks up "dead" travel you have to undo. If capture is refused, it follows the cursor.
const ray=new T.Raycaster(),pl=new T.Plane(new T.Vector3(0,1,0),-.05),v=new T.Vector3(),nd=new T.Vector2(),cl=(x,a,b)=>Math.max(a,Math.min(b,x));
let ptr=null,refused=false;const cv=$('c'),locked=()=>document.pointerLockElement===cv;
function pick(nx,ny){ // screen -> table; past halfway, stay in the same screen column
  v.set(0,.05,0).project(stage.cam);nd.set(nx,Math.min(ny,v.y));ray.setFromCamera(nd,stage.cam);
  if(!ray.ray.intersectPlane(pl,v))return;me.tx=cl(v.x,P.MR-P.W,P.W-P.MR);me.tz=cl(v.z,0,P.L-P.MR);}
function capture(again){if(freeMouse()||!cv.requestPointerLock||locked())return;const no=()=>{if(!again)setTimeout(()=>{if(!g.panel&&g.mode!=='menu')capture(true);},1400);else{refused=true;tip();}};
  try{const r=cv.requestPointerLock();if(r&&r.catch)r.catch(no);}catch(e){no();}}
function tip(){$('tip').hidden=!!g.panel||g.mode==='menu'||freeMouse()||locked()||refused;}
addEventListener('pointercancel',()=>{PG.blur();dt_.hold=null;dt_.down=false;});addEventListener('contextmenu',e=>{if(pool())e.preventDefault();});addEventListener('wheel',e=>{if(pool()&&!g.panel)PG.wheel(e);},{passive:true});
addEventListener('pointerup',e=>{if(pool())PG.up();dt_.down=false;if(dt_.hold)release(e.timeStamp);});
addEventListener('pointermove',e=>{ptr=[e.clientX,e.clientY];if(tt()){if(!g.panel)TT.move(e);return;}if(pool()){if(!g.panel&&g.state==='play')PG.move(e);return;}
  if(darts()&&!g.panel&&g.state==='play'){const c=e.getCoalescedEvents?e.getCoalescedEvents():[];for(const m of c.length?c:[e])dartMove(m.clientX,m.clientY,m.timeStamp);return;}
  if(!locked()||g.panel||g.mode==='menu')return;
  for(const m of(e.getCoalescedEvents&&e.getCoalescedEvents().length?e.getCoalescedEvents():[e])){v.set(me.tx,.05,me.tz).project(stage.cam);pick(v.x+m.movementX/innerWidth*2,v.y-m.movementY/innerHeight*2);}});
addEventListener('pointerdown',e=>{unlock();ptr=[e.clientX,e.clientY];if(!g.panel&&g.mode!=='menu'){if(e.pointerType==='mouse')capture(true);if(darts()){try{cv.setPointerCapture(e.pointerId)}catch(_){}dartDown(e);}else if(pool()&&e.target===cv&&g.state==='play'){try{cv.setPointerCapture(e.pointerId)}catch(_){}PG.down(e);}else if(tt()&&g.state==='play'){try{cv.setPointerCapture(e.pointerId)}catch(_){}TT.down(e);}}});
document.addEventListener('pointerlockchange',()=>{if(locked()&&(g.panel||g.mode==='menu'||freeMouse())){document.exitPointerLock();return;}if(!locked()){ptr=null;if(!g.panel&&!freeMouse())pause(true);}tip();});
function aim(){if(!ptr||freeMouse()||locked()||g.mode==='menu'||g.panel)return;pick(ptr[0]/innerWidth*2-1,1-ptr[1]/innerHeight*2);}

/* ---------- loop ---------- */
let last=performance.now();
function advance(){const n=performance.now();let dt=Math.min(.25,(n-last)/1000);last=n;const vis=Math.min(dt,.05);aim();if(!g.paused){let left=online()?dt:vis;while(left>1e-6){const d=Math.min(left,1/60);tick(d);left-=d;}}return vis;}
function frame(){requestAnimationFrame(frame);const dt=advance();
  const demo=g.mode==='menu'||freeMouse(),sc=freeMouse()?bg.score:g.score;stage.setBoard(sc[0],sc[1],demo||online()?'':LEVELS[g.level].name,!demo&&online()?'RIVAL':'CPU',demo?'CPU':'YOU');
  stage.frame(g.paused?0:dt,{px:puck.x+g.err.x,pz:puck.z+g.err.z,py:puck.y,pa:puck.a,ps:Math.hypot(puck.vx,puck.vz),ax:me.x,az:me.z,bx:foe.x,bz:foe.z,menu:g.mode==='menu',darts:darts(),pool:pool(),tt:tt()});dartView(dt);PG.view(g.paused?0:dt,pool());TT.view(g.paused?0:dt,tt(),pool());
  $('ping').textContent=net&&net.open?`${Math.round(net.rtt)} ms`:'';}
// browsers stop animation frames in hidden tabs; a worker timer keeps an online match alive
try{const w=new Worker(URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),16)'])));w.onmessage=()=>{if(document.hidden&&online())advance();};}catch(e){}
place(1);show('main');addEventListener('pagehide',()=>{if(net){net.met?net.leave():net.close();}});requestAnimationFrame(frame);
if(new URLSearchParams(location.search).has('test'))window.__t={TT,bg,PG,dt_,power:()=>power,sendDart,dg:()=>dg,throwMine,D,g,puck,me,foe,stage,startAI,LEVELS,AI,net:()=>net,setPtr:p=>ptr=p};
