import * as T from 'three';
import * as P from './pong.js';
import {ZT,YT} from './ttscene.js';
const $=id=>document.getElementById(id),cl=(x,a,b)=>Math.max(a,Math.min(b,x)),r4=v=>Math.round(v*1e4)/1e4,nums=(a,n)=>Array.isArray(a)&&a.length===n&&a.every(Number.isFinite);
const WHY={net:'Into the net',out:'Long or wide',own:'Hit your own side',double:'Two bounces',ace:'Ace!',winner:'Too good'};
export function makeTT(c){
  const S=c.stage.tt,ray=new T.Raycaster(),pl=new T.Plane(new T.Vector3(0,0,-1),0),v=new T.Vector3(),nd=new T.Vector2();
  let m=new P.Match(1),demo=null,cpu=null,live=false,ptr=null,hist=[],pred=null,pn=-1,err={x:0,y:0,z:0},seq=0,rs=0,sendT=0,note='',good=0,over=false,rb=null,ringT=0;
  const me=()=>m.bat[1];
  const fx={hit(s,o){c.sfx.pong(o.P,m.ball.x);S.tc.set(o.top>.25?'#b8ff1f':o.top<-.25?'#5a9bff':'#ff9d2e');if(s===1){good++;note='';if(o.over>.1)m.tooHard=true;if(c.online())c.net().send({k:'thit',b:['x','y','z','vx','vy','vz','top','side'].map(k=>m.ball[k]),v:m.serving?1:0,r:m.rally});}if(s===1)m.mineOver=o.over;},
    bounce(q){c.sfx.table(m.ball.x);S.mark(m.ball.x,m.ball.z,q>0?'#b8ff1f':'#ff2e63');},net(){c.sfx.wall(1.5,m.ball.x);},floor(){c.sfx.table(m.ball.x,.3);},drop(){},
    point(w,y){if(c.online()&&!fx.remote)c.net().send({k:'tpt',w,y,s:[m.score[1],m.score[-1]]});done(w,y);}};
  function done(w,y){const mine=w>0;c.sfx[m.winner?'goal':'beep'](m.winner?mine:mine?1:0);c.announce(m.winner?(mine?'You win!':'Match lost'):mine?'Your point':c.online()?'Their point':'CPU\'s point',mine?'me':'foe');
    note=y==='out'?(mine?'Their shot missed the table':m.mineOver>.1?'Too hard. Swing up for topspin to keep it in':'Your shot missed the table'):y==='winner'&&!mine?'It got past you':y==='winner'?'Winner!':WHY[y]||'';if(m.winner){over=true;c.count(mine);}}
  function begin(first){m=new P.Match(first,c.online()?[1]:[1,-1]);cpu=c.online()?null:new P.Cpu(c.g.level,-1);live=true;over=false;note='';pred=null;pn=-1;rs=0;rb=null;hist=[];m.t=-.6;c.g.state='play';c.g.paused=false;serveNote();}
  function serveNote(){const a=m.score[1],b=m.score[-1];c.announce(Math.max(a,b)>=10&&a!==b?(a>b?'Match point':'Save this one'):m.server>0?'Your serve':c.online()?'Their serve':'CPU serves',m.server>0?'me':'foe');}
  function swing(){const n=performance.now();while(hist.length>1&&n-hist[0][0]>85)hist.shift();if(hist.length<2)return[0,0];const a=hist[0],b=hist[hist.length-1],d=Math.max(16,n-a[0])/1000;return[(b[1]-a[1])/d,(a[2]-b[2])/d];}
  function hand(dt){ // the bat sits under the mouse, at whatever depth the ball will arrive
    const q=me();const inc=m.st==='rally'&&m.last===-1;if(pn!==m.n){pn=m.n;pred=inc?P.meet(m.ball,1):null;ringT=pred?pred.t:0;}if(inc)ringT-=dt;
    const gz=inc&&pred?pred.z:P.HL+.35;q.z+=(gz-q.z)*Math.min(1,dt*9);
    if(!ptr)return;pl.constant=q.z+ZT;pl.normal.set(0,0,-1);nd.set(ptr[0]/innerWidth*2-1,1-ptr[1]/innerHeight*2);ray.setFromCamera(nd,c.stage.cam);
    if(ray.ray.intersectPlane(pl,v)){q.x=cl(v.x,-2.3,2.3);q.y=cl(v.y-YT,-.3,1.7);}
    const u=2*(c.stage.cam.position.z-q.z-ZT)*Math.tan(c.stage.cam.fov*Math.PI/360)/innerHeight,[sx,sy]=swing();q.vx=sx*u;q.vy=sy*u;const k=Math.min(1,dt*14);q.tilt=(q.tilt||0)+(cl(q.vx/5,-1,1)-(q.tilt||0))*k;q.lift=(q.lift||0)+(cl(q.vy/5,-1,1)-(q.lift||0))*k;}
  function tick(dt){
    hand(dt);const on=c.online();
    if(cpu){cpu.update(m,dt);const q=m.bat[-1],k=Math.min(1,dt*12);q.tilt=(q.tilt||0)+(cl(q.vx/5,-1,1)-(q.tilt||0))*k;}
    else if(rb){const q=m.bat[-1],k=1-Math.exp(-dt*18);q.x+=(rb.p[0]-q.x)*k;q.y+=(rb.p[1]-q.y)*k;q.z+=(rb.p[2]-q.z)*k;
      if(m.server===-1&&(m.st==='serve'||m.st==='toss'))m.st=rb.t?'toss':'serve';}
    m.tick(dt,fx);
    if(on&&m.server===-1&&m.st==='toss'&&rb&&rb.b){m.ball.x=rb.b[0];m.ball.y=rb.b[1];m.ball.z=rb.b[2];}
    const k=Math.exp(-dt*12);err.x*=k;err.y*=k;err.z*=k;
    if(on&&(sendT+=dt)>1/40){sendT=0;const q=me(),o={k:'tbat',n:++seq,p:[r4(q.x),r4(q.y),r4(q.z)]};if(m.server===1&&m.st==='toss'){o.t=1;o.b=[r4(m.ball.x),r4(m.ball.y),r4(m.ball.z)];}c.net().send(o);}
    if(m.st==='point'&&m.t>1.5){if(m.winner){live=false;const w=m.winner>0;c.endMatch(w,`${m.score[1]} – ${m.score[-1]}`,`Longest rally: ${m.best} ${m.best===1?'hit':'hits'}`);}else next();}
  }
  function next(){m.setServe();m.mineOver=0;note='';serveNote();}
  function msg(o){
    if(o.k==='tbat'){if(o.n>rs&&nums(o.p,3)&&(!o.b||nums(o.b,3))){rs=o.n;rb={p:[-o.p[0],o.p[1],-o.p[2]],t:o.t,b:o.b&&[-o.b[0],o.b[1],-o.b[2]]};}return;}
    if(o.k==='thit'&&nums(o.b,8)&&!m.winner){if(m.st==='point')next();const b=m.ball,x=b.x,y=b.y,z=b.z;['x','y','z','vx','vy','vz','top','side'].forEach((k,i)=>{b[k]=o.b[i]*('x z vx vz side'.split(' ').includes(k)?-1:1);});
      m.st='rally';m.last=-1;m.serving=!!o.v;m.bn={1:0,[-1]:0};m.netted=false;m.rally=o.r;m.best=Math.max(m.best,o.r);m.n++;c.sfx.pong(.6,b.x);S.tc.set(b.top>.25?'#b8ff1f':b.top<-.25?'#5a9bff':'#ff9d2e');
      const n=Math.min(40,Math.round(c.net().rtt/2000/P.H));for(let i=0;i<n&&m.st==='rally';i++)m.sub(fx);err={x:x-b.x,y:y-b.y,z:z-b.z};if(Math.hypot(err.x,err.y,err.z)>2)err={x:0,y:0,z:0};return;}
    if(o.k==='tpt'&&Math.abs(o.w)===1&&nums(o.s,2)&&!m.winner){if(m.st==='point')next();const w=-o.w;fx.remote=true;m.score={1:o.s[1],[-1]:o.s[0]};m.score[w]--;m.point(w,String(o.y),fx);fx.remote=false;}
  }
  function move(e){ptr=[e.clientX,e.clientY];const l=e.getCoalescedEvents?e.getCoalescedEvents():[];for(const q of l.length?l:[e])hist.push([performance.now()-(e.timeStamp-q.timeStamp),q.clientX,q.clientY]);if(hist.length>60)hist.splice(0,hist.length-60);}
  function down(e){if(e.button)return;move(e);if(m.server===1&&m.t>.2)m.toss();}
  // two CPUs keep the table busy while you play pool
  function idle(dt){if(!demo||demo.m.winner&&demo.m.t>3){const q=new P.Match(Math.random()<.5?1:-1);demo={m:q,a:new P.Cpu('medium',1),b:new P.Cpu('medium',-1)};}demo.a.update(demo.m,dt);demo.b.update(demo.m,dt);demo.m.tick(dt,{});if(demo.m.st==='point'&&demo.m.t>1.3&&!demo.m.winner)demo.m.setServe();}
  function view(dt,on,bg){
    S.g.visible=true;$('thud').hidden=!on||!!c.g.panel;
    if(!on){if(bg&&demo){S.board(demo.m.score[1],demo.m.score[-1],demo.m.server,'CPU','CPU');S.update(dt,demo.m,{});}return;}
    const inc=m.st==='rally'&&m.last===-1&&pred&&!m.winner;S.update(dt,m,{err,ring:inc&&!(cpu&&c.g.level==='cooked')?{...pred,d:Math.max(0,ringT)}:null});S.board(m.score[1],m.score[-1],m.server,c.foeName(),'YOU');
    const q=me(),k=1-Math.exp(-dt*(S.snap?999:6));S.snap=false;S.w??=new T.Vector3();S.w.set(q.x*.16,1.3+YT+.1,ZT+P.HL+2.55);S.pos.lerp(S.w,k);S.look.set(q.x*.05,YT-.02,ZT-.35);
    $('tmsg').textContent=note;$('thow').textContent=good>=4?'':m.server===1&&(m.st==='serve'||m.st==='toss')?m.st==='toss'?'Now swing through it!':'Click to toss the ball, then swing to serve':m.st==='rally'?'Get the bat on the ball and swing. Up is topspin, down is backspin':'';
  }
  return{begin,tick,idle,view,move,down,msg,blur(){hist=[];},dbg:()=>({m,pred,good,note}),Cpu:P.Cpu};
}
