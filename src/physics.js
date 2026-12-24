// Table units: 1 unit = 0.6 m. +z is always "my" end on every client.
export const W=1, L=2, CR=0.26, G=0.43, PR=0.095, MR=0.135;
export const PMAX=9.5, MMAX=10;
const E_WALL=0.9, E_MAL=0.82, MASS=0.82, MU=0.14;
export const newPuck=()=>({x:0,z:0,vx:0,vz:0,a:0,w:0,y:0});
export const newMallet=side=>({x:0,z:side*1.45,vx:0,vz:0,tx:0,tz:side*1.45,side,max:MMAX});

function clampMallet(m){
  const lx=W-MR, hi=L-MR;
  m.x=Math.max(-lx,Math.min(lx,m.x));
  let z=m.z*m.side; z=Math.max(0,Math.min(hi,z)); // may lean over the line up to its middle
  const cx=W-CR, cz=L-CR, ax=Math.abs(m.x);
  if(ax>cx&&z>cz){const dx=ax-cx,dz=z-cz,d=Math.hypot(dx,dz),r=CR-MR;
    if(d>r){m.x=Math.sign(m.x)*(cx+dx/d*r); z=cz+dz/d*r;}}
  m.z=z*m.side;
}
export function stepMallet(m,dt){
  let vx=(m.tx-m.x)*60, vz=(m.tz-m.z)*60; const s=Math.hypot(vx,vz);
  if(s>m.max){vx*=m.max/s; vz*=m.max/s;}
  const ox=m.x, oz=m.z; m.x+=vx*dt; m.z+=vz*dt; clampMallet(m);
  m.vx=(m.x-ox)/dt; m.vz=(m.z-oz)/dt;
}
export function sepMallets(a,b){
  const dx=a.x-b.x,dz=a.z-b.z,d=Math.hypot(dx,dz)||1e-6,o=2*MR-d; if(o<=0)return;
  for(const[m,k]of[[a,1],[b,-1]]){m.x+=dx/d*o*.5*k;m.z+=dz/d*o*.5*k;clampMallet(m);}
}
// Bounce off a surface with normal n (pointing at the puck) moving at (sx,sz). Coulomb friction feeds spin.
function bounce(p,nx,nz,sx,sz,e,mass){
  const rx=p.vx-sx, rz=p.vz-sz, vn=rx*nx+rz*nz;
  if(vn>=0) return 0;
  const j=-(1+e)*vn*mass; p.vx+=j*nx; p.vz+=j*nz;
  const tx=-nz, tz=nx, slip=rx*tx+rz*tz-p.w*PR;
  let jt=-slip/3; const cap=MU*j; jt=Math.max(-cap,Math.min(cap,jt));
  p.vx+=jt*tx; p.vz+=jt*tz; p.w-=2*jt/PR;
  return -vn;
}
function walls(p,ev){
  let hit=0, nx=0,nz=0; const az=Math.abs(p.z), ax=Math.abs(p.x), sx=Math.sign(p.x)||1, sz=Math.sign(p.z)||1;
  if(az>L){ // inside the goal slot
    const lim=G-PR; if(ax>lim){p.x=sx*lim; bounce(p,-sx,0,0,0,0.5,1);} return; }
  const cx=W-CR, cz=L-CR;
  if(ax>cx&&az>cz){const dx=ax-cx,dz=az-cz,d=Math.hypot(dx,dz),r=CR-PR;
    if(d>r){nx=-dx/d*sx;nz=-dz/d*sz;p.x=sx*(cx+dx/d*r);p.z=sz*(cz+dz/d*r);hit=bounce(p,nx,nz,0,0,E_WALL,1);}}
  else{
    if(ax>W-PR){nx=-sx;p.x=sx*(W-PR);hit=bounce(p,-sx,0,0,0,E_WALL,1);}
    if(az>L-PR){
      if(ax>=G){nz=-sz;p.z=sz*(L-PR);hit=Math.max(hit,bounce(p,0,-sz,0,0,E_WALL,1));}
      else{ // goal posts
        const dx=ax-G, dz=az-L, d=Math.hypot(dx,dz);
        if(d<PR&&d>1e-6){nx=dx/d*sx;nz=dz/d*sz;p.x=sx*(G+dx/d*PR);p.z=sz*(L+dz/d*PR);hit=bounce(p,nx,nz,0,0,E_WALL,1);}
      }}}
  if(hit&&ev) ev.wall(hit,p.x-nx*PR,p.z-nz*PR);
}
function mallet(p,m,ev){
  let dx=p.x-m.x, dz=p.z-m.z, d=Math.hypot(dx,dz); const R=PR+MR;
  if(d>=R||Math.abs(p.z)>L) return;
  if(d<1e-6){dx=0;dz=-m.side;d=1;}
  const nx=dx/d,nz=dz/d; p.x=m.x+nx*R; p.z=m.z+nz*R;
  const hit=bounce(p,nx,nz,m.vx,m.vz,E_MAL,MASS);
  const sp=Math.hypot(p.vx,p.vz); if(sp>PMAX){p.vx*=PMAX/sp;p.vz*=PMAX/sp;}
  if(hit&&ev) ev.mallet(hit,p.x-nx*PR,p.z-nz*PR,m);
  walls(p,ev);
  // pinned against a wall: the hand gives way, never the wall
  dx=p.x-m.x;dz=p.z-m.z;d=Math.hypot(dx,dz);
  if(d<R&&d>1e-6){m.x=p.x-dx/d*R;m.z=p.z-dz/d*R;clampMallet(m);}
}
// Returns +1 / -1 when the puck drops in the goal at that end.
export function stepPuck(p,mallets,dt,ev){
  const s=Math.hypot(p.vx,p.vz);
  if(s>0){let k=Math.exp(-0.16*dt)-Math.min(1,0.035*dt/s); if(s>PMAX)k*=PMAX/s; p.vx*=k;p.vz*=k;}
  p.w*=Math.exp(-0.35*dt); p.x+=p.vx*dt; p.z+=p.vz*dt; p.a+=p.w*dt;
  if(Math.abs(p.z)>L) p.vz+=Math.sign(p.z)*8*dt; // slot slopes down
  walls(p,ev); for(const m of mallets) mallet(p,m,ev);
  // squeezed between both mallets: squirt out sideways instead of jamming
  if(mallets.length===2){const R=PR+MR+.004,[a,b]=mallets;
    if(Math.hypot(p.x-a.x,p.z-a.z)<R&&Math.hypot(p.x-b.x,p.z-b.z)<R){
      let d=p.x-(a.x+b.x)/2; if(Math.abs(d)<.01)d=-p.x||1; p.vx+=Math.sign(d)*60*dt;
      for(const m of mallets){const dx=m.x-p.x,dz=m.z-p.z,q=Math.hypot(dx,dz)||1;if(q<R){m.x=p.x+dx/q*R;m.z=p.z+dz/q*R;clampMallet(m);}}}}
  // never let a dying puck settle on halfway: it keeps rolling the way it was going
  if(Math.abs(p.z)<.3&&s<.9) p.vz+=(Math.sign(p.vz)||Math.sign(p.z)||1)*1.2*dt;
  return Math.abs(p.z)>L+PR*0.6?Math.sign(p.z):0;
}
