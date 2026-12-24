import {W,L,PR,MR,G,stepPuck} from './physics.js';
export const LEVELS={
  easy:  {name:'Easy',  react:.30,speed:2.1,strike:3.4,noise:.30,read:2.2,bank:.1},
  medium:{name:'Medium',react:.20,speed:3.2,strike:5.2,noise:.20,read:1.9,bank:.25},
  hard:  {name:'Hard',  react:.13,speed:4.8,strike:7.4,noise:.13,read:1.6,bank:.4},
  cooked:{name:'Cooked',react:.05,speed:8,strike:10,noise:.05,read:1.2,bank:.5},
};
export class AI{
  constructor(level,rng=Math.random){this.c=LEVELS[level];this.r=rng;this.reset();}
  reset(){this.hist=[];this.t=0;this.next=0;this.aim=0;this.err=0;this.slow=0;this.striking=0;}
  // Works in its own frame, where its goal is at +z.
  update(m,puck,foe,dt){
    const s=m.side,c=this.c; this.t+=dt;
    this.hist.push({t:this.t,x:puck.x*s,z:puck.z*s,vx:puck.vx*s,vz:puck.vz*s,w:puck.w,a:0});
    while(this.hist.length>1&&this.hist[1].t<=this.t-c.react) this.hist.shift();
    if(this.t>=this.next){ // re-pick its error and shot every so often, like a person would
      this.next=this.t+.35+this.r()*.4; this.err=(this.r()+this.r()-1)*c.noise*2;
      const k=this.r(), foeX=foe.x*s; const open=foeX>0?-1:1;
      this.aim=k<c.bank?(this.r()<.5?-1:1)*(2*(W-PR)):open*G*.55;
    }
    const seen=this.hist[0], p={...seen};
    // lead the stale view forward by the reaction time
    const n=Math.round(c.react/.01); for(let i=0;i<n;i++) stepPuck(p,[],.01);
    const mx=m.x*s,mz=m.z*s,sp=Math.hypot(p.vx,p.vz);
    this.slow=(p.z>0&&sp<.5)?this.slow+dt:0;
    let tx=p.x*.4,tz=L-.55,max=c.speed;
    const reach=p.z>-.1;
    if(p.vz>.4&&(sp>c.strike*.62||!reach)&&mz>p.z-.05){ // incoming: find where it crosses the guard line
      const q={...p}; const line=L-.5; let i=0,banked=0;
      while(q.z<line&&q.vz>0&&i++<150) stepPuck(q,[],.012,{wall(){banked=1}});
      tx=(q.vz>0?q.x:p.x*.4)+this.err*(banked?c.read:1); tz=line+.05;
      const lim=q.z>=line?.75:.45; tx=Math.max(-lim,Math.min(lim,tx));
      max=c.speed*1.15;
    }else if(reach){
      const gx=this.aim-p.x, gz=-L-p.z, gl=Math.hypot(gx,gz), dx=gx/gl, dz=gz/gl, R=PR+MR;
      const lead=.05, px=p.x+p.vx*lead+this.err*.22, pz=p.z+p.vz*lead;
      const bx=px-dx*(R+.14), bz=pz-dz*(R+.14);
      const ox=mx-px, oz=mz-pz, along=-(ox*dx+oz*dz), off=Math.abs(ox*dz-oz*dx);
      if(mz<p.z+.06&&this.slow<=1.6){ // puck got behind: swing round it, never through it
        this.striking=0; const qx=p.x+p.vx*.03; let sd=mx>=qx?1:-1; if(Math.abs(qx+sd*(R+.04))>W-MR)sd=-sd;
        const back=Math.min(L-MR,pz+R*.6), clear=(mx-qx)*sd>R+.025;
        tx=qx+sd*(R+.1); tz=clear?back:Math.min(mz,pz-R-.05); max=c.speed*1.4;
        if(clear&&mz>back-.05)tx=qx-sd*.3; // level with it: knock it sideways, away from goal
      }else if(this.striking>0||(along>R*.8&&off<.09)||this.slow>1.6){
        if(this.striking<=0)this.striking=.16; this.striking-=dt;
        tx=px+dx*.45;tz=pz+dz*.45;max=c.strike; if(this.slow>3)this.slow=0;
      }else{
        tx=bx;tz=bz;max=c.speed*1.1;
        if(along<R*.8&&Math.hypot(ox,oz)<R+.12){tx=mx+Math.sign(ox||1)*.12;tz=pz+R+.1;}
      }
    }
    m.tx=tx*s; m.tz=tz*s; m.max=max;
  }
}
