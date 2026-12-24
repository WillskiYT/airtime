import * as T from 'three';
import {HW,HL,R,POCKETS,SEGS} from './pool.js';
export const Z0=8;
const COL=['#f4f1e6','#f5b915','#1d5bff','#ff2d2d','#8b3dff','#ff7a14','#12b04e','#a3213c','#15131c'];
export const colOf=id=>COL[id>8?id-8:id];
export class PoolScene{
  constructor(s){
    const g=this.g=new T.Group();g.position.set(0,0,Z0);s.add(g);
    const wood=new T.MeshStandardMaterial({color:'#1b1230',roughness:.28,metalness:.35}),felt=new T.MeshStandardMaterial({color:'#17305c',roughness:.95}),cush=new T.MeshStandardMaterial({color:'#24488a',roughness:.85});
    const neon=(c,k=1.6)=>new T.MeshBasicMaterial({color:new T.Color(c).multiplyScalar(k)}),PK='#ff1a80',BL='#1a6dff';
    const c=document.createElement('canvas');c.width=c.height=256;const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,256,256);for(let i=0;i<9000;i++){x.fillStyle=`rgba(0,0,20,${Math.random()*.16})`;x.fillRect(Math.random()*256,Math.random()*256,1.5,1.5);}
    const ft=new T.CanvasTexture(c);ft.wrapS=ft.wrapT=T.RepeatWrapping;ft.repeat.set(5,10);felt.map=ft;cush.map=ft;
    const flat=(geo,m,y)=>{const o=new T.Mesh(geo,m);o.rotation.x=-Math.PI/2;o.position.y=y;g.add(o);return o;};
    flat(new T.PlaneGeometry(HW*2+.2,HL*2+.2),felt,0);
    const line=new T.MeshBasicMaterial({color:'#5f86d8'});flat(new T.PlaneGeometry(HW*2,.006),line,.0007).position.z=HL/2;flat(new T.CircleGeometry(.013,20),line,.0008).position.z=-HL/2;
    // cushions, built from the same lines the physics uses
    const poly=(pts)=>{const sh=new T.Shape();pts.forEach(([a,b],i)=>i?sh.lineTo(a,-b):sh.moveTo(a,-b));const o=new T.Mesh(new T.ExtrudeGeometry(sh,{depth:.052,bevelEnabled:false}),cush);o.rotation.x=-Math.PI/2;g.add(o);};
    for(const sx of[-1,1])for(const sz of[-1,1])poly([[sx*HW,sz*.12],[sx*HW,sz*(HL-.14)],[sx*(HW+.09),sz*(HL-.075)],[sx*(HW+.09),sz*.088]]);
    for(const sz of[-1,1])poly([[-(HW-.14),sz*HL],[HW-.14,sz*HL],[HW-.075,sz*(HL+.09)],[-(HW-.075),sz*(HL+.09)]]);
    // frame with a bite taken out for each pocket
    const A=HW+.09,B=HL+.09,o=.2,out=new T.Shape(),rr=.16,X=A+o,Y=B+o;out.moveTo(-X+rr,-Y);out.lineTo(X-rr,-Y);out.absarc(X-rr,-Y+rr,rr,-Math.PI/2,0);out.lineTo(X,Y-rr);out.absarc(X-rr,Y-rr,rr,0,Math.PI/2);out.lineTo(-X+rr,Y);out.absarc(-X+rr,Y-rr,rr,Math.PI/2,Math.PI);out.lineTo(-X,-Y+rr);out.absarc(-X+rr,-Y+rr,rr,Math.PI,Math.PI*1.5);
    const h=new T.Path(),rc=.108,rs=.09,kc=Math.sqrt(rc*rc-.045*.045),ks=Math.sqrt(rs*rs-.015*.015),pts=[],arc=(cx,cy,r,a0,a1)=>{while(a1<a0)a1+=Math.PI*2;for(let i=0;i<=16;i++){const a=a0+(a1-a0)*i/16;pts.push([cx+Math.cos(a)*r,cy+Math.sin(a)*r]);}};
    const cor=(sx,sy)=>{const cx=sx*(HW+.045),cy=sy*(HL+.045),p1=Math.atan2(-sy*kc,sx*.045),p2=Math.atan2(sy*.045,-sx*kc);sx*sy>0?arc(cx,cy,rc,p1,p2):arc(cx,cy,rc,p2,p1);};
    cor(1,-1);arc(HW+.075,0,rs,Math.atan2(-ks,.015),Math.atan2(ks,.015));cor(1,1);cor(-1,1);arc(-HW-.075,0,rs,Math.atan2(ks,-.015),Math.atan2(-ks,-.015));cor(-1,-1);
    pts.forEach(([a,b],i)=>i?h.lineTo(a,b):h.moveTo(a,b));out.holes.push(h);
    const fr=new T.Mesh(new T.ExtrudeGeometry(out,{depth:.3,bevelEnabled:true,bevelSize:.012,bevelThickness:.012,bevelOffset:-.012,bevelSegments:2,curveSegments:14}),wood);fr.rotation.x=-Math.PI/2;fr.position.y=-.24;g.add(fr);
    const under=new T.Mesh(new T.BoxGeometry(X*1.8,.24,Y*1.86),wood);under.position.y=-.3;g.add(under);
    for(const sx of[-1,1])for(const sz of[-1,1]){const l=new T.Mesh(new T.CylinderGeometry(.13,.09,1.1,20),wood);l.position.set(sx*(X-.28),-.95,sz*(Y-.3));g.add(l);}
    for(const p of POCKETS){const d=flat(new T.CircleGeometry(p.z?.106:.088,32),new T.MeshBasicMaterial({color:'#010103'}),.0012);d.position.x=p.x;d.position.z=p.z;
      const a=p.z?Math.atan2(-Math.sign(p.z),Math.sign(p.x)):(p.x>0?0:Math.PI),w=p.z?3.5:2.7,ring=new T.Mesh(new T.TorusGeometry(p.z?.112:.095,.006,8,40,w),neon(p.x<0?PK:BL,1.5));ring.rotation.set(-Math.PI/2,0,a-w/2);ring.position.set(p.x,.074,p.z);g.add(ring);}
    // diamonds + neon running round the outside
    const dm=new T.MeshBasicMaterial({color:'#d9d2f2'});for(const sx of[-1,1])for(let i=-3;i<=3;i++)if(i){const d=flat(new T.CircleGeometry(.012,4),dm,.0735);d.position.x=sx*(A+.12);d.position.z=i*HL/4;}for(const sz of[-1,1])for(let i=-1;i<=1;i++){const d=flat(new T.CircleGeometry(.012,4),dm,.0735);d.position.x=i*HW/2;d.position.z=sz*(B+.12);}
    for(const sx of[-1,1]){const t=[];t.push([0,-Y-.006],[sx*(X-rr),-Y-.006]);for(let i=0;i<=8;i++){const a=i/8*Math.PI/2;t.push([sx*(X-rr+Math.sin(a)*(rr+.006)),-Y+rr-Math.cos(a)*(rr+.006)]);}for(let i=0;i<=8;i++){const a=i/8*Math.PI/2;t.push([sx*(X-rr+Math.cos(a)*(rr+.006)),Y-rr+Math.sin(a)*(rr+.006)]);}t.push([0,Y+.006]);
      const cp=new T.CurvePath();for(let i=1;i<t.length;i++)cp.add(new T.LineCurve3(new T.Vector3(t[i-1][0],0,t[i-1][1]),new T.Vector3(t[i][0],0,t[i][1])));for(const y of[.02,-.2]){const m=new T.Mesh(new T.TubeGeometry(cp,220,.009,6),neon(sx<0?PK:BL,1.6));m.position.y=y;g.add(m);}}
    // hanging lamp
    this.lamp=new T.Group();this.lamp.position.y=1.75;const shade=new T.Mesh(new T.BoxGeometry(.5,.1,2.3),new T.MeshStandardMaterial({color:'#0d0a18',roughness:.4}));this.lamp.add(shade);for(const sx of[-1,1]){const t=new T.Mesh(new T.CapsuleGeometry(.018,2.1,6,10),neon(sx<0?PK:BL,1.7));t.rotation.x=Math.PI/2;t.position.set(sx*.2,-.07,0);this.lamp.add(t);}for(const z of[-.9,.9]){const w=new T.Mesh(new T.CylinderGeometry(.006,.006,2.2,6),wood);w.position.set(0,1.15,z);this.lamp.add(w);}g.add(this.lamp);
    // far wall with a neon rack sign
    const sign=new T.Group();sign.position.set(0,2.35,4.45);const tri=[[0,.75],[-.85,-.7],[.85,-.7]];for(let i=0;i<3;i++){const a=tri[i],b=tri[(i+1)%3],L=Math.hypot(b[0]-a[0],b[1]-a[1]),m=new T.Mesh(new T.CapsuleGeometry(.022,L,6,10),neon(BL,1.7));m.position.set((a[0]+b[0])/2,(a[1]+b[1])/2,0);m.rotation.z=Math.atan2(b[1]-a[1],b[0]-a[0])-Math.PI/2;sign.add(m);}
    for(let r=0;r<3;r++)for(let k=0;k<=r;k++){const m=new T.Mesh(new T.TorusGeometry(.14,.016,8,32),neon(PK,1.7));m.position.set((k-r/2)*.36,.22-r*.32,0);sign.add(m);}g.add(sign);
    // balls
    const geo=new T.SphereGeometry(R,32,20);this.b=[];for(let id=0;id<16;id++){const m=new T.Mesh(geo,new T.MeshStandardMaterial({map:this.tex(id),roughness:.12,metalness:.02,emissive:'#ffffff',emissiveMap:this.tex(id),emissiveIntensity:.16}));m.rotation.set(Math.random()*6,Math.random()*6,0);g.add(m);this.b.push(m);}
    const sc=document.createElement('canvas');sc.width=sc.height=64;const sx=sc.getContext('2d'),gr=sx.createRadialGradient(32,32,6,32,32,32);gr.addColorStop(0,'rgba(0,0,8,.75)');gr.addColorStop(1,'rgba(0,0,8,0)');sx.fillStyle=gr;sx.fillRect(0,0,64,64);
    this.sh=this.b.map(()=>{const o=flat(new T.PlaneGeometry(R*3.1,R*3.1),this.shm??=new T.MeshBasicMaterial({map:new T.CanvasTexture(sc),transparent:true,depthWrite:false}),.0015);o.renderOrder=1;return o;});
    this.fall={};
    // cue and aiming guides
    this.cue=new T.Group();const cy=(r0,r1,l,z,m)=>{const o=new T.Mesh(new T.CylinderGeometry(r0,r1,l,16),m);o.rotation.x=-Math.PI/2;o.position.z=-z-l/2;this.cue.add(o);};
    cy(.0105,.0105,.012,0,new T.MeshStandardMaterial({color:'#3f8cff',roughness:.9}));cy(.0105,.0105,.03,.012,new T.MeshStandardMaterial({color:'#f2ecdc'}));cy(.0165,.0105,1.35,.042,new T.MeshStandardMaterial({color:'#d9a766',roughness:.35}));this.butt=new T.MeshStandardMaterial({color:'#b8ff1f',roughness:.35,emissive:'#b8ff1f',emissiveIntensity:.25});cy(.018,.0165,.09,1.392,this.butt);cy(.022,.018,.85,1.482,wood);cy(.022,.022,.05,2.332,this.butt);g.add(this.cue);
    const gm=k=>new T.MeshBasicMaterial({color:'#ffffff',transparent:true,opacity:k,depthWrite:false});this.gl=[.6,.75,.35].map(k=>{const o=new T.Mesh(new T.PlaneGeometry(1,1),gm(k));o.rotation.x=-Math.PI/2;o.renderOrder=2;const w=new T.Group();w.add(o);g.add(w);return w;});
    this.gh=flat(new T.RingGeometry(R-.006,R,40),gm(.9),.004);this.gh.renderOrder=2;
    this.pos=new T.Vector3(0,3,Z0+3);this.look=new T.Vector3(0,0,Z0);this.top=false;g.visible=false;
  }
  tex(id){return this['t'+id]??=(()=>{const c=document.createElement('canvas');c.width=512;c.height=256;const x=c.getContext('2d'),k=colOf(id),t=new T.CanvasTexture(c);const go=()=>{x.fillStyle=id>8||!id?'#f4f1e6':k;x.fillRect(0,0,512,256);
    if(id>8){x.fillStyle=k;x.fillRect(0,66,512,124);}
    if(id)for(const u of[128,384]){x.fillStyle='#f8f5ea';x.beginPath();x.arc(u,128,38,0,7);x.fill();x.fillStyle='#15131c';x.font='600 48px "Barlow Semi Condensed",sans-serif';x.textAlign='center';x.textBaseline='middle';x.fillText(id,u,131);}
    else for(const[a,b]of[[64,128],[192,128],[320,128],[448,128],[128,24],[128,232]]){x.fillStyle='#ff2d2d';x.beginPath();x.arc(a,b,11,0,7);x.fill();}t.needsUpdate=true;};go();(this.rp??=[]).push(go);
    t.colorSpace=T.SRGBColorSpace;t.anisotropy=8;return t;})();}
  strip(i,x1,z1,x2,z2,w=.007){const o=this.gl[i],l=Math.hypot(x2-x1,z2-z1);o.visible=l>.01;o.position.set((x1+x2)/2,.003,(z1+z2)/2);o.rotation.y=Math.atan2(x2-x1,z2-z1);o.scale.set(w,1,l);}
  drop(b,p){this.fall[b.id]={t:0,x:b.x,z:b.z,p};}
  draw(balls,dt,spinDt){const q=this.q??=new T.Quaternion(),ax=this.ax??=new T.Vector3();
    for(const b of balls){const m=this.b[b.id],s=this.sh[b.id],f=this.fall[b.id];if(!b.in)delete this.fall[b.id];
      if(b.in){s.visible=false;if(f&&f.t<.4){f.t+=dt;const k=Math.min(1,f.t/.16);m.visible=true;m.position.set(f.x+(f.p.x-f.x)*k,R-Math.max(0,f.t-.06)**2*9,f.z+(f.p.z-f.z)*k);}else m.visible=false;continue;}
      m.visible=s.visible=true;m.position.set(b.x,R,b.z);s.position.set(b.x,.0015,b.z);const w=Math.sqrt(b.wx*b.wx+b.wy*b.wy+b.wz*b.wz);if(w>.001&&spinDt){ax.set(b.wx/w,b.wy/w,b.wz/w);q.setFromAxisAngle(ax,w*spinDt);m.quaternion.premultiply(q);}}}
}
