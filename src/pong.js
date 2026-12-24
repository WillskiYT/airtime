// Table-local units (1 = 0.6 m), y = 0 is the table top. Side +1 plays from +z, side -1 from -z.
export const HL=2.283,HW=1.271,NET=.254,R=.042,G=9.2,FLOOR=-1.267,WIN=11,H=1/240;
const E=.87,MT=4.5,MS=2.2,S0=5;
const cl=(x,a,b)=>x<a?a:x>b?b:x;
export const newBall=()=>({x:0,y:.4,z:0,vx:0,vy:0,vz:0,top:0,side:0});
// One exact step of flight. cb.bounce(side) for the table, cb.net(), cb.floor().
export function step(b,h,cb){
  const ay=-G-b.top*MT,ax=b.side*MS,py=b.y,pz=b.z;
  b.x+=b.vx*h+ax*h*h/2;b.y+=b.vy*h+ay*h*h/2;b.z+=b.vz*h;b.vx+=ax*h;b.vy+=ay*h;
  if(pz*b.z<0&&b.y<NET+R*.6&&b.y>-.05&&Math.abs(b.x)<HW+.25){b.z=pz>0?R*.5:-R*.5;b.vz*=-.1;b.vx*=.3;b.vy=Math.min(b.vy,.3);b.top=b.side=0;cb&&cb.net&&cb.net();}
  if(b.y<R&&py>=R-.03&&b.vy<0&&Math.abs(b.x)<HW+.02&&Math.abs(b.z)<HL+.02){
    b.y=R;b.vy*=-E;b.vz*=1+(b.top>0?.1:.26)*b.top;b.vx+=b.side*.45;b.top*=.55;b.side*=.5;cb&&cb.bounce&&cb.bounce(b.z>0?1:-1);}
  else if(b.y<FLOOR+R&&b.vy<0){b.y=FLOOR+R;b.vy*=-.7;b.vx*=.8;b.vz*=.8;b.top=b.side=0;cb&&cb.floor&&cb.floor();}
}
// Where side s should meet the ball: just past the top of its bounce. null if it never gets there.
export function meet(b0,s){
  const b={...b0};let up=false,t=0,top=0;for(let i=0;i<700;i++){t+=H*1.5;step(b,H*1.5,{bounce(q){if(q===s){if(up)i=1e4;up=true;top=0;}else if(up)i=1e4;},net(){if(!up)i=1e4;}});
    if(i>=1e4)return null;if(b.y<-.5)return null;if(!up)continue;top=Math.max(top,b.y);if(b.z*s>HL+.95||(b.vy<=0&&b.z*s>HL*.5&&b.y<top*.8+.03))return{x:b.x,y:b.y,z:b.z,t};}
  return null;}
// Turn a swing into a shot. swing = bat velocity (units/s). Assisted: it aims for the table, but wild swings still miss.
export function hit(b,bat,s,sw){
  const sp=Math.hypot(sw.x,sw.y),P=Math.min(1.5,sp/S0),top=cl(sw.y/S0,-1,1),side=cl(sw.x/6,-1,1)*.8,inT=b.top;
  let tx=b.x*.25+sw.x*.2+cl(b.x-bat.x,-.25,.25)*1.1;const lim=HW*.86;if(Math.abs(tx)>lim)tx=Math.sign(tx)*(lim+(Math.abs(tx)-lim)*.45);
  const safe=.5+.55*cl(b.y,0,1)+.45*Math.max(0,top)-.35*Math.max(0,-inT),over=Math.max(0,P-safe);
  const tz=-s*(HL*(.55+.33*Math.min(P,1))+over*1.5+Math.max(0,inT)*.12);
  const D=Math.abs(tz-b.z);let T=(1.0-.54*Math.min(P,1.1))*(D/(HL*1.85))*(top<0?1-.3*top:1);
  aim(b,tx,tz,T,top,side);return{P,over,top};
}
function aim(b,tx,tz,T,top,side){
  const ay=-G-top*MT,ax=side*MS,y0=Math.max(b.y,-.2);for(let i=0;i<40;i++){const vz=(tz-b.z)/T,vy=(R-y0-ay*T*T/2)/T,tn=-b.z/vz,hn=y0+vy*tn+ay*tn*tn/2;if(hn>NET+R+.05||T>2.1){b.vz=vz;b.vy=vy;break;}T*=1.05;b.vz=vz;b.vy=vy;}
  b.y=y0;b.vx=(tx-b.x-ax*T*T/2)/T;b.top=top;b.side=side;
}
// Serve: one bounce on your own side, then over the net.
export function serve(b,bat,s,sw){
  const P=Math.min(1.4,Math.hypot(sw.x,sw.y)/S0),top=cl(sw.y/S0,-1,1)*.7,side=cl(sw.x/6,-1,1)*.7,ay=G+top*.55*MT,a0=G+top*MT;
  const over=Math.max(0,P-1.02),z2=HL*(.45+.38*Math.min(P,1))+over*1.8,z0=Math.abs(b.z),y0=Math.max(.12,b.y);let best=null;
  const kz=1+(top>0?.1:.26)*top;
  for(let V=2.6+2.4*Math.min(P,1);V>1.5&&!best;V-=.12)for(let z1=z0-.35;z1>.3;z1-=.02){const t1=(z0-z1)/V,V2=V*kz,t2=(z1+z2)/V2,u=ay*t2/2,vi=u/E,yy=R+vi*t1-a0*t1*t1/2;
    if(z1>HL-.08)continue;if(Math.abs(yy-y0)>.02)continue;const tn=z1/V2;if(R+u*tn-ay*tn*tn/2<NET+R+.04)continue;best={V,t1,t2,vi,y:yy};break;}
  if(!best&&Math.abs(sw.y)>.15)return serve(b,bat,s,{x:sw.x,y:sw.y*.6}); // too much spin to clear the net legally: ease it off
  best??={V:2.4,t1:.5,t2:1.2,vi:ay*.6/E,y:y0};b.y=best.y;b.vz=-s*best.V;b.vy=-(best.vi-a0*best.t1);
  const T=best.t1+best.t2,tx=cl(sw.x*.17+b.x*.2,-HW*.9,HW*.9)+(over?Math.sign(sw.x)*over:0),dv=side*.45;
  b.vx=(tx-b.x-side*MS*best.t1*best.t1/2-(side*MS*best.t1+dv)*best.t2-side*.5*MS*best.t2*best.t2/2)/T;b.top=top;b.side=side;return{P,over,top};
}
/* ---- match: runs on both computers; whoever has to play the ball next decides the point ---- */
export class Match{
  constructor(first,own=[1,-1]){this.own=own;this.score={1:0,[-1]:0};this.first=first;this.bat={1:mkBat(1),[-1]:mkBat(-1)};this.winner=0;this.rally=0;this.best=0;this.n=0;this.setServe();}
  get server(){const t=this.score[1]+this.score[-1];return(t>=20?t%2:Math.floor(t/2)%2)?-this.first:this.first;}
  setServe(){this.st='serve';this.t=0;this.ball=newBall();this.last=0;this.bn={1:0,[-1]:0};this.serving=true;this.rally=0;this.why='';this.hold();}
  hold(){const s=this.server,b=this.bat[s];Object.assign(this.ball,{x:cl(b.x,-HW,HW)-.02*s,y:cl(b.y,.1,.5)+.22,z:s*(HL+.22),vx:0,vy:0,vz:0,top:0,side:0});}
  toss(){if(this.st!=='serve')return false;const s=this.server;this.st='toss';Object.assign(this.ball,{y:Math.max(this.ball.y,.35),vy:3.1,z:s*(HL+.22)});return true;}
  tick(dt,ev){
    this.t+=dt;if(this.st==='serve'){this.hold();return;}if(this.st==='point'||this.st==='toss'||this.st==='rally'){this.acc=(this.acc||0)+dt;while(this.acc>=H){this.acc-=H;this.sub(ev);}}
  }
  sub(ev){
    const b=this.ball,s=this.server;
    if(this.st==='toss'){b.y+=b.vy*H;b.vy-=G*H;if(this.own.includes(s)){const q=this.bat[s];if(b.vy<.8&&Math.hypot(b.x-q.x,b.y-q.y)<q.reach+.05&&Math.hypot(q.vx,q.vy)>1){this.strike(s,ev);return;}if(b.y<-.05){this.st='serve';ev.drop&&ev.drop(s);}}else if(b.y<.1){b.y=.1;b.vy=0;}return;}
    let dead='';step(b,H,{bounce:q=>{ev.bounce&&ev.bounce(q);if(this.st!=='rally')return;const h=this.last;this.bn[q]++;if(q===h&&!(this.serving&&this.bn[h]===1&&!this.bn[-h]))dead='own';else if(q===-h&&this.bn[-h]===2)dead='double';else if(q===-h&&this.serving&&!this.bn[h])dead='own';},net:()=>{this.netted=true;ev.net&&ev.net();},floor:()=>{ev.floor&&ev.floor();if(this.st==='rally')dead='floor';}});
    if(this.st!=='rally')return;const h=this.last,r=-h;
    if(!dead&&(Math.abs(b.z)>HL+3||Math.abs(b.x)>4))dead='floor';
    if(!this.own.includes(r))return;
    if(dead){const good=this.bn[r]>0;this.point(dead==='own'?r:good?h:r,dead==='own'?(this.netted?'net':'own'):good?(this.rally<2?'ace':'winner'):this.netted?'net':'out',ev);return;}
    // can this side play it? only after it has bounced
    if(this.bn[r]!==1)return;const q=this.bat[r],dz=(b.z-q.z)*r;
    if(dz<-.22){return;}const near=Math.hypot(b.x-q.x,b.y-q.y)<q.reach;
    if(near&&(Math.hypot(q.vx,q.vy)>1.1||dz>.1))this.strike(r,ev);
  }
  strike(s,ev){const b=this.ball,q=this.bat[s],sw={x:q.vx,y:q.vy},sv=this.st==='toss';const o=(sv?serve:hit)(b,q,s,sw);this.st='rally';this.last=s;this.serving=sv;this.bn={1:0,[-1]:0};this.netted=false;this.rally++;this.n++;this.best=Math.max(this.best,this.rally);this.over=o.over;ev.hit&&ev.hit(s,o);}
  point(w,why,ev){this.st='point';this.t=0;this.score[w]++;this.why=why;this.pw=w;this.n++;const a=this.score[w],c=this.score[-w];if(a>=WIN&&a-c>=2)this.winner=w;ev.point&&ev.point(w,why);}
}
export const mkBat=s=>({x:.35*s,y:.35,z:s*(HL+.35),vx:0,vy:0,reach:.27});
/* ---- computer player ---- */
// miss: chance of fluffing a comfortable ball. Pace, stretching and long rallies push it up.
export const TL={easy:{re:.34,sp:1.8,er:.3,lo:.16,hi:.42,w:.45,miss:.13},medium:{re:.25,sp:2.6,er:.2,lo:.28,hi:.6,w:.65,miss:.085},hard:{re:.17,sp:3.6,er:.12,lo:.42,hi:.8,w:.85,miss:.05},cooked:{re:.09,sp:5.4,er:.06,lo:.55,hi:1,w:1,miss:.022}};
export class Cpu{
  constructor(level,s,rng=Math.random){this.c=TL[level];this.s=s;this.r=rng;this.n=-1;this.t=0;this.p=null;}
  g(){return Math.sqrt(-2*Math.log(1-this.r()))*Math.cos(6.28318*this.r());}
  plan(m){const c=this.c,o=m.bat[-this.s],b=this.p||m.ball;const tx=cl(-Math.sign(o.x||this.r()-.5)*c.w*HW*.8*(.4+.6*this.r()),-HW*.8,HW*.8)+this.g()*c.er*.8;
    const hi=cl(b.y,0,1);let P=c.lo+(c.hi-c.lo)*this.r()+hi*.2;P=Math.max(.12,Math.min(P,.62+.5*hi)+this.g()*c.er*.4);let vx=cl((tx-b.x*.25)/.2,-P*S0*.92,P*S0*.92),vy=Math.sqrt(Math.max(.05,P*P*25-vx*vx));if(this.r()<.18&&P<.6)vy*=-.8;this.sw={x:vx,y:vy};this.off={x:this.g()*c.er*.2,y:this.g()*c.er*.15};}
  update(m,dt){
    const s=this.s,q=m.bat[s],c=this.c;this.t+=dt;let gx=0,gy=.35,gz=s*(HL+.35);q.vx=q.vy=0;
    if(m.st==='serve'&&m.server===s){gx=.35*s;if(m.t>1.1){if(!this.sv){this.sv=true;this.p=null;this.plan(m);const k=.35+c.hi*.45,z=Math.hypot(this.sw.x,this.sw.y)/S0;this.sw.x*=k/z;this.sw.y=Math.abs(this.sw.y)*k/z;}m.toss();}}
    else if(m.st==='toss'&&m.server===s){gx=q.x;gy=m.ball.y;if(m.ball.vy<0&&m.ball.y<.62){q.x=m.ball.x;q.y=m.ball.y;q.vx=this.sw.x;q.vy=this.sw.y;}}
    else if(m.st==='rally'&&m.last===-s){
      if(this.n!==m.n){this.n=m.n;this.t=0;this.p=null;this.sv=false;}
      if(this.t>c.re){if(!this.p){this.p=meet(m.ball,s);if(this.p){this.at=this.p.t;this.plan(m);const pace=Math.max(0,Math.hypot(m.ball.vx,m.ball.vz)-4.2)*.03,far=Math.max(0,Math.hypot(this.p.x-q.x,this.p.y-q.y)-.5)*.1;if(this.r()<c.miss*(1+m.rally*.04)+(pace+far)*(1.1-c.w*.6)){if(this.r()<.5)this.off={x:.36*(this.r()<.5?-1:1),y:.12};else{const z=1.55+this.r()*.3,l=Math.hypot(this.sw.x,this.sw.y)/S0;this.sw.x*=z/l;this.sw.y=-Math.abs(this.sw.y)*z/l*.3;}}}else this.p=false;}
        if(this.p){this.at-=dt;gx=this.p.x+this.off.x;gy=this.p.y+this.off.y;gz=this.p.z;const dz=(m.ball.z-q.z)*s;if(m.bn[s]===1&&dz>-.12){q.vx=this.sw.x;q.vy=this.sw.y;}}}
      else{gx=q.x;gy=q.y;gz=q.z;}
    }else{gx=q.x*.4;if(m.st!=='serve')this.sv=false;}
    const dx=gx-q.x,dy=gy-q.y,dz=gz-q.z,d=Math.hypot(dx,dy,dz*.4),k=d>0?Math.min(1,c.sp*dt/d):0;q.x+=dx*k;q.y+=dy*k;q.z+=dz*Math.max(k,Math.min(1,dt*5));
  }
}
