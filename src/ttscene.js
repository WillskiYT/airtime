import * as T from 'three';
import {HL,HW,NET,R} from './pong.js';
export const ZT=15.8, YT=-.233;
export class TTScene{
  constructor(s,ME,FOE){
    this.c={1:ME,[-1]:FOE};const g=this.g=new T.Group();g.position.set(0,YT,ZT);s.add(g);
    const neon=(c,k=1.6)=>new T.MeshBasicMaterial({color:new T.Color(c).multiplyScalar(k)}),dark=new T.MeshStandardMaterial({color:'#17122e',roughness:.35,metalness:.4});
    const c=document.createElement('canvas');c.width=512;c.height=920;const x=c.getContext('2d');x.fillStyle='#10245a';x.fillRect(0,0,512,920);for(let i=0;i<9000;i++){x.fillStyle=`rgba(${i%2?'255,255,255':'0,0,20'},${Math.random()*.05})`;x.fillRect(Math.random()*512,Math.random()*920,2,2);}
    x.fillStyle='#dfe6ff';x.fillRect(0,0,512,9);x.fillRect(0,911,512,9);x.fillRect(0,0,9,920);x.fillRect(503,0,9,920);x.fillRect(254,0,4,920);
    const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=8;
    const top=new T.Mesh(new T.PlaneGeometry(HW*2,HL*2),new T.MeshStandardMaterial({map:t,emissiveMap:t,emissive:'#fff',emissiveIntensity:.22,roughness:.38}));top.rotation.x=-Math.PI/2;g.add(top);
    const slab=new T.Mesh(new T.BoxGeometry(HW*2+.03,.07,HL*2+.03),dark);slab.position.y=-.037;g.add(slab);
    for(const p of[1,-1]){const m=neon(this.c[p],p>0?1.2:1.5),e=new T.Mesh(new T.BoxGeometry(HW*2+.05,.018,.018),m);e.position.set(0,-.012,p*(HL+.022));g.add(e);for(const sx of[1,-1]){const q=new T.Mesh(new T.BoxGeometry(.018,.018,HL),m);q.position.set(sx*(HW+.022),-.012,p*HL/2);g.add(q);const l=new T.Mesh(new T.BoxGeometry(.09,1.2,.09),dark);l.position.set(sx*(HW-.25),-.66,p*(HL-.5));g.add(l);}
      const bar=new T.Mesh(new T.BoxGeometry(HW*1.7,.05,.05),dark);bar.position.set(0,-.95,p*(HL-.5));g.add(bar);}
    // net
    const n=document.createElement('canvas');n.width=1024;n.height=96;const nx=n.getContext('2d');nx.strokeStyle='rgba(200,215,255,.75)';nx.lineWidth=2;for(let i=0;i<=1024;i+=12){nx.beginPath();nx.moveTo(i,0);nx.lineTo(i,96);nx.stroke();}for(let i=0;i<=96;i+=12){nx.beginPath();nx.moveTo(0,i);nx.lineTo(1024,i);nx.stroke();}nx.fillStyle='#fff';nx.fillRect(0,0,1024,11);
    const nt=new T.CanvasTexture(n);nt.anisotropy=8;nt.colorSpace=T.SRGBColorSpace;const net=new T.Mesh(new T.PlaneGeometry(HW*2+.4,NET),new T.MeshBasicMaterial({map:nt,transparent:true,side:T.DoubleSide,depthWrite:false,color:'#b9c4ff'}));net.position.y=NET/2;net.renderOrder=2;g.add(net);
    for(const sx of[1,-1]){const p=new T.Mesh(new T.BoxGeometry(.025,NET+.05,.05),dark);p.position.set(sx*(HW+.2),NET/2-.02,0);g.add(p);const k=new T.Mesh(new T.SphereGeometry(.02,10,8),neon('#ff9d2e',1.6));k.position.set(sx*(HW+.2),NET+.02,0);g.add(k);}
    // bats
    this.bat={};for(const p of[1,-1]){const b=new T.Group(),col=this.c[p],face=new T.Mesh(new T.CylinderGeometry(.135,.135,.022,40),[new T.MeshStandardMaterial({color:'#c99a5e',roughness:.6}),new T.MeshStandardMaterial({color:col,emissive:col,emissiveIntensity:.35,roughness:.55}),new T.MeshStandardMaterial({color:'#15121f',roughness:.6})]);face.rotation.x=Math.PI/2;b.add(face);
      const h=new T.Mesh(new T.CapsuleGeometry(.024,.12,6,12),new T.MeshStandardMaterial({color:'#c99a5e',roughness:.5}));h.position.y=-.2;h.scale.z=.7;b.add(h);const r=new T.Mesh(new T.TorusGeometry(.135,.006,8,44),neon(col,1.4));b.add(r);if(p>0)face.material=[face.material[0],new T.MeshStandardMaterial({color:col,emissive:col,emissiveIntensity:.35,roughness:.55,transparent:true,opacity:.82}),face.material[2]];g.add(b);this.bat[p]=b;}
    // ball, shadow, trail, meeting ring
    this.ball=new T.Mesh(new T.SphereGeometry(R,20,14),new T.MeshBasicMaterial({color:new T.Color('#fff0d8').multiplyScalar(1.15)}));g.add(this.ball);
    const sc=document.createElement('canvas');sc.width=sc.height=64;const sx=sc.getContext('2d'),gr=sx.createRadialGradient(32,32,4,32,32,32);gr.addColorStop(0,'rgba(0,0,8,.9)');gr.addColorStop(1,'rgba(0,0,8,0)');sx.fillStyle=gr;sx.fillRect(0,0,64,64);
    this.sh=new T.Mesh(new T.PlaneGeometry(.17,.17),new T.MeshBasicMaterial({map:new T.CanvasTexture(sc),transparent:true,depthWrite:false}));this.sh.rotation.x=-Math.PI/2;g.add(this.sh);
    this.ring=new T.Mesh(new T.RingGeometry(.085,.1,40),new T.MeshBasicMaterial({color:'#fff',transparent:true,opacity:.6,depthWrite:false,depthTest:false}));this.ring.renderOrder=5;g.add(this.ring);
    this.mk=[];for(let i=0;i<4;i++){const m=new T.Mesh(new T.RingGeometry(.05,.062,32),new T.MeshBasicMaterial({color:'#fff',transparent:true,opacity:0,depthWrite:false}));m.rotation.x=-Math.PI/2;m.position.y=.004;g.add(m);this.mk.push(m);}this.mi=0;
    const N=this.N=22,tg=this.tg=new T.BufferGeometry();tg.setAttribute('position',new T.BufferAttribute(new Float32Array(N*6),3));tg.setAttribute('color',new T.BufferAttribute(new Float32Array(N*6),3));const ix=[];for(let i=0;i<N-1;i++){const a=i*2;ix.push(a,a+1,a+2,a+1,a+3,a+2);}tg.setIndex(ix);const tm=new T.Mesh(tg,new T.MeshBasicMaterial({vertexColors:true,transparent:true,blending:T.AdditiveBlending,depthWrite:false,side:T.DoubleSide}));tm.frustumCulled=false;g.add(tm);this.tr=[];this.tc=new T.Color('#ff9d2e');
    // hanging scoreboard
    const bd=new T.Group();bd.position.set(0,1.42,-3.2);const bx=new T.Mesh(new T.BoxGeometry(2.5,.66,.08),dark);bd.add(bx);const cv=this.cv=document.createElement('canvas');cv.width=1024;cv.height=256;this.ct=new T.CanvasTexture(cv);this.ct.colorSpace=T.SRGBColorSpace;this.ct.anisotropy=8;const f=new T.Mesh(new T.PlaneGeometry(2.4,.6),new T.MeshBasicMaterial({map:this.ct,color:new T.Color(1.1,1.1,1.1),fog:false}));f.position.z=.045;bd.add(f);for(const q of[-1,1]){const w=new T.Mesh(new T.CylinderGeometry(.008,.008,2.6,6),dark);w.position.set(q*1.05,1.6,0);bd.add(w);}g.add(bd);this.key='';
    // end wall
    const wall=new T.Mesh(new T.PlaneGeometry(26,7),new T.MeshStandardMaterial({color:'#241a48',roughness:.9}));wall.rotation.y=Math.PI;wall.position.set(0,2.2,7.2);g.add(wall);
    for(const q of[-1,1]){const t2=new T.Mesh(new T.CapsuleGeometry(.03,4.4,6,10),neon(q<0?'#ff1a80':'#1a6dff',1.6));t2.rotation.z=q*.9;t2.position.set(q*2.2,2.1,7.1);g.add(t2);}
    this.pos=new T.Vector3(0,1.1,ZT+HL+2.4);this.look=new T.Vector3(0,YT,ZT);
  }
  mark(x,z,c){const m=this.mk[this.mi=(this.mi+1)%4];m.position.x=x;m.position.z=z;m.material.color.set(c);m.material.opacity=.9;m.scale.setScalar(1);}
  board(a,b,sv,name,meName){const k=[a,b,sv,name,meName].join();if(k===this.key)return;this.key=k;const x=this.cv.getContext('2d');x.fillStyle='#050310';x.fillRect(0,0,1024,256);x.textAlign='center';x.textBaseline='middle';const A='#'+this.c[1].getHexString(),B='#'+this.c[-1].getHexString();
    x.font='190px "Tilt Neon"';x.fillStyle=A;x.fillText(a,360,140);x.fillStyle=B;x.fillText(b,664,140);x.fillStyle='#a49dcb';x.font='120px "Tilt Neon"';x.fillText('–',512,130);x.font='600 60px "Barlow Semi Condensed"';x.fillStyle=A;x.fillText(meName,130,110);x.fillStyle=B;x.fillText(name,894,110);
    x.fillStyle='#ffd9a0';x.font='600 34px "Barlow Semi Condensed"';x.fillText('SERVE',sv>0?130:894,172);this.ct.needsUpdate=true;}
  update(dt,m,opt){
    const b=m.ball,e=opt.err||{x:0,y:0,z:0},bx=b.x+e.x,by=b.y+e.y,bz=b.z+e.z;this.ball.position.set(bx,by,bz);
    const on=Math.abs(bx)<HW&&Math.abs(bz)<HL&&by>0;this.sh.visible=on;this.sh.position.set(bx,.003,bz);const k=1+by*.7;this.sh.scale.set(k,k,1);this.sh.material.opacity=Math.max(.25,1-by*.6);
    for(const p of[1,-1]){const q=m.bat[p],o=this.bat[p];o.position.set(q.x,q.y,q.z);const tl=q.tilt||0;o.rotation.set((q.lift||0)*-.5,0,-tl*.6-q.x*.12*p);}
    for(const r of this.mk){r.material.opacity*=Math.exp(-dt*3.2);r.scale.multiplyScalar(1+dt*1.6);}
    this.ring.visible=!!opt.ring;if(opt.ring){this.ring.position.set(opt.ring.x,opt.ring.y,opt.ring.z);const s=Math.min(1.9,1+Math.max(0,opt.ring.d||0)*1.4);this.ring.scale.setScalar(s);this.ring.material.opacity=.25+.55/s;}
    if(dt>0){this.tr.unshift([bx,by,bz]);if(this.tr.length>this.N)this.tr.pop();}if(m.st!=='rally')this.tr.length=Math.min(this.tr.length,1);
    const P=this.tg.attributes.position.array,C=this.tg.attributes.color.array,n=this.tr.length;for(let i=0;i<this.N;i++){const a=this.tr[Math.min(i,n-1)]||[0,0,0],f=1-i/(this.N-1),w=R*.85*f,v=i<n?f*f*.55:0;P.set([a[0]-w,a[1],a[2],a[0]+w,a[1],a[2]],i*6);C.set([this.tc.r*v,this.tc.g*v,this.tc.b*v,this.tc.r*v,this.tc.g*v,this.tc.b*v],i*6);}this.tg.attributes.position.needsUpdate=this.tg.attributes.color.needsUpdate=true;
  }
}
