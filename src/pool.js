// Table-local units (1 = 0.6 m). Only + - * / sqrt inside the simulation, so both players' browsers get identical results.
export const HW=.933,HL=1.867,R=.05,VMAX=13;
const G=16.35,MS=.2*G,MR_=.0125*G,EB=.95,EC=.8,MC=.18,H=1/600;
export const POCKETS=[]; for(const x of[-1,1])for(const z of[-1,0,1])POCKETS.push(z?{x:x*(HW+.045),z:z*(HL+.045),r:.1}:{x:x*(HW+.075),z:0,r:.085});
const SEG=[]; const seg=(a,b,c,d)=>SEG.push([a,b,c,d]);
for(const x of[-1,1]){for(const z of[-1,1]){seg(x*HW,z*.12,x*HW,z*(HL-.14));seg(x*HW,z*.12,x*(HW+.09),z*.088);seg(x*HW,z*(HL-.14),x*(HW+.09),z*(HL-.075));seg(x*(HW-.14),z*HL,x*(HW-.075),z*(HL+.09));}}
for(const z of[-1,1])seg(-(HW-.14),z*HL,HW-.14,z*HL);
export const SEGS=SEG;
export const ball=(id,x,z)=>({id,x,z,vx:0,vz:0,wx:0,wy:0,wz:0,in:false});
export function rack(seed){
  let s=seed%2147483646+1;const rnd=()=>(s=s*16807%2147483647)/2147483647;
  const ids=[1,2,3,4,5,6,7,9,10,11,12,13,14,15];for(let i=ids.length-1;i>0;i--){const j=Math.floor(rnd()*(i+1));[ids[i],ids[j]]=[ids[j],ids[i]];}
  const b=[ball(0,0,HL/2)],lay=[];for(let r=0,k=0;r<5;r++)for(let c=0;c<=r;c++,k++)lay.push([(c-r/2)*(2*R+.0012),-HL/2-r*(1.7321*R+.0011)]);
  const order=ids.slice();order.splice(4,0,8);
  // back corners: one solid, one stripe
  if((order[10]<8)===(order[14]<8)){const want=order[10]>8;for(let i=0;i<14;i++)if(i!==4&&i!==10&&(order[i]<8)===want){[order[14],order[i]]=[order[i],order[14]];break;}}
  lay.forEach(([x,z],i)=>b.push(ball(order[i],x+(rnd()-.5)*.0008,z+(rnd()-.5)*.0008)));return b;
}
export function strike(c,dx,dz,v,side,top){ // side/top: tip offset as a fraction of the radius, -.5 to .5
  c.vx=dx*v;c.vz=dz*v;const k=2.5*top/R*v;c.wx=k*dz;c.wz=-k*dx;c.wy=2.5*side/R*v*.6;}
export const moving=b=>b.vx!==0||b.vz!==0;
// One step. ev.first / ev.pots / ev.cush get filled in; cb (optional) is for sound.
export function step(bs,ev,cb,h=H){
  let any=false;
  for(const b of bs){ if(b.in)continue;
    if(b.vx===0&&b.vz===0&&b.wx===0&&b.wz===0){b.wy=0;continue;}
    let cx=b.vx+R*b.wz,cz=b.vz-R*b.wx;const c=Math.sqrt(cx*cx+cz*cz);
    if(c>3.5*MS*h){const fx=-MS*cx/c,fz=-MS*cz/c;b.vx+=fx*h;b.vz+=fz*h;b.wx-=2.5*fz/R*h;b.wz+=2.5*fx/R*h;}
    else{const px=(5*b.vx-2*R*b.wz)/7,pz=(5*b.vz+2*R*b.wx)/7,s=Math.sqrt(px*px+pz*pz),d=MR_*h;const k=s>d?(s-d)/s:0;b.vx=px*k;b.vz=pz*k;b.wx=b.vz/R;b.wz=-b.vx/R;}
    b.wy-=b.wy*h*.5;b.x+=b.vx*h;b.z+=b.vz*h;any=true;
  }
  if(!any)return false;
  for(let i=0;i<bs.length;i++){const a=bs[i];if(a.in)continue;for(let j=i+1;j<bs.length;j++){const b=bs[j];if(b.in)continue;
    const dx=b.x-a.x,dz=b.z-a.z;if(dx>2*R||dx<-2*R||dz>2*R||dz<-2*R)continue;const q=dx*dx+dz*dz;if(q>=4*R*R||q===0)continue;
    // rewind to the instant they touched, so the hit direction is exact at any speed
    const wx=b.vx-a.vx,wz=b.vz-a.vz,W2=wx*wx+wz*wz,D=dx*wx+dz*wz;let s=0;if(D<0&&W2>0){s=(D+Math.sqrt(D*D+W2*(4*R*R-q)))/W2;if(s>h)s=0;}
    a.x-=a.vx*s;a.z-=a.vz*s;b.x-=b.vx*s;b.z-=b.vz*s;
    const ex=b.x-a.x,ez=b.z-a.z,d=Math.sqrt(ex*ex+ez*ez),nx=ex/d,nz=ez/d,o=d<2*R?(2*R-d)/2:0;a.x-=nx*o;a.z-=nz*o;b.x+=nx*o;b.z+=nz*o;
    const vn=(a.vx-b.vx)*nx+(a.vz-b.vz)*nz;if(vn>0){const J=vn*(1+EB)/2;a.vx-=J*nx;a.vz-=J*nz;b.vx+=J*nx;b.vz+=J*nz;}
    a.x+=a.vx*s;a.z+=a.vz*s;b.x+=b.vx*s;b.z+=b.vz*s;if(vn<=0)continue;
    if(ev.first===0){if(a.id===0)ev.first=b.id;else if(b.id===0)ev.first=a.id;}
    if(cb)cb.ball(vn,a.x+nx*R,a.z+nz*R);}}
  for(const b of bs){ if(b.in||(b.x<HW-R&&b.x>R-HW&&b.z<HL-R&&b.z>R-HL))continue;
    let got=null;for(const p of POCKETS){const dx=b.x-p.x,dz=b.z-p.z;if(dx*dx+dz*dz<p.r*p.r){got=p;break;}}
    if(!got&&(b.x>HW+.13||b.x<-HW-.13||b.z>HL+.13||b.z<-HL-.13)){let m=1e9;for(const p of POCKETS){const dx=b.x-p.x,dz=b.z-p.z,q=dx*dx+dz*dz;if(q<m){m=q;got=p;}}}
    if(got){b.in=true;b.vx=b.vz=b.wx=b.wy=b.wz=0;ev.pots.push(b.id);if(cb)cb.pot(b,got);continue;}
    for(const[x1,z1,x2,z2]of SEG){const ex=x2-x1,ez=z2-z1;let t=((b.x-x1)*ex+(b.z-z1)*ez)/(ex*ex+ez*ez);t=t<0?0:t>1?1:t;
      const dx=b.x-x1-ex*t,dz=b.z-z1-ez*t,q=dx*dx+dz*dz;if(q>=R*R||q===0)continue;const d=Math.sqrt(q),nx=dx/d,nz=dz/d;b.x+=nx*(R-d);b.z+=nz*(R-d);
      const vn=b.vx*nx+b.vz*nz;if(vn>=0)continue;const J=-vn*(1+EC);b.vx+=J*nx;b.vz+=J*nz;
      const tx=-nz,tz=nx,slip=b.vx*tx+b.vz*tz+b.wy*R*(nz*nz+nx*nx);let jt=-slip/3.5;const cap=MC*J;jt=jt>cap?cap:jt<-cap?-cap:jt;
      b.vx+=jt*tx;b.vz+=jt*tz;b.wy+=2.5*jt/R;ev.cush=true;if(cb)cb.cush(-vn,b.x-nx*R,b.z-nz*R);}
  }
  return true;
}
export const newEv=()=>({first:0,pots:[],cush:false});
/* ---- casual 8-ball ---- */
export const kind=id=>id===8?'8':id<8?'solid':'stripe';
export const newMatch=(seed,first)=>({balls:rack(seed),turn:first,group:{1:null,[-1]:null},shots:0,broke:false,hand:false,winner:0,why:''});
export const left=(m,p)=>m.balls.filter(b=>!b.in&&b.id&&b.id!==8&&(!m.group[p]||kind(b.id)===m.group[p])).length;
export const legal=(m,id)=>{const gp=m.group[m.turn];if(!id)return false;if(!gp)return id!==8||left(m,m.turn)===0;return left(m,m.turn)?kind(id)===gp:id===8;};
// Resolve a finished shot. `could8` = the shooter was on the black before the shot.
export function resolve(m,ev,could8,wasLegal){
  const t=m.turn,brk=!m.broke;m.shots++;if(ev.first)m.broke=true;m.hand=false;const scratch=ev.pots.includes(0),obj=ev.pots.filter(i=>i&&i!==8);
  let foul=scratch?'Potted the white':!ev.first?'Missed everything':!brk&&!wasLegal?'Hit the wrong ball first':'';
  if(ev.pots.includes(8)){
    if(brk){const e=m.balls.find(b=>b.id===8);spot8(m,e);if(!foul)obj.push(8);}
    else{m.winner=could8&&!foul?t:-t;m.why=m.winner===t?'black':could8?'foul8':'early8';return{foul,over:true};}
  }
  let on=false,claimed='';
  if(!foul&&obj.length){
    if(brk)on=true;
    else if(!m.group[t]){const f=kind(ev.first),k=obj.some(i=>kind(i)===f)?f:kind(obj[0]);m.group[t]=k;m.group[-t]=k==='solid'?'stripe':'solid';claimed=k;on=true;}
    else on=obj.some(i=>kind(i)===m.group[t]);
  }
  if(foul)m.hand=true;if(scratch){const c=m.balls[0];c.in=false;Object.assign(c,free(m,0,HL/2));}
  if(!on)m.turn=-t;
  return{foul,on,claimed,pots:obj.length};
}
export const clear=(m,x,z,skip=0)=>x>=-HW+R&&x<=HW-R&&z>=-HL+R&&z<=HL-R&&m.balls.every(b=>b.in||b.id===skip||(b.x-x)*(b.x-x)+(b.z-z)*(b.z-z)>4.02*R*R);
function free(m,x,z){for(let i=0;i<200;i++){const k=Math.ceil(i/2)*(i%2?1:-1)*.02;if(clear(m,x+k,z))return{x:x+k,z};}return{x,z};}
function spot8(m,e){e.in=false;for(let i=0;i<150;i++)if(clear(m,0,-HL/2-i*.02,8)){e.x=0;e.z=-HL/2-i*.02;return;}e.x=0;e.z=0;}
/* ---- computer player ---- */
export const PL={easy:{n:.034,tries:3,pos:0,pw:.12},medium:{n:.0085,tries:6,pos:0,pw:.07},hard:{n:.0055,tries:12,pos:.5,pw:.04},cooked:{n:.0009,tries:22,pos:1,pw:.015}};
const path=(bs,x1,z1,x2,z2,skip)=>{const ex=x2-x1,ez=z2-z1,L=ex*ex+ez*ez;for(const b of bs){if(b.in||skip.includes(b.id))continue;const t=((b.x-x1)*ex+(b.z-z1)*ez)/L;if(t<0||t>1)continue;const dx=b.x-x1-ex*t,dz=b.z-z1-ez*t;if(dx*dx+dz*dz<4*R*R)return false;}return true;};
const aimPt=p=>p.z?{x:p.x*.965,z:p.z*.982}:{x:p.x*.97,z:0};
export function options(m,c=m.balls[0]){const out=[];
  for(const b of m.balls){if(b.in||!legal(m,b.id))continue;for(const p of POCKETS){const q=aimPt(p);let ox=q.x-b.x,oz=q.z-b.z;const od=Math.hypot(ox,oz);ox/=od;oz/=od;
    if(!p.z&&Math.abs(ox)<.55)continue; // side pockets close up at shallow angles
    const gx=b.x-ox*2*R,gz=b.z-oz*2*R,cd=Math.hypot(gx-c.x,gz-c.z);if(cd<.01||Math.abs(gx)>HW-R*.8||Math.abs(gz)>HL-R*.8)continue;const dx=(gx-c.x)/cd,dz=(gz-c.z)/cd,cut=dx*ox+dz*oz;if(cut<.25)continue;
    if(!path(m.balls,b.x,b.z,q.x,q.z,[0,b.id])||!path(m.balls,c.x,c.z,gx,gz,[0,b.id]))continue;
    out.push({dx,dz,s:cut*cut/(1+.35*cd+.55*od),v:Math.min(VMAX*.7,(1.5+1.25*Math.sqrt(od*2.2)+.7*cd)/Math.max(.45,cut)),id:b.id});}}
  return out.sort((a,b)=>b.s-a.s);}
export function trial(m,o,sec=9){const bs=m.balls.map(b=>({...b})),ev=newEv();strike(bs[0],o.dx,o.dz,o.v,o.a||0,o.b||0);let n=sec*600;while(n-->0&&step(bs,ev,null));return{bs,ev};}
export function judge(m,o,lv){const t=m.turn,could=left(m,t)===0,{bs,ev}=trial(m,o),ok=legal(m,ev.first),cue=ev.pots.includes(0);let v=0;
  if(ev.pots.includes(8))return could&&ok&&!cue?1000:-900;if(cue||!ok)return -120+(ok?0:-20);
  const mine=ev.pots.filter(i=>i&&(m.group[t]?kind(i)===m.group[t]:true)).length,theirs=ev.pots.length-mine;v+=mine*60-theirs*25;
  if(lv.pos){const m2={...m,balls:bs,group:m.group[t]?m.group:mine?{[t]:kind(ev.first),[-t]:kind(ev.first)==='solid'?'stripe':'solid'}:m.group,turn:mine?t:-t};const n=options(m2)[0];v+=(n?n.s:0)*45*lv.pos*(mine?1:-1);}
  return v;}
// Generator so the thinking is spread over frames: yields until it returns the chosen shot.
export function*think(m,level,rng=Math.random){
  const lv=PL[level],c=m.balls[0],gs=()=>Math.sqrt(-2*Math.log(1-rng()))*Math.cos(6.28318*rng());
  if(!m.broke){if(m.hand&&clear(m,0,HL/2)){c.x=0;c.z=HL/2;}const a=(rng()-.5)*.02+gs()*lv.n;return{dx:Math.sin(a),dz:-Math.cos(a),v:VMAX*(.92+rng()*.08),a:0,b:.1};}
  if(m.hand){let best=-1,bp=null;const px=c.x,pz=c.z;for(let i=0;i<(level==='easy'?6:60);i++){const x=(rng()*2-1)*(HW-R*1.5),z=(rng()*2-1)*(HL-R*1.5);if(!clear(m,x,z))continue;const o=options(m,{x,z})[0],s=o?o.s:0;if(s>best){best=s;bp={x,z};}if(i%10===9)yield;}
    if(bp){c.x=bp.x;c.z=bp.z;}yield{place:true};}
  const cand=[];for(const o of options(m).slice(0,Math.ceil(lv.tries/3)))for(const k of lv.tries>5?[1,.8,1.25]:[1])for(const b of lv.pos===1?[0,-.3,.3]:[0])cand.push({...o,v:Math.min(VMAX,o.v*k),b,a:0});
  let best=null,bv=-1e9;const take=o=>{const v=judge(m,o,lv)+(o.s||0)*20;if(v>bv){bv=v;best=o;}};
  for(const o of cand.slice(0,lv.tries)){take(o);yield;}
  if(bv<20){ // no pot on: look for a legal hit, straight or off a cushion
    const ts=m.balls.filter(b=>!b.in&&legal(m,b.id)),A=[];for(const b of ts)for(const w of[0,-.6,.6]){const a=Math.atan2(b.x-c.x,b.z-c.z)+w*2*R/Math.hypot(b.x-c.x,b.z-c.z);A.push(a);}
    for(const b of ts)for(const[mx,mz]of[[2*(HW-R)-b.x,b.z],[-2*(HW-R)-b.x,b.z],[b.x,2*(HL-R)-b.z],[b.x,-2*(HL-R)-b.z]])A.push(Math.atan2(mx-c.x,mz-c.z));
    for(const a of A.slice(0,level==='easy'?8:40)){take({dx:Math.sin(a),dz:Math.cos(a),v:4+rng()*3,a:0,b:0});yield;}}
  const a=gs()*lv.n,x=best.dx*Math.cos(a)-best.dz*Math.sin(a),z=best.dx*Math.sin(a)+best.dz*Math.cos(a);
  return{dx:x,dz:z,v:Math.min(VMAX,best.v*(1+gs()*lv.pw)),a:0,b:best.b||0};
}
