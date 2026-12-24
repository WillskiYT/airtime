import * as T from 'three';
import {EffectComposer} from 'three/addons/postprocessing/EffectComposer.js';
import {RenderPass} from 'three/addons/postprocessing/RenderPass.js';
import {UnrealBloomPass} from 'three/addons/postprocessing/UnrealBloomPass.js';
import {OutputPass} from 'three/addons/postprocessing/OutputPass.js';
import {Arcade} from './arcade.js';
import {TTScene,ZT} from './ttscene.js';
import {PoolScene,Z0} from './poolscene.js';
import {DartScene,BY,BZ,OCHE,LOOK,HALF} from './dartscene.js';
import {W,L,CR,G,PR,MR} from './physics.js';
export const ME=new T.Color('#b8ff1f'), FOE=new T.Color('#ff2e63'), LINE=new T.Color('#5a7bff'), HOT=new T.Color('#ffd9a0');
const ph=.045, slot=.075, railH=.15, railW=.16;
const rr=(w,h,r,C=T.Shape)=>{const s=new C();s.moveTo(-w+r,-h);s.lineTo(w-r,-h);s.absarc(w-r,-h+r,r,-Math.PI/2,0);s.lineTo(w,h-r);s.absarc(w-r,h-r,r,0,Math.PI/2);s.lineTo(-w+r,h);s.absarc(-w+r,h-r,r,Math.PI/2,Math.PI);s.lineTo(-w,-h+r);s.absarc(-w+r,-h+r,r,Math.PI,Math.PI*1.5);return s;};
const glow=(c,k=1)=>new T.MeshBasicMaterial({color:c.clone().multiplyScalar(k)});
const cv=(w,h,f)=>{const c=document.createElement('canvas');c.width=w;c.height=h;f(c.getContext('2d'),w,h);const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=8;return t;};

export class Stage{
  constructor(canvas){
    const r=this.r=new T.WebGLRenderer({canvas,antialias:false,powerPreference:'high-performance'});
    r.shadowMap.enabled=true;r.shadowMap.type=T.PCFSoftShadowMap;r.shadowMap.autoUpdate=false;r.shadowMap.needsUpdate=true;r.toneMapping=T.ACESFilmicToneMapping;r.toneMappingExposure=1.15;
    const s=this.s=new T.Scene();s.background=new T.Color('#05040c');s.fog=new T.Fog('#05040c',7,17);
    this.cam=new T.PerspectiveCamera(48,1,.1,40);
    this.shake=0;this.flash=0;this.calm=matchMedia('(prefers-reduced-motion: reduce)').matches;this.time=0;this.ripI=0;
    this.room();this.table();this.pieces();this.fx();this.board();this.d=new DartScene(s,ME,FOE);this.pool=new PoolScene(s);this.tt=new TTScene(s,ME,FOE);this.dm=0;
    this.comp=new EffectComposer(r,new T.WebGLRenderTarget(4,4,{type:T.HalfFloatType,samples:4}));
    this.comp.addPass(new RenderPass(s,this.cam));this.bloom=new UnrealBloomPass(new T.Vector2(4,4),.55,.55,.82);this.comp.addPass(this.bloom);this.comp.addPass(new OutputPass());
    this.pr=Math.min(devicePixelRatio||1,2);this.size();addEventListener('resize',()=>this.size());
  }
  size(){const w=innerWidth,h=innerHeight;this.r.setPixelRatio(this.pr);this.r.setSize(w,h,false);this.comp.setPixelRatio(this.pr);this.comp.setSize(w,h);
    this.cam.aspect=w/h;this.cam.fov=w/h>1.45?48:2*Math.atan(Math.tan(24*Math.PI/180)*1.45/(w/h))*180/Math.PI;this.cam.updateProjectionMatrix();}
  room(){
    const s=this.s; s.add(new T.HemisphereLight('#6a6cff','#1a0b20',.55));
    const k=this.key=new T.SpotLight('#dfe4ff',26,9,.75,.7,1.6);k.position.set(0,4.6,.6);k.target.position.set(0,0,0);s.add(k,k.target);
    this.lm=new T.PointLight(ME,3.2,5,1.8);this.lm.position.set(0,1,2.9);this.lf=new T.PointLight(FOE,4,6,1.8);this.lf.position.set(0,1,-2.9);s.add(this.lm,this.lf);
    // 90s arcade carpet
    let sd=5;const R=()=>(sd=sd*16807%2147483647)/2147483647;
    const carpet=cv(1024,1024,(g,w)=>{g.fillStyle='#0a0718';g.fillRect(0,0,w,w);const cs=['#b8ff1f','#ff2e63','#5a7bff','#ff9d2e','#b04dff'];
      for(let i=0;i<120;i++){const x=R()*w,y=R()*w,c=cs[i%5];for(const ox of[-w,0,w])for(const oy of[-w,0,w]){g.save();g.translate(x+ox,y+oy);g.rotate(i*2.4);g.strokeStyle=g.fillStyle=c;g.lineWidth=7;g.lineCap=g.lineJoin='round';g.beginPath();
        if(i%4==0){g.moveTo(-40,0);g.bezierCurveTo(-20,-40,0,40,20,0);g.bezierCurveTo(30,-20,40,-10,48,6);g.stroke();}
        else if(i%4==1){g.moveTo(-18,14);g.lineTo(18,14);g.lineTo(0,-18);g.closePath();g.stroke();}
        else if(i%4==2){g.arc(0,0,15,0,7);g.stroke();}
        else{g.moveTo(-26,-8);g.lineTo(-10,8);g.lineTo(6,-8);g.lineTo(22,8);g.stroke();}g.restore();}}});
    carpet.wrapS=carpet.wrapT=T.RepeatWrapping;carpet.repeat.set(5,7.5);
    const fl=new T.Mesh(new T.PlaneGeometry(26,39),new T.MeshStandardMaterial({map:carpet,emissiveMap:carpet,emissive:'#ffffff',emissiveIntensity:.07,color:'#8a86b8',roughness:.95}));fl.rotation.x=-Math.PI/2;fl.position.set(0,-1.5,6.5);s.add(fl);
    const wall=new T.MeshStandardMaterial({color:'#15102c',roughness:.9});
    const bw=new T.Mesh(new T.PlaneGeometry(26,7),wall);bw.position.set(0,2,-8);s.add(bw);
    // cabinets
    const spots=[],mix=[0,1,2,4,3,5,7,6,2,0,6,4,1,7,5,3,0,2,4,6];for(let i=0;i<16;i++){spots.push([-5.6,-6+i*1.55,0,mix[i%20],i===7],[5.6,-6+i*1.55,Math.PI,mix[(10+i)%20]]);}
    [[-4.75,5],[-3.2,3],[2.95,1],[4.5,7]].forEach(([x,g])=>spots.push([x,-7.9,-Math.PI/2,g]));
    this.arc=new Arcade(s,spots);
    // ceiling tubes
    [-3.2,3.2].forEach((x,i)=>{const t=new T.Mesh(new T.CylinderGeometry(.03,.03,11,8),glow(i?new T.Color('#b04dff'):LINE,1.3));t.rotation.x=Math.PI/2;t.position.set(x,3.6,-2.5);s.add(t);});
    this.sign=new T.Mesh(new T.PlaneGeometry(6,1.5),new T.MeshBasicMaterial({transparent:true,blending:T.AdditiveBlending,depthWrite:false,fog:false}));this.sign.position.set(0,3.35,-7.74);s.add(this.sign);
  }
  drawSign(){this.sign.material.map=cv(1024,256,(g)=>{g.font='170px "Tilt Neon"';g.textAlign='center';g.textBaseline='middle';g.fillStyle='#ff9d2e';g.shadowColor='#ff6a00';g.shadowBlur=26;g.fillText('AIRTIME',512,138);});this.sign.material.needsUpdate=true;}
  table(){
    const s=this.s,t=new T.Group();s.add(t);
    const dark=new T.MeshStandardMaterial({color:'#17122e',roughness:.32,metalness:.35}), trim=new T.MeshStandardMaterial({color:'#221a45',roughness:.22,metalness:.55});
    this.rip=Array.from({length:8},()=>new T.Vector4(0,0,-9,0));this.ripC=Array.from({length:8},()=>new T.Color(0,0,0));
    this.sm=new T.ShaderMaterial({transparent:true,uniforms:{puck:{value:new T.Vector3()},ma:{value:new T.Vector2()},mb:{value:new T.Vector2()},t:{value:0},rip:{value:this.rip},ripC:{value:this.ripC},cm:{value:ME},cf:{value:FOE},cl:{value:LINE},fl:{value:new T.Vector3()}},
      vertexShader:'varying vec2 p;void main(){p=vec2(position.x,-position.y);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader:`varying vec2 p;uniform vec3 puck;uniform vec2 ma,mb;uniform float t;uniform vec4 rip[8];uniform vec3 ripC[8];uniform vec3 cm,cf,cl,fl;
      float ln(float d,float w){float a=fwidth(d);return 1.-smoothstep(w-a,w+a,abs(d));}
      void main(){
        vec3 side=mix(cf,cm,smoothstep(-.15,.15,p.y));
        vec3 c=vec3(.016,.014,.045)+side*.012*smoothstep(.2,2.,abs(p.y));
        vec2 g=fract(p/.0833+.5)-.5;float gd=length(g)*.0833,aa=fwidth(gd);float hole=(1.-smoothstep(.0085-aa,.0085+aa,gd))*clamp(.012/max(aa,.0001),0.,1.);
        float pd=length(p-puck.xy);vec3 lit=vec3(.10,.11,.22);lit+=vec3(1.5,1.1,.7)*exp(-pd*pd*9.)*puck.z;
        lit+=cm*.9*exp(-dot(p-ma,p-ma)*14.)+cf*.9*exp(-dot(p-mb,p-mb)*14.);
        vec3 ring=vec3(0.);for(int i=0;i<8;i++){float a=t-rip[i].z;if(a<0.||a>1.4)continue;float d=length(p-rip[i].xy)-a*2.6;float k=exp(-d*d*70.)*rip[i].w*(1.-a/1.4);ring+=ripC[i]*k;}
        lit+=ring*4.;c+=ring*.10;c+=hole*lit;
        float l=ln(p.y,.011);l=max(l,ln(length(p)-.38,.009));l=max(l,1.-smoothstep(.03,.036,length(p)));
        c+=cl*l*.95;
        float cr=ln(length(p-vec2(0.,2.))-.72,.008);float cr2=ln(length(p-vec2(0.,-2.))-.72,.008);c+=cm*cr*.7+cf*cr2*.7;
        c+=vec3(1.,.75,.45)*.05*exp(-pd*pd*16.)*puck.z;
        float sh=1.-.75*exp(-pow(length(p-ma)/.155,6.))-.75*exp(-pow(length(p-mb)/.155,6.));c*=clamp(sh,.1,1.);
        c+=fl*.10*(.4+hole*6.);
        gl_FragColor=vec4(c,.86);}`});
    const sg=new T.ShapeGeometry(rr(W,L,CR),24);const surf=new T.Mesh(sg,this.sm);surf.rotation.x=-Math.PI/2;surf.renderOrder=1;t.add(surf);
    // body under the glass
    const bs=new T.Mesh(new T.ExtrudeGeometry(rr(W+railW,L+railW,CR+railW),{depth:.42,bevelEnabled:false,curveSegments:16}),dark);bs.rotation.x=-Math.PI/2;bs.position.y=-.82;t.add(bs);
    const ringS=rr(W+railW,L+railW,CR+railW);ringS.holes.push(rr(W,L,CR,T.Path));
    const skirt=new T.Mesh(new T.ExtrudeGeometry(ringS,{depth:.4,bevelEnabled:false,curveSegments:16}),dark);skirt.rotation.x=-Math.PI/2;skirt.position.y=-.401;t.add(skirt);
    // lower rail: two halves with the goal gap between; upper rail runs over the top
    for(const sx of[1,-1]){const h=new T.Shape(),o=railW;const P=(x,y)=>[x*sx,y];h.moveTo(...P(G,-L));h.lineTo(...P(W-CR,-L));
      const arc=(r,a0,a1,cy)=>{for(let i=0;i<=12;i++){const a=a0+(a1-a0)*i/12;h.lineTo(...P(W-CR+Math.cos(a)*r,cy+Math.sin(a)*r));}};
      arc(CR,-Math.PI/2,0,-L+CR);arc(CR,0,Math.PI/2,L-CR);h.lineTo(...P(G,L));h.lineTo(...P(G,L+o));arc(CR+o,Math.PI/2,0,L-CR);arc(CR+o,0,-Math.PI/2,-L+CR);h.lineTo(...P(G,-L-o));
      const m=new T.Mesh(new T.ExtrudeGeometry(h,{depth:slot,bevelEnabled:false}),trim);m.rotation.x=-Math.PI/2;t.add(m);}
    const up=new T.Mesh(new T.ExtrudeGeometry(ringS,{depth:railH-slot-.012,bevelEnabled:true,bevelSize:.012,bevelThickness:.012,bevelOffset:-.012,bevelSegments:3,curveSegments:16}),trim);up.rotation.x=-Math.PI/2;up.position.y=slot;t.add(up);
    // neon tubes, split at the centre line
    const half=(sg,w,l,r,y,rad)=>{const pts=[new T.Vector3(w,y,0)];for(let i=0;i<=10;i++){const a=i/10*Math.PI/2;pts.push(new T.Vector3(w-r+Math.cos(a)*r,y,sg*(l-r+Math.sin(a)*r)));}for(let i=0;i<=10;i++){const a=Math.PI/2+i/10*Math.PI/2;pts.push(new T.Vector3(-w+r+Math.cos(a)*r,y,sg*(l-r+Math.sin(a)*r)));}pts.push(new T.Vector3(-w,y,0));
      const c=new T.CurvePath();for(let i=1;i<pts.length;i++)c.add(new T.LineCurve3(pts[i-1],pts[i]));return new T.TubeGeometry(c,260,rad,6);};
    this.mm=glow(ME,1.25);this.mf=glow(FOE,1.5);
    for(const [sg,m] of[[1,this.mm],[-1,this.mf]]){
      t.add(new T.Mesh(half(sg,W+.03,L+.03,CR+.03,railH+.006,.011),m));
      t.add(new T.Mesh(half(sg,W+railW+.004,L+railW+.004,CR+railW,-.36,.016),m));
      const refl=new T.Mesh(half(sg,W+.012,L+.012,CR+.012,-railH*.6,.012),new T.MeshBasicMaterial({color:m.color.clone().multiplyScalar(.7)}));t.add(refl);
      const mouth=new T.Mesh(new T.PlaneGeometry(G*2,.012),m);mouth.position.set(0,slot+.004,sg*(L-.002));if(sg>0)mouth.rotation.y=Math.PI;t.add(mouth);
      const pit=new T.Mesh(new T.PlaneGeometry(G*2,railW+.02),new T.MeshBasicMaterial({color:'#020106'}));pit.rotation.x=-Math.PI/2;pit.position.set(0,.002,sg*(L+railW/2+.01));t.add(pit);
      const back=new T.Mesh(new T.PlaneGeometry(G*2,slot),new T.MeshBasicMaterial({color:m.color.clone().multiplyScalar(.12)}));back.position.set(0,slot/2,sg*(L+railW));if(sg>0)back.rotation.y=Math.PI;t.add(back);
    }
    const leg=new T.BoxGeometry(.24,.75,.24);for(const x of[-.8,.8])for(const z of[-1.6,1.6]){const l=new T.Mesh(leg,dark);l.position.set(x,-1.15,z);t.add(l);}
    // soft underglow on the carpet
    const ug=cv(128,256,(g,w,h)=>{const G2=(y,c)=>{const q=g.createRadialGradient(64,y,4,64,y,64);q.addColorStop(0,c);q.addColorStop(1,'#0000');g.fillStyle=q;g.fillRect(0,0,w,h);};G2(68,'#ff2e6388');G2(188,'#b8ff1f66');});
    const u=new T.Mesh(new T.PlaneGeometry(4.6,8),new T.MeshBasicMaterial({map:ug,transparent:true,blending:T.AdditiveBlending,depthWrite:false}));u.rotation.x=-Math.PI/2;u.position.y=-1.49;t.add(u);
  }
  mkMallet(c){
    const g=new T.Group(),p=[[0,.0],[MR-.012,0],[MR,.012],[MR,.05],[MR-.014,.064],[.075,.058],[.05,.07],[.046,.13],[.056,.16],[.05,.185],[.03,.198],[0,.2]].map(a=>new T.Vector2(...a));
    g.add(new T.Mesh(new T.LatheGeometry(p,48),new T.MeshStandardMaterial({color:c.clone().multiplyScalar(.62),emissive:c,emissiveIntensity:.1,roughness:.28,metalness:.05})));
    const r=new T.Mesh(new T.TorusGeometry(MR-.022,.007,8,56),glow(c,1.5));r.rotation.x=Math.PI/2;r.position.y=.064;g.add(r);return g;}
  pieces(){
    this.ma=this.mkMallet(ME);this.mb=this.mkMallet(FOE);
    const p=this.puck=new T.Group();const top=cv(256,256,(g)=>{g.fillStyle='#20140c';g.fillRect(0,0,256,256);g.translate(128,128);g.strokeStyle='#ffb45e';g.lineWidth=9;for(let i=0;i<3;i++){g.rotate(Math.PI*2/3);g.beginPath();g.arc(0,0,66,.25,1.75);g.stroke();}g.fillStyle='#fff1dc';g.beginPath();g.arc(0,0,20,0,7);g.fill();});
    const b=new T.Mesh(new T.CylinderGeometry(PR,PR,ph,48),[new T.MeshStandardMaterial({color:'#ffb066',emissive:'#ff8a2a',emissiveIntensity:.5,roughness:.3}),new T.MeshBasicMaterial({map:top}),new T.MeshBasicMaterial({color:'#20140c'})]);b.position.y=ph/2+.004;p.add(b);
    const r=new T.Mesh(new T.TorusGeometry(PR-.006,.007,8,56),glow(HOT,1.7));r.rotation.x=Math.PI/2;r.position.y=ph+.004;p.add(r);
    // mirrored copies sit under the glass as reflections
    this.refl=new T.Group();this.refl.scale.y=-1;this.rs=[this.ma,this.mb,this.puck].map(o=>{const c=o.clone();this.refl.add(c);return c;});
    this.s.add(this.ma,this.mb,p,this.refl);
  }
  fx(){
    const N=this.TN=26;this.trail=[];const g=this.tg=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(new Float32Array(N*6),3));g.setAttribute('color',new T.BufferAttribute(new Float32Array(N*6),3));
    const ix=[];for(let i=0;i<N-1;i++){const a=i*2;ix.push(a,a+1,a+2,a+1,a+3,a+2);}g.setIndex(ix);
    const tm=new T.Mesh(g,new T.MeshBasicMaterial({vertexColors:true,transparent:true,blending:T.AdditiveBlending,depthWrite:false,side:T.DoubleSide}));tm.frustumCulled=false;tm.renderOrder=3;this.s.add(tm);
    const M=this.SN=260;this.sp=Array.from({length:M},()=>({l:0,x:0,y:-9,z:0,vx:0,vy:0,vz:0,c:HOT,d:1}));this.si=0;const sg=this.sg=new T.BufferGeometry();
    sg.setAttribute('position',new T.BufferAttribute(new Float32Array(M*6),3));sg.setAttribute('color',new T.BufferAttribute(new Float32Array(M*6),3));
    const sm=new T.LineSegments(sg,new T.LineBasicMaterial({vertexColors:true,transparent:true,blending:T.AdditiveBlending,depthWrite:false}));sm.frustumCulled=false;sm.renderOrder=4;this.s.add(sm);
  }
  sparks(x,z,n,sp,c,up=1){for(let i=0;i<n;i++){const p=this.sp[this.si=(this.si+1)%this.SN],a=Math.random()*6.283,v=sp*(.3+Math.random());p.x=x;p.y=.05;p.z=z;p.vx=Math.cos(a)*v;p.vz=Math.sin(a)*v;p.vy=(.4+Math.random()*1.4)*up;p.d=p.l=.25+Math.random()*.4;p.c=c;}}
  ripple(x,z,k,c){const i=this.ripI=(this.ripI+1)%8;this.rip[i].set(x,z,this.time,k);this.ripC[i].copy(c);}
  board(){
    const g=new T.Group(),post=new T.MeshStandardMaterial({color:'#221a45',roughness:.25,metalness:.6});
    for(const x of[-1.02,1.02]){const p=new T.Mesh(new T.CylinderGeometry(.03,.03,.92,12),post);p.position.set(x,.5,-L-.09);g.add(p);}
    const b=new T.Mesh(new T.BoxGeometry(2.3,.56,.12),post);b.position.set(0,1.02,-L-.09);g.add(b);
    this.bc=document.createElement('canvas');this.bc.width=1024;this.bc.height=240;this.bt=new T.CanvasTexture(this.bc);this.bt.colorSpace=T.SRGBColorSpace;this.bt.anisotropy=8;
    const f=new T.Mesh(new T.PlaneGeometry(2.2,.5),new T.MeshBasicMaterial({map:this.bt,color:new T.Color(1.25,1.25,1.25)}));f.position.set(0,1.02,-L-.028);g.add(f);this.s.add(g);this.setBoard(0,0,'');
  }
  setBoard(me,foe,mid,foeName='CPU',meName='YOU'){
    const key=[me,foe,mid,foeName,meName].join();if(key===this.bk)return;this.bk=key;const g=this.bc.getContext('2d');g.fillStyle='#050310';g.fillRect(0,0,1024,240);
    const seg=[[1,1,1,0,1,1,1],[0,0,1,0,0,1,0],[1,0,1,1,1,0,1],[1,0,1,1,0,1,1],[0,1,1,1,0,1,0],[1,1,0,1,0,1,1],[1,1,0,1,1,1,1],[1,0,1,0,0,1,0],[1,1,1,1,1,1,1],[1,1,1,1,0,1,1]];
    const dig=(n,x,c)=>{const w=84,h=78,y=42,k=16;const S=[[x,y,x+w,y],[x,y,x,y+h],[x+w,y,x+w,y+h],[x,y+h,x+w,y+h],[x,y+h,x,y+2*h],[x+w,y+h,x+w,y+2*h],[x,y+2*h,x+w,y+2*h]];g.lineWidth=k;g.lineCap='round';
      S.forEach((q,i)=>{const on=seg[n][i],hz=q[1]===q[3],e=13;g.strokeStyle=on?c:c+'1c';g.beginPath();g.moveTo(q[0]+(hz?e:0),q[1]+(hz?0:e));g.lineTo(q[2]-(hz?e:0),q[3]-(hz?0:e));g.stroke();});};
    dig(Math.min(9,me),232,'#b8ff1f');dig(Math.min(9,foe),708,'#ff2e63');
    g.textBaseline='middle';g.font='600 46px "Barlow Semi Condensed"';g.textAlign='center';g.fillStyle='#b8ff1f';g.fillText(meName,118,120);g.fillStyle='#ff2e63';g.fillText(foeName,906,120,150);
    g.fillStyle='#ffd9a0';g.font=`${mid.length>2?52:100}px "Tilt Neon"`;g.fillText(mid,512,124,190);this.bt.needsUpdate=true;
  }
  goalFx(meScored){const c=meScored?ME:FOE;this.flash=1;this.fc=c;this.shake=.09;for(let i=0;i<4;i++)setTimeout(()=>this.ripple(0,meScored?-L:L,1.6,c),i*130);this.sparks(0,meScored?-L+.05:L-.05,90,2.6,c,1.6);}
  clearTrail(){this.trail.length=0;}
  frame(dt,g){
    this.time+=dt;this.arc.update(dt,this.calm);const u=this.sm.uniforms;u.t.value=this.time;u.puck.value.set(g.px,g.pz,g.py<-.05?0:1);u.ma.value.set(g.ax,g.az);u.mb.value.set(g.bx,g.bz);
    this.ma.position.set(g.ax,.004,g.az);this.mb.position.set(g.bx,.004,g.bz);this.puck.position.set(g.px,g.py,g.pz);this.puck.rotation.y=-g.pa;
    [this.ma,this.mb,this.puck].forEach((o,i)=>{this.rs[i].position.copy(o.position);this.rs[i].rotation.copy(o.rotation);});this.rs[2].visible=g.py>-.02;
    this.flash=Math.max(0,this.flash-dt*.9);const f=this.flash*(this.calm?.35:.6+.4*Math.sin(this.time*38));if(this.fc)u.fl.value.set(this.fc.r*f,this.fc.g*f,this.fc.b*f);
    this.lm.intensity=3.2+(this.fc===ME?f*14:0);this.lf.intensity=4+(this.fc===FOE?f*14:0);
    this.sign.material.opacity=(Math.sin(this.time*1.7)*Math.sin(this.time*7.3)>.93)?.35:1;
    // trail
    if(dt>0){this.trail.unshift([g.px,g.pz]);if(this.trail.length>this.TN)this.trail.pop();}
    const P=this.tg.attributes.position.array,C=this.tg.attributes.color.array,n=this.trail.length;const sp=Math.min(1,g.ps/7);
    for(let i=0;i<this.TN;i++){const a=this.trail[Math.min(i,n-1)]||[0,0],b=this.trail[Math.min(i+1,n-1)]||a,q=this.trail[Math.max(0,Math.min(i-1,n-1))]||a;let dx=q[0]-b[0],dz=q[1]-b[1];const d=Math.hypot(dx,dz)||1;dx/=d;dz/=d;const k=1-i/(this.TN-1),w=PR*.85*k;
      P.set([a[0]-dz*w,.012,a[1]+dx*w,a[0]+dz*w,.012,a[1]-dx*w],i*6);const e=k*k*sp*.7*(g.py<-.02?0:1);const cc=[e,e*.45*(.4+k*.6),e*.12];C.set([...cc,...cc],i*6);}
    this.tg.attributes.position.needsUpdate=this.tg.attributes.color.needsUpdate=true;
    const SP=this.sg.attributes.position.array,SC=this.sg.attributes.color.array;this.sp.forEach((p,i)=>{if(p.l>0){p.l-=dt;p.vy-=5*dt;p.x+=p.vx*dt;p.y+=p.vy*dt;p.z+=p.vz*dt;if(p.y<.01&&p.vy<0){p.y=.01;p.vy*=-.4;}const e=Math.max(0,p.l/p.d)*1.5;SP.set([p.x,p.y,p.z,p.x-p.vx*.025,p.y-p.vy*.025,p.z-p.vz*.025],i*6);SC.set([p.c.r*e,p.c.g*e,p.c.b*e,0,0,0],i*6);}else SC.fill(0,i*6,i*6+6);});
    this.sg.attributes.position.needsUpdate=this.sg.attributes.color.needsUpdate=true;
    // camera: eases between the attract orbit and the player's seat
    this.mix=(this.mix??0)+((g.menu?0:1)-(this.mix??0))*(1-Math.exp(-dt*2.6));const m=this.mix,a=Math.sin(this.time*.13)*.5+.62,wide=innerWidth>900?-.95:0;
    const ex=Math.sin(a)*4.3,ez=Math.cos(a)*4.3;const S=this.shake*=this.calm?0:Math.exp(-dt*6);
    this.cam.position.set(ex*(1-m)+g.ax*.16*m,1.75*(1-m)+2.62*m,ez*(1-m)+3.8*m);
    this.cam.position.x+=(Math.random()-.5)*S;this.cam.position.y+=(Math.random()-.5)*S;
    const off=wide*(1-m),D=this.dm+=((g.darts?1:0)-this.dm)*(1-Math.exp(-dt*4)),e=D*D*(3-2*D),A=innerWidth/innerHeight;
    const look=new T.Vector3(off*Math.cos(a)+g.ax*.05*m,.02*m,-off*Math.sin(a)+.06*m);
    if(D>.001){this.cam.position.lerp(new T.Vector3((Math.random()-.5)*S*.4,BY+.1,BZ+OCHE),e);look.lerp(new T.Vector3(0,BY+LOOK,BZ),e);}
    this.cam.lookAt(look);
    const fh=A>1.45?48:2*Math.atan(Math.tan(24*Math.PI/180)*1.45/A)*180/Math.PI,fd=2*Math.atan(Math.max(HALF,1.3/A)/OCHE)*180/Math.PI,fv=fh+(fd-fh)*e;
    const pz=g.tt?ZT:g.pool?Z0:0,far=g.pool||g.tt;if(pz!==this.pz){this.pz=pz;this.key.position.set(0,far?3.4:4.6,pz+(far?0:.6));this.key.target.position.set(0,0,pz);this.lm.position.set(far?1.5:0,1,far?pz:2.9);this.lf.position.set(far?-1.5:0,1,far?pz:-2.9);this.lm.color.set(far?'#3f7bff':ME);this.lf.color.set(far?'#ff2a8a':FOE);}
    if(g.tt){this.cam.position.copy(this.tt.pos);this.cam.lookAt(this.tt.look);}
    if(g.pool){this.cam.position.copy(this.pool.pos);if(this.pool.top)this.cam.up.set(-1,0,0);this.cam.lookAt(this.pool.look);this.cam.up.set(0,1,0);}
    if(Math.abs(fv-this.cam.fov)>.001){this.cam.fov=fv;this.cam.updateProjectionMatrix();}
    this.d.update(dt);this.d.bar.visible=!!g.darts;this.d.warm.intensity=g.darts?.9:0;if(g.darts||this.time<1)this.r.shadowMap.needsUpdate=true;
    if(this.noBloom){this.r.render(this.s,this.cam);}else this.comp.render(dt);
    this.adapt();
  }
  adapt(){const n=performance.now();if(this.ln&&!document.hidden){const d=n-this.ln;this.slow=d<100?0:(this.slow||0)+1;if(d<100||this.slow>8)this.avg=(this.avg??16)*.97+Math.min(200,d)*.03;}this.ln=n;if((this.ac=(this.ac||0)+1)<90)return;
    if(this.avg>21){this.ac=0;if(this.pr>.75){this.pr=Math.max(.7,this.pr*.8);this.size();}else if(!this.noBloom)this.noBloom=true;this.avg=16;}}
}
