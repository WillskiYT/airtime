import * as T from 'three';
import {RB,RO,T0,T1,D0,D1,RIM,ORDER} from './darts.js';
export const LOOK=-.25, HALF=.82;
export const BY=1.38, BZ=-7.86, OCHE=2.37/.6;
const glow=(c,k=1)=>new T.MeshBasicMaterial({color:c.clone().multiplyScalar(k)});
export class DartScene{
  constructor(s,ME,FOE){
    this.c={1:ME,[-1]:FOE};const g=this.g=new T.Group();g.position.set(0,BY,BZ);s.add(g);
    const S=1024,k=S/2/RIM,c=document.createElement('canvas');c.width=c.height=S;const x=c.getContext('2d');const paint=this.paint=()=>{x.setTransform(1,0,0,1,S/2,S/2);
    x.fillStyle='#0b0916';x.beginPath();x.arc(0,0,S/2,0,7);x.fill();
    const A=Math.PI/10,seg=(r0,r1,i,col)=>{const a=-Math.PI/2+(i-.5)*A;x.beginPath();x.arc(0,0,r1*k,a,a+A);x.arc(0,0,r0*k,a+A,a,true);x.closePath();x.fillStyle=col;x.fill();};
    for(let i=0;i<20;i++){const e=i%2===0;seg(RO,D0,i,e?'#1c1833':'#cfc6b0');seg(T0,T1,i,e?'#e0244f':'#79b512');seg(D0,D1,i,e?'#e0244f':'#79b512');}
    x.strokeStyle='#9a97b5';x.lineWidth=2;for(let i=0;i<20;i++){const a=-Math.PI/2+(i-.5)*A;x.beginPath();x.moveTo(Math.cos(a)*RO*k,Math.sin(a)*RO*k);x.lineTo(Math.cos(a)*D1*k,Math.sin(a)*D1*k);x.stroke();}
    for(const r of[T0,T1,D0,D1]){x.beginPath();x.arc(0,0,r*k,0,7);x.stroke();}
    x.fillStyle='#79b512';x.beginPath();x.arc(0,0,RO*k,0,7);x.fill();x.stroke();x.fillStyle='#e0244f';x.beginPath();x.arc(0,0,RB*k,0,7);x.fill();x.stroke();
    x.fillStyle='#f2eeff';x.font='600 66px "Barlow Semi Condensed"';x.textAlign='center';x.textBaseline='middle';ORDER.forEach((n,i)=>{const a=-Math.PI/2+i*A,r=(D1+RIM)/2*k;x.fillText(n,Math.cos(a)*r,Math.sin(a)*r+3);});if(this.bt)this.bt.needsUpdate=true;};paint();
    const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=16;this.bt=t;
    const add=(geo,m,z)=>{const o=new T.Mesh(geo,m);o.position.z=z;g.add(o);return o;};
    // real bricks, each set at its own depth, so the raking light throws true shadows into the mortar
    let sd=9;const R=()=>(sd=sd*16807%2147483647)/2147483647;
    const tex=(fn)=>{const c=document.createElement('canvas');c.width=256;c.height=96;fn(c.getContext('2d'));const t=new T.CanvasTexture(c);t.anisotropy=8;return t;};
    const pits=[];for(let i=0;i<240;i++)pits.push([R()*256,R()*96,.6+R()*R()*5,R()]);
    const face=tex(x=>{x.fillStyle='#d8d8d8';x.fillRect(0,0,256,96);for(const[a,b,r,k]of pits){x.fillStyle=k>.45?`rgba(60,40,50,${.12+k*.25})`:`rgba(255,255,255,.3)`;x.beginPath();x.ellipse(a,b,r*1.4,r,k*3,0,7);x.fill();}});face.colorSpace=T.SRGBColorSpace;
    const bump=tex(x=>{x.fillStyle='#bbb';x.fillRect(0,0,256,96);for(const[a,b,r,k]of pits){x.fillStyle=k>.45?`rgba(0,0,0,${.25+k*.5})`:'rgba(255,255,255,.4)';x.beginPath();x.ellipse(a,b,r*1.4,r,k*3,0,7);x.fill();}x.strokeStyle='#555';x.lineWidth=5;x.strokeRect(1,1,254,94);});
    const bw=.36,bh=.12,mt=.024,cols=38,rows=44,n=cols*rows,im=new T.InstancedMesh(new T.BoxGeometry(bw-mt,bh-mt,.12),new T.MeshStandardMaterial({map:face,bumpMap:bump,bumpScale:1.3,roughness:.88}),n),M4=new T.Matrix4(),q=new T.Quaternion(),eu=new T.Euler(),col=new T.Color();
    for(let j=0,i=0;j<rows;j++)for(let k=0;k<cols;k++,i++){const px=(k-cols/2+(j%2?.5:0)+.25)*bw,py=(j-24)*bh+.03,out=R()<.14?R()*.014:-R()*.005;
      eu.set((R()-.5)*.035,(R()-.5)*.03,(R()-.5)*.012);M4.compose(new T.Vector3(px,py,-.078+out),q.setFromEuler(eu),new T.Vector3(1,1,1));im.setMatrixAt(i,M4);
      col.setHSL((.985+R()*.045)%1,.34+R()*.16,R()<.12?.09+R()*.03:.14+R()*.08);im.setColorAt(i,col);}
    im.castShadow=im.receiveShadow=true;im.frustumCulled=false;g.add(im);
    const grit=document.createElement('canvas');grit.width=grit.height=256;const gx=grit.getContext('2d');gx.fillStyle='#b9b3a8';gx.fillRect(0,0,256,256);for(let i=0;i<5200;i++){gx.fillStyle=R()<.5?`rgba(70,62,66,${R()*.5})`:`rgba(255,250,238,${R()*.45})`;gx.fillRect(R()*256,R()*256,1+R()*2,1+R()*2);}
    const gt=new T.CanvasTexture(grit);gt.wrapS=gt.wrapT=T.RepeatWrapping;gt.repeat.set(28,11.2);gt.anisotropy=8;gt.colorSpace=T.SRGBColorSpace;const gb=gt.clone();gb.colorSpace=T.NoColorSpace;
    const mortar=add(new T.PlaneGeometry(14,5.6),new T.MeshStandardMaterial({color:'#fffaf0',map:gt,bumpMap:gb,bumpScale:1.5,roughness:1}),-.0295);mortar.receiveShadow=true;
    // neon: pink tubes on the left, blue on the right, each throwing its own shadows
    const PK=new T.Color('#ff1a80'),BL=new T.Color('#1a6dff'),clip=new T.MeshStandardMaterial({color:'#0d0a18',roughness:.4});
    const tube=(c)=>new T.MeshBasicMaterial({color:c.clone().multiplyScalar(1.7).add(new T.Color(.03,.03,.03)),fog:false});
    for(const[sx,c]of[[-1,PK],[1,BL]]){
      const sp=new T.SpotLight(c,15,5,.95,.75,1.7);sp.position.set(sx*.95,1.6,.62);sp.target.position.set(sx*.12,-.3,0);sp.castShadow=true;sp.shadow.mapSize.set(2048,2048);sp.shadow.camera.near=.2;sp.shadow.camera.far=5;sp.shadow.bias=-.0006;sp.shadow.normalBias=.004;sp.shadow.radius=2.5;g.add(sp,sp.target);
      const wash=new T.PointLight(c,.75,1.7,1.5);wash.position.set(sx*.5,-.05,.24);g.add(wash);
      const half=new T.Mesh(new T.TorusGeometry(.465,.011,12,72,Math.PI-.08),tube(c));half.rotation.z=(sx>0?-Math.PI/2:Math.PI/2)+.04;half.position.z=.09;half.castShadow=true;g.add(half);
      for(const[y,l]of[[.5,.62],[-.5,.62]]){const t=new T.Mesh(new T.CapsuleGeometry(.011,l,6,12),tube(c));t.rotation.z=Math.PI/2;t.position.set(sx*.9,y,.07);t.castShadow=false;g.add(t);
        for(const e of[-1,1]){const k=new T.Mesh(new T.BoxGeometry(.035,.045,.08),clip);k.position.set(sx*.9+e*(l/2+.01),y,.04);k.castShadow=true;g.add(k);}}
    }
    const l2=new T.PointLight('#dfe4ff',1.2,1.8,1.4);l2.position.set(.3,.5,OCHE-.9);g.add(l2);
    const side=add(new T.CylinderGeometry(RIM,RIM,.06,64,1,true),new T.MeshStandardMaterial({color:'#0b0916'}),.03);side.rotation.x=Math.PI/2;side.castShadow=true;
    add(new T.CircleGeometry(RIM,96),new T.MeshStandardMaterial({map:t,emissiveMap:t,emissive:'#ffffff',emissiveIntensity:.72,color:'#5a5a62',roughness:.9,fog:false}),.06).receiveShadow=true;
    this.hl=add(new T.RingGeometry(0,.01,4),new T.MeshBasicMaterial({color:'#fff',transparent:true,opacity:0,blending:T.AdditiveBlending,depthWrite:false}),.063);
    this.held={1:this.mk(1),[-1]:this.mk(-1)};this.stuck=[];for(const p of[1,-1])s.add(this.held[p]);this.s=s;
    // scoreboards either side
    this.pan={};for(const p of[1,-1]){const cv=document.createElement('canvas');cv.width=512;cv.height=600;const tx=new T.CanvasTexture(cv);tx.colorSpace=T.SRGBColorSpace;const m=new T.Mesh(new T.PlaneGeometry(.66,.773),new T.MeshBasicMaterial({map:tx,fog:false}));m.position.set(-p*.9,0,.03);const bx=new T.Mesh(new T.BoxGeometry(.7,.813,.05),new T.MeshStandardMaterial({color:'#17122e',roughness:.5}));bx.position.set(-p*.9,0,.052);bx.castShadow=bx.receiveShadow=true;g.add(bx);m.position.z=.079;g.add(m);this.pan[p]={cv,tx,key:''};}
    // timber bar top along the bottom, only there while darts is on
    const pl=document.createElement('canvas');pl.width=1024;pl.height=512;const w=pl.getContext('2d');for(let i=0;i<9;i++){w.fillStyle=['#a8713f','#9a6536','#b57c48','#93602f'][i*7%4];w.fillRect(i*114,0,112,512);w.fillStyle='#4a2c14';w.fillRect(i*114+112,0,2,512);w.globalAlpha=.16;w.fillStyle='#3b2210';for(let j=0;j<14;j++)w.fillRect(i*114+6+j*7.6,(j*97+i*53)%380,1.6,60+(j*41+i*23)%190);w.globalAlpha=1;}
    const pt=new T.CanvasTexture(pl);pt.colorSpace=T.SRGBColorSpace;pt.anisotropy=8;this.bar=new T.Group();
    const top=new T.Mesh(new T.PlaneGeometry(4.4,3),new T.MeshStandardMaterial({map:pt,roughness:.42}));top.rotation.x=-Math.PI/2;top.position.set(0,-.9,1.5);top.receiveShadow=true;
    const lip=new T.Mesh(new T.BoxGeometry(4.4,.05,.05),new T.MeshStandardMaterial({color:'#1a1220',roughness:.5}));lip.position.set(0,-.88,.03);
    const wm=new T.PointLight('#ffb070',.9,2.6,1.4);wm.position.set(0,-.35,1.5);this.warm=wm;g.add(wm);this.bar.add(top,lip);g.add(this.bar);
  }
  mk(p){const g=new T.Group(),col=this.c[p],st=new T.MeshStandardMaterial({color:'#c9cbe0',roughness:.25,metalness:.7,emissive:'#3a3c55',emissiveIntensity:.5});
    const cyl=(r0,r1,l,z,m)=>{const o=new T.Mesh(new T.CylinderGeometry(r0,r1,l,14),m);o.rotation.x=Math.PI/2;o.position.z=z+l/2;g.add(o);};
    const rub=new T.MeshStandardMaterial({color:col.clone().multiplyScalar(.6),emissive:col,emissiveIntensity:.22,roughness:.4});
    cyl(.0028,.0008,.05,-.014,st);cyl(.0125,.008,.05,.034,st);cyl(.0085,.0125,.012,.084,st);cyl(.0075,.0085,.1,.096,rub);
    const f=new T.Shape();f.moveTo(0,0);f.lineTo(.048,.035);f.quadraticCurveTo(.056,.07,.046,.1);f.lineTo(0,.088);const fg=new T.ShapeGeometry(f);
    for(let i=0;i<4;i++){const fm=new T.MeshBasicMaterial({color:col.clone().multiplyScalar(i%2?.62:.85),side:T.DoubleSide,fog:false});const o=new T.Mesh(fg,fm);const h=new T.Group();o.rotation.x=Math.PI/2;h.add(o);h.rotation.z=i*Math.PI/2+Math.PI/4;h.position.z=.15;g.add(h);}
    g.visible=false;return g;}
  stick(p,x,y){const d=this.held[p].clone();d.scale.setScalar(1);d.visible=true;d.traverse(o=>{o.castShadow=true});this.s.add(d);this.stuck.push(d);return d;}
  clear(){this.stuck.forEach(d=>this.s.remove(d));this.stuck=[];}
  rest(d,x,y){d.position.set(x,BY+y,BZ+.055);d.rotation.set(-.1-Math.abs(Math.sin(x*91))*.12,Math.sin(y*77)*.12,0);}
  flash(h){if(!h.s)return;this.hl.geometry.dispose();const a=Math.PI/10;this.hl.geometry=h.n===25?new T.RingGeometry(h.m===2?0:RB,h.m===2?RB:RO,40):new T.RingGeometry(h.ring[0],h.ring[1],20,1,Math.PI/2-(h.i+.5)*a,a);this.hl.material.opacity=.95;}
  panel(p,name,g,on,face){const P=this.pan[p],key=[name,g.rem[p],on,g.turn===p?g.darts.map(d=>d.short).join():'',g.thrown[p],g.start,face].join('|');if(key===P.key)return;P.key=key;
    const x=P.cv.getContext('2d'),col='#'+this.c[p].getHexString();x.fillStyle='#070512';x.fillRect(0,0,512,600);x.globalAlpha=on?1:.42;x.strokeStyle=col;x.lineWidth=on?10:5;x.strokeRect(10,10,492,580);
    x.textAlign='center';x.textBaseline='middle';x.fillStyle=col;x.font='600 62px "Barlow Semi Condensed","Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji"';x.fillText(name+' '+face,256,76,440);x.font='210px "Tilt Neon"';x.fillText(g.rem[p],256,235,440);
    const n=g.thrown[p];x.fillStyle='#a49dcb';x.font='500 42px "Barlow Semi Condensed"';x.fillText(n-(g.turn===p&&!g.winner?g.darts.length:0)>0?`Average ${((g.start-(g.turn===p&&!g.winner?g.from:g.rem[p]))/Math.max(1,n-(g.turn===p&&!g.winner?g.darts.length:0))*3).toFixed(0)}`:g.dbl?'Double to finish':'Finish on zero',256,372,450);
    for(let i=0;i<3;i++){const d=g.turn===p?g.darts[i]:null;x.strokeStyle='#4a4180';x.lineWidth=4;x.strokeRect(46+i*145,430,130,110);x.fillStyle='#f2eeff';x.font='600 56px "Barlow Semi Condensed"';if(d)x.fillText(d.short,111+i*145,488,116);}
    x.globalAlpha=1;P.tx.needsUpdate=true;}
  update(dt){this.hl.material.opacity*=Math.exp(-dt*2.2);}
}
