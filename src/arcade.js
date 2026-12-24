import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
// Every cabinet is baked into a handful of shared meshes, so the whole row costs about six draw calls.
const W=.9,TH=.045;
const SIDE=[[0,0],[.95,0],[.95,.92],[1.17,1],[1.17,1.11],[1,1.21],[.8,1.3],[.63,1.98],[.99,2.1],[.99,2.44],[.9,2.5],[0,2.5]];
const BODY=[[0,.03],[.9,.03],[.9,.92],[1.12,1],[1.12,1.09],[.72,1.24],[.54,1.96],[.93,2.1],[.93,2.46],[0,2.46]];
const F='"Barlow Semi Condensed",sans-serif';
const G=[
 {n:'OUTBACK DRIFT',a:'#ff7a14',b:'#5a1fd6',c:'#ffd23f'},{n:'STAR JANITOR',a:'#1d5bff',b:'#0a1240',c:'#2ee6d6'},{n:'LASER SHEEP',a:'#12b04e',b:'#0c3a4a',c:'#ff4fa0'},{n:'VOLT VIPER',a:'#b8ff1f',b:'#123a12',c:'#ffe14a'},
 {n:'MAGPIE SEASON',a:'#2aa8ff',b:'#101428',c:'#ffffff'},{n:'CHIP SHOP CHAOS',a:'#ff2e43',b:'#7a0f2a',c:'#ffd23f'},{n:'BRICK BANDIT',a:'#b04dff',b:'#2a0f5c',c:'#ff9d2e'},{n:'MOON BOWLS',a:'#ff4fa0',b:'#2b1458',c:'#9fd0ff'}];
const SW=128,SH=96,R=(x,c,a,b,w,h)=>{x.fillStyle=c;x.fillRect(Math.round(a),Math.round(b),w,h);},txt=(x,s,a,b,c,z=12)=>{x.fillStyle=c;x.font=`600 ${z}px ${F}`;x.textAlign='center';x.fillText(s,a,b);};
const disc=(x,c,a,b,r)=>{x.fillStyle=c;x.beginPath();x.arc(a,b,r,0,7);x.fill();};
const coin=(x,t)=>{if(t%1.2<.75)txt(x,'INSERT COIN',64,90,'#fff',11);};
// little attract-mode loops, one per machine (t in seconds)
const PLAY=[
 (x,t)=>{R(x,'#ff9d5c',0,0,SW,40);R(x,'#ff5a7a',0,26,SW,14);disc(x,'#ffe9a0',64,34,13);R(x,'#7a2f1c',0,40,SW,56);const bend=Math.sin(t*.9)*26;for(let i=0;i<56;i+=2){const k=i/56,w=6+k*46,cx=64+bend*(1-k)*(1-k),s=Math.floor((1/(k+.06))*3+t*9)%2;R(x,s?'#c2542c':'#a8441f',0,40+i,SW,2);R(x,'#2c2838',cx-w,40+i,w*2,2);R(x,s?'#fff':'#ff2e43',cx-w,40+i,2+k*3,2);R(x,s?'#fff':'#ff2e43',cx+w-2-k*3,40+i,2+k*3,2);if(s)R(x,'#ffd23f',cx-1,40+i,1+k*2,2);}
  const cx=64+Math.sin(t*.9+.6)*12;R(x,'#1b1026',cx-13,82,26,7);R(x,'#2ee6d6',cx-12,74,24,10);R(x,'#0d2a3a',cx-8,69,16,6);R(x,'#ff2e43',cx-11,78,5,3);R(x,'#ff2e43',cx+6,78,5,3);txt(x,Math.floor(120+Math.sin(t)*18)+' KM/H',26,11,'#fff',10);},
 (x,t)=>{R(x,'#04061a',0,0,SW,SH);for(let i=0;i<34;i++)R(x,i%3?'#5a6ab8':'#fff',(i*47)%SW,(i*29+t*(14+i%4*12))%SH,1,1);for(let i=0;i<6;i++){const y=(i*19+t*20)%112-10,a=(i*41+8)%112;R(x,['#9aa3c8','#c7a06a','#7fd08a'][i%3],a,y,9,9);R(x,'#04061a',a+3,y+3,3,3);}const s=64+Math.sin(t*1.4)*42;for(let i=0;i<4;i++)R(x,'#2ee6d6',s-1,(76-((t*90+i*22)%88)),2,7);R(x,'#fff',s-3,74,6,12);R(x,'#1d5bff',s-9,81,18,5);R(x,'#ff9d2e',s-2,87,4,2+(t*20%3));txt(x,'0'+(4200+Math.floor(t*30)%5000),24,11,'#2ee6d6',10);},
 (x,t)=>{R(x,'#12305c',0,0,SW,SH);disc(x,'#fff6c8',104,18,9);for(let i=0;i<5;i++)disc(x,'#1c5a3a',((i*42-t*12)%190+190)%190-30,88,30);R(x,'#12b04e',0,76,SW,20);const j=Math.abs(Math.sin(t*3))*22,y=62-j;R(x,'#1a1420',46,y+12,3,6);R(x,'#1a1420',60,y+12,3,6);disc(x,'#fff',50,y+6,8);disc(x,'#fff',59,y+6,8);disc(x,'#fff',55,y+1,8);R(x,'#1a1420',64,y+1,9,8);R(x,'#ff4fa0',69,y+3,2,2);if(t%1<.55)R(x,'#ff4fa0',72,y+3,56,2);const f=128-(t*44%150);R(x,'#c78a4a',f,66,3,12);R(x,'#c78a4a',f+10,66,3,12);R(x,'#c78a4a',f-2,69,17,3);},
 (x,t)=>{R(x,'#071207',0,0,SW,SH);for(let i=0;i<16;i++)for(let k=0;k<12;k++)if((i+k)%2)R(x,'#0c1c0c',i*8,k*8,8,8);const P=u=>{u=((u%72)+72)%72;return u<24?[2+u/2,2]:u<36?[13.5,2+(u-24)*.6]:u<60?[13.5-(u-36)/2,9]:[1.5,9-(u-60)*.6];};for(let i=15;i>=0;i--){const[a,b]=P(t*9-i*1.6);R(x,i?(i%2?'#b8ff1f':'#7fc211'):'#ffe14a',a*8,b*8,8,8);}R(x,t%.6<.3?'#ff2e43':'#ff8a5c',60,44,7,7);coin(x,t);},
 (x,t)=>{R(x,'#8fd0ff',0,0,SW,SH);for(let i=0;i<4;i++){const a=((i*44-t*10)%176+176)%176-24;disc(x,'#fff',a,16+i%2*10,7);disc(x,'#fff',a+9,18+i%2*10,9);}R(x,'#5aa84a',0,70,SW,8);R(x,'#55566a',0,78,SW,18);for(let i=0;i<5;i++)R(x,'#fff',((i*32-t*50)%160+160)%160-16,86,14,2);const b=44;R(x,'#1b1b28',b-9,80,8,8);R(x,'#1b1b28',b+7,80,8,8);R(x,'#ff2e43',b-4,74,14,4);R(x,'#ffb27a',b+1,60,6,6);R(x,'#1d5bff',b-1,66,8,9);R(x,'#ffd23f',b-1,55,10,5);const u=t*.6%1,mx=124-u*92,my=14+Math.sin(u*Math.PI)*34;R(x,'#15151f',mx,my,14,6);R(x,'#fff',mx+5,my+1,5,3);R(x,'#ff9d2e',mx-4,my+2,4,2);const w=t*12%2<1?-7:5;R(x,'#15151f',mx+4,my+w,7,7);if(u>.62&&u<.85)txt(x,'SWOOP!',96,46,'#ff2e43',15);},
 (x,t)=>{R(x,'#3a0a1c',0,0,SW,SH);for(let i=0;i<8;i++)R(x,i%2?'#ff2e43':'#fff',i*16,0,16,9);for(let i=0;i<9;i++)R(x,'#ffd23f',(i*37+11)%118,(i*31+t*46)%100-6,4,13);const s=64+Math.sin(t*1.8)*40;R(x,'#fff',s-13,72,26,15);for(let i=0;i<4;i++)R(x,'#ff2e43',s-11+i*6,72,3,15);for(let i=0;i<4;i++)R(x,'#ffd23f',s-10+i*6,65,4,9);txt(x,'ORDER '+(40+Math.floor(t)%60),32,22,'#ffd23f',11);},
 (x,t)=>{R(x,'#12082a',0,0,SW,SH);const gone=Math.floor(t*2)%40;for(let j=0;j<5;j++)for(let i=0;i<8;i++)if((i*7+j*13)%40>=gone)R(x,['#ff2e63','#ff9d2e','#ffe14a','#2ee6d6','#b04dff'][j],i*16+1,10+j*8,14,6);const tri=u=>Math.abs((u%2+2)%2-1),bx=6+tri(t*.8)*116,by=54+tri(t*1.3)*30;R(x,'#fff',bx-2,by-2,4,4);R(x,'#9fd0ff',Math.max(0,Math.min(104,bx-12)),88,24,4);},
 (x,t)=>{R(x,'#1a0c34',0,0,SW,SH);for(let i=0;i<24;i++)R(x,'#fff',(i*53)%SW,(i*17)%40,1,1);disc(x,'#3f7fd8',22,18,10);R(x,'#7ac48a',16,14,7,5);disc(x,'#b8b4cc',64,150,86);for(const[a,b]of[[30,82],[92,86],[70,92]])disc(x,'#9892b4',a,b,5);disc(x,'#fff',98,66,2);const u=t*.45%1.5,k=Math.min(1,u);disc(x,'#ff4fa0',8+k*80,70-Math.sin(k*3.14)*8,5);disc(x,'#2a1446',86,69,5);disc(x,'#2ee6d6',108,71,5);if(u>1.05)txt(x,'BEAUTY!',64,54,'#ffd23f',15);},
 (x,t)=>{R(x,'#0b0b12',0,0,SW,SH);for(let i=0;i<150;i++)R(x,`rgba(200,210,255,${Math.random()*.22})`,Math.random()*SW,Math.random()*SH,2,1);x.save();x.translate(64,48);x.rotate(-.07);R(x,'#f5e9a8',-42,-25,84,50);txt(x,'OUT OF ORDER',0,-4,'#20202a',13);txt(x,'(kicked it)',0,13,'#a3213c',11);x.restore();}
];
const AW=2048,AH=1100;
function art(g,i,x){ // name sign, side art and front panel for one game
  const o=(X,Y,w,h,f)=>{x.save();x.beginPath();x.rect(X,Y,w,h);x.clip();x.translate(X,Y);f(w,h);x.restore();};
  const bg=(w,h)=>{const q=x.createLinearGradient(0,0,w*.4,h);q.addColorStop(0,g.a);q.addColorStop(1,g.b);x.fillStyle=q;x.fillRect(0,0,w,h);};
  o(i%4*512,Math.floor(i/4)*160,512,160,(w,h)=>{bg(w,h);x.globalAlpha=.35;x.fillStyle=g.c;for(let k=0;k<9;k++){x.beginPath();x.moveTo(256,190);x.lineTo(k*70-60,-20);x.lineTo(k*70-28,-20);x.fill();}x.globalAlpha=1;x.transform(1,0,-.16,1,14,0);x.textAlign='center';x.textBaseline='middle';let z=96;do{x.font=`600 ${z}px ${F}`;z-=3;}while(x.measureText(g.n).width>455);x.lineJoin='round';x.strokeStyle='#0a0616';x.lineWidth=20;x.strokeText(g.n,256,86);x.fillStyle=g.c;x.fillText(g.n,256,90);x.fillStyle='#fff';x.fillText(g.n,256,83);});
  o(i*256,320,256,512,(w,h)=>{bg(w,h);x.fillStyle=g.c;x.globalAlpha=.9;for(let k=0;k<3;k++){x.beginPath();x.moveTo(-10,400+k*34);x.lineTo(270,250+k*34);x.lineTo(270,266+k*34);x.lineTo(-10,416+k*34);x.fill();}x.globalAlpha=1;const D=(c,a,b,r)=>disc(x,c,a,b,r),Q=(c,a,b,w,h)=>{x.fillStyle=c;x.fillRect(a,b,w,h);};x.translate(118,170);
    if(i===0){D('#ffe9a0',0,-10,74);for(let k=0;k<5;k++)Q('#ff7a14',-80,10+k*13,160,5+k);Q('#1b1026',-50,34,100,34);Q('#2ee6d6',-46,12,92,34);Q('#0d2a3a',-30,-6,60,20);Q('#ff2e43',-42,24,18,9);Q('#ff2e43',24,24,18,9);}
    else if(i===1){D('#0a1240',0,0,80);Q('#fff',-12,-70,24,96);Q('#1d5bff',-44,-6,88,26);Q('#2ee6d6',-6,-54,12,22);Q('#ff9d2e',-9,26,18,34);D('#9aa3c8',54,-52,17);D('#c7a06a',-56,50,14);}
    else if(i===2){D('#fff',-28,0,40);D('#fff',18,-4,44);D('#fff',-6,-28,40);Q('#1a1420',44,-34,46,42);Q('#ff4fa0',68,-22,60,9);Q('#1a1420',-34,34,14,40);Q('#1a1420',20,34,14,40);}
    else if(i===3){x.lineWidth=34;x.lineCap='round';x.strokeStyle='#123a12';const P=()=>{x.beginPath();x.moveTo(-60,90);x.bezierCurveTo(90,70,-110,0,30,-20);x.bezierCurveTo(100,-34,40,-90,-20,-70);x.stroke();};P();x.lineWidth=24;x.strokeStyle='#e4ff6a';P();D('#e4ff6a',-24,-70,24);D('#ff2e43',-32,-76,6);}
    else if(i===4){x.fillStyle='#0c0c16';x.beginPath();x.moveTo(-100,-60);x.lineTo(20,-10);x.lineTo(110,-90);x.lineTo(60,30);x.lineTo(20,70);x.lineTo(-20,24);x.fill();x.fillStyle='#fff';x.beginPath();x.moveTo(-60,-38);x.lineTo(10,-6);x.lineTo(0,20);x.fill();D('#0c0c16',14,48,26);x.fillStyle='#ff9d2e';x.beginPath();x.moveTo(4,62);x.lineTo(26,64);x.lineTo(2,108);x.fill();D('#ff2e43',6,44,6);}
    else if(i===5){for(let k=0;k<6;k++)Q('#ffd23f',-54+k*19,-90+(k*37%34),13,100);Q('#fff',-62,-10,124,92);for(let k=0;k<4;k++)Q('#ff2e43',-54+k*31,-10,16,92);D('#1a1420',-20,28,9);D('#1a1420',20,28,9);Q('#1a1420',-22,50,44,8);}
    else if(i===6){for(let r=0;r<5;r++)for(let k=0;k<4;k++)Q(['#ff2e63','#ff9d2e','#ffe14a','#2ee6d6','#ff9d2e'][r],-86+k*44+(r%2)*16,-80+r*26,38,20);Q('#120826',-60,-20,120,28);D('#fff',-26,-6,10);D('#fff',26,-6,10);D('#120826',-23,-6,5);D('#120826',29,-6,5);}
    else{D('#d6d2e6',0,20,78);D('#aaa4c4',-26,0,15);D('#aaa4c4',30,44,20);D('#ff4fa0',10,-34,34);D('#ffb0d4',0,-44,9);}
  });
  o(i*256,832,256,256,(w,h)=>{x.fillStyle=g.b;x.fillRect(0,0,w,h);x.strokeStyle=g.a;x.lineWidth=16;for(let k=0;k<5;k++){x.beginPath();x.moveTo(-20,270-k*44);x.lineTo(128,170-k*44);x.lineTo(276,270-k*44);x.stroke();}
    x.fillStyle='#14121c';x.fillRect(60,96,136,120);x.strokeStyle='#8a88a0';x.lineWidth=5;x.strokeRect(60,96,136,120);for(const a of[76,140]){x.fillStyle='#26232f';x.fillRect(a,110,40,56);x.fillStyle='#ff4a3a';x.fillRect(a+9,118,22,26);x.fillStyle='#ffd9a0';x.fillRect(a+18,121,4,20);}x.fillStyle='#05040a';x.fillRect(100,182,56,20);});
}
export class Arcade{
  constructor(scene,spots){
    const pos={body:[],glow:[],art:[],sign:[],scr:[]},floor=[];
    const col=(geo,c)=>{const g=geo.index?geo.toNonIndexed():geo,n=g.attributes.position.count,a=new Float32Array(n*3),k=new T.Color(c);for(let i=0;i<n;i++)k.toArray(a,i*3);g.setAttribute('color',new T.BufferAttribute(a,3));g.deleteAttribute('uv');return g;};
    const quad=(a,b,c,d,u0,v0,u1,v1)=>{const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(new Float32Array([...a,...b,...c,...a,...c,...d]),3));g.setAttribute('uv',new T.BufferAttribute(new Float32Array([u0,v0,u1,v0,u1,v1,u0,v0,u1,v1,u0,v1]),2));g.computeVertexNormals();return g;};
    // front(x0,y0,x1,y1): a face seen from the front, bottom edge at (x0,y0), top edge at (x1,y1)
    const front=(x0,y0,x1,y1,l,r,uv)=>quad([x0,y0,l],[x0,y0,r],[x1,y1,r],[x1,y1,l],...uv);
    const shape=p=>{const s=new T.Shape();p.forEach(([a,b],i)=>i?s.lineTo(a,b):s.moveTo(a,b));return s;};
    const ext=(p,d,z)=>{const g=new T.ExtrudeGeometry(shape(p),{depth:d,bevelEnabled:false});g.translate(0,0,z);return g;};
    const sideS=new T.ShapeGeometry(shape(SIDE)),cyl=(r,h,x,y,z,tilt=0,r2=r,n=10)=>{const g=new T.CylinderGeometry(r2,r,h,n);g.translate(0,h/2,0);g.rotateZ(tilt);g.translate(x,y,z);return g;};
    const slope=Math.atan2(.15,.4); // control panel
    const onPanel=k=>[1.12-.4*k,1.09+.15*k];
    spots.forEach(([x,z,ry,gi,dead],n)=>{
      const g=G[gi],M=new T.Matrix4().makeRotationY(ry).setPosition(x,-1.5,z+(ry>0?W:0)),put=(k,geo)=>{geo.applyMatrix4(M);pos[k].push(geo);};
      put('body',col(ext(BODY,W-TH*2,TH),'#17132b'));
      for(const zz of[0,W-TH]){put('body',col(ext(SIDE,TH,zz),'#0e0b1c'));
        for(let i=1;i<10;i++){const[a,b]=SIDE[i],[c,d]=SIDE[i+1],l=Math.hypot(c-a,d-b),e=new T.BoxGeometry(l+.012,.014,TH*.7);e.rotateZ(Math.atan2(d-b,c-a));e.translate((a+c)/2,(b+d)/2,zz+TH/2);put('glow',col(e,new T.Color(g.a).multiplyScalar(1.05)));}
        const s=sideS.clone().toNonIndexed(),p=s.attributes.position,uv=s.attributes.uv,out=zz>0;for(let i=0;i<p.count;i++){let u=p.getX(i)/1.2;if(!out)u=1-u;uv.setXY(i,(gi*256+4+u*248)/AW,1-(320+4+(1-p.getY(i)/2.5)*504)/AH);}
        if(!out){const A=p.array,U=uv.array,N=s.attributes.normal.array;for(let i=0;i<p.count;i+=3){for(let k=0;k<3;k++){let q=A[(i+1)*3+k];A[(i+1)*3+k]=A[(i+2)*3+k];A[(i+2)*3+k]=q;}for(let k=0;k<2;k++){let q=U[(i+1)*2+k];U[(i+1)*2+k]=U[(i+2)*2+k];U[(i+2)*2+k]=q;}}for(let i=2;i<N.length;i+=3)N[i]=-1;}
        s.translate(0,0,out?W+.001:-.001);put('art',s);}
      const L=W-TH-.005,Rz=TH+.005;
      put('art',front(.902,.05,.902,.9,L,Rz,[gi*256/AW,1-1086/AH,(gi+1)*256/AW,1-834/AH]));
      put('sign',front(.934,2.125,.934,2.435,L,Rz,[(gi%4*512+2)/AW,1-(Math.floor(gi/4)*160+158)/AH,(gi%4*512+510)/AW,1-(Math.floor(gi/4)*160+2)/AH]));
      const sg=dead?8:gi,sc=sg%3,sr=Math.floor(sg/3);
      put('scr',front(.704,1.315,.566,1.865,L-.1,Rz+.1,[(sc*SW+1)/(SW*3),1-((sr+1)*SH-1)/(SH*3),((sc+1)*SW-1)/(SW*3),1-(sr*SH+1)/(SH*3)]));
      // raised frame round the screen
      const fr=(a,b,c,d)=>{const e=new T.BoxGeometry(.022,b,d);e.rotateZ(.246);e.translate(.632+a*-.246+.012,1.59+a,c);put('body',col(e,'#26203f'));};fr(-.3,.05,W/2,.64);fr(.3,.05,W/2,.64);fr(0,.6,L-.075,.05);fr(0,.6,Rz+.075,.05);
      for(let i=0;i<5;i++){const e=new T.BoxGeometry(.012,.1,.012);e.rotateZ(-1.22);e.translate(.74,2.025,W/2-.12+i*.06);put('body',col(e,'#05040a'));}
      // stick, buttons, start button
      const J=(k,zz,dx)=>{const[a,b]=onPanel(k);put('body',col(cyl(.032,.012,a,b,zz,slope,.032,12),'#05040a'));put('body',col(cyl(.008,.085,a,b,zz,slope),'#c9cbe0'));const h=new T.SphereGeometry(.027,10,8);h.translate(a-Math.sin(slope)*.095,b+Math.cos(slope)*.095,zz);put('glow',col(h,new T.Color(g.c).multiplyScalar(.75)));};J(.45,L-.17);
      for(let i=0;i<6;i++){const[a,b]=onPanel(.34+Math.floor(i/3)*.24+(i%3===1?.05:0));put('glow',col(cyl(.021,.016,a,b,Rz+.3-(i%3)*.075-Math.floor(i/3)*.008,slope),new T.Color([g.a,g.c,'#ffffff'][i%3]).multiplyScalar(.7)));}
      const[sa,sb]=onPanel(.82);put('glow',col(cyl(.014,.012,sa,sb,W/2,slope),dead?'#331111':'#ff2e43'));
      // coloured spill on the carpet
      if(!dead){const f=new T.PlaneGeometry(1.9,1.7);f.rotateX(-Math.PI/2);f.translate(1.55,.012,W/2);const cc=f.toNonIndexed(),m=cc.attributes.position.count,a=new Float32Array(m*3),k=new T.Color(g.a).multiplyScalar(.2);for(let i=0;i<m;i++)k.toArray(a,i*3);cc.setAttribute('color',new T.BufferAttribute(a,3));cc.applyMatrix4(M);floor.push(cc);}
    });
    const cv=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=8;return[c.getContext('2d'),t];};
    const[ax,at]=cv(AW,AH),[sx,st]=cv(SW*3,SH*3);st.magFilter=T.NearestFilter;this.sx=sx;this.st=st;this.at=at;this.ax=ax;this.t=0;this.k=0;
    const fx=document.createElement('canvas');fx.width=fx.height=64;const q=fx.getContext('2d'),gr=q.createRadialGradient(32,32,2,32,32,32);gr.addColorStop(0,'#fff');gr.addColorStop(1,'#000');q.fillStyle=gr;q.fillRect(0,0,64,64);
    const add=(l,m)=>{const o=new T.Mesh(mergeGeometries(l),m);scene.add(o);return o;};
    add(pos.body,new T.MeshStandardMaterial({vertexColors:true,roughness:.42,metalness:.2,emissive:'#0c0a1c',emissiveIntensity:.8}));
    add(pos.glow,new T.MeshBasicMaterial({vertexColors:true}));
    add(pos.art,new T.MeshStandardMaterial({map:at,emissiveMap:at,emissive:'#ffffff',emissiveIntensity:.3,roughness:.5}));
    add(pos.sign,new T.MeshBasicMaterial({map:at,color:new T.Color(.74,.74,.74)}));
    add(pos.scr,new T.MeshBasicMaterial({map:st,color:new T.Color(.72,.72,.72)}));
    add(floor,new T.MeshBasicMaterial({map:new T.CanvasTexture(fx),vertexColors:true,transparent:true,blending:T.AdditiveBlending,depthWrite:false}));
    this.paint();
  }
  paint(){this.ax.clearRect(0,0,AW,AH);G.forEach((g,i)=>art(g,i,this.ax));this.at.needsUpdate=true;for(let i=0;i<9;i++)this.tile(i);}
  tile(i){const x=this.sx;x.save();x.beginPath();x.rect(i%3*SW,Math.floor(i/3)*SH,SW,SH);x.clip();x.translate(i%3*SW,Math.floor(i/3)*SH);PLAY[i](x,this.t+i*3.7);x.fillStyle='rgba(0,0,0,.16)';for(let y=0;y<SH;y+=3)x.fillRect(0,y,SW,1);x.restore();this.st.needsUpdate=true;}
  update(dt,calm){this.t+=calm?0:dt;if(calm)return;this.a=(this.a||0)+dt;if(this.a<1/14)return;this.a=0;for(let j=0;j<4;j++){this.tile(this.k);this.k=(this.k+1)%9;}}
}
