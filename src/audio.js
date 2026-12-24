let ac,out,noise,humG; export const audio={muted:false};
export function unlock(){
  if(ac){if(ac.state==='suspended')ac.resume();return;}
  const C=window.AudioContext||window.webkitAudioContext;if(!C)return; ac=new C(); out=ac.createGain();
  const cp=ac.createDynamicsCompressor();out.connect(cp);cp.connect(ac.destination);out.gain.value=audio.muted?0:.8;
  noise=ac.createBuffer(1,ac.sampleRate*2,ac.sampleRate);const d=noise.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;
  const h=ac.createBufferSource();h.buffer=noise;h.loop=true;const f=ac.createBiquadFilter();f.type='bandpass';f.frequency.value=420;f.Q.value=.5;
  humG=ac.createGain();humG.gain.value=.025;h.connect(f);f.connect(humG);humG.connect(out);h.start();
}
export function setMuted(m){audio.muted=m;if(out)out.gain.setTargetAtTime(m?0:.8,ac.currentTime,.02);}
function tone(f0,f1,dur,g,type='sine',pan=0,at=0){if(!ac)return;const t=ac.currentTime+at,o=ac.createOscillator(),a=ac.createGain();o.type=type;
  o.frequency.setValueAtTime(f0,t);o.frequency.exponentialRampToValueAtTime(f1,t+dur);a.gain.setValueAtTime(g,t);a.gain.exponentialRampToValueAtTime(.0008,t+dur);
  o.connect(a);let n=a;if(ac.createStereoPanner){n=ac.createStereoPanner();n.pan.value=pan;a.connect(n);}n.connect(out);o.start(t);o.stop(t+dur+.02);}
function click(f,q,dur,g,pan){if(!ac)return;const t=ac.currentTime,s=ac.createBufferSource(),b=ac.createBiquadFilter(),a=ac.createGain(),p=ac.createStereoPanner();
  s.buffer=noise;b.type='bandpass';b.frequency.value=f;b.Q.value=q;a.gain.setValueAtTime(g,t);a.gain.exponentialRampToValueAtTime(.0008,t+dur);p.pan.value=pan;
  s.connect(b);b.connect(a);a.connect(p);p.connect(out);s.start(t,Math.random());s.stop(t+dur);}
let lh=0;
export const sfx={
  hit(v,x){const n=performance.now();if(n-lh<35)return;lh=n;const g=Math.min(1,.12+v/9),p=x*.6;click(2400+v*120,3,.05,g*.9,p);tone(900+v*30,420,.07,g*.35,'triangle',p);tone(190,90,.09,g*.4,'sine',p);},
  wall(v,x){const g=Math.min(1,.05+v/11),p=x*.7;click(1300,2,.05,g*.7,p);tone(330,150,.08,g*.4,'triangle',p);},
  goal(mine){const s=mine?[392,523,659,784]:[330,277,220];s.forEach((f,i)=>{tone(f,f*.995,.42,.16,'sawtooth',0,i*.09);tone(f*2,f*1.99,.3,.07,'square',0,i*.09)});tone(110,40,.6,.5);},
  clack(v,x){const n=performance.now();if(v<.05||n-lh<12)return;lh=n;const g=Math.min(1,.05+v/7),p=x*.6;click(3400+v*90,5,.028,g,p);tone(1750+v*30,1200,.03,g*.22,'triangle',p);},
  cue(v){click(1500,2,.04,.25+v/20,0);tone(420,210,.05,.2+v/40,'triangle');},
  pocket(x){click(420,1,.12,.5,x*.6);tone(150,60,.22,.5,'sine',x*.6);setTimeout(()=>click(900,2,.1,.18,x*.6),130);},
  pong(v,x){const p=x*.5;click(1900+v*500,4,.035,.35+v*.4,p);tone(620+v*160,330,.05,.22+v*.15,'triangle',p);},
  table(x,g=1){const p=x*.5;click(2600,5,.025,.4*g,p);tone(1150,880,.035,.2*g,'triangle',p);},
  thunk(){click(700,1.2,.06,.9,0);tone(170,70,.12,.6);},
  whoosh(){click(1700,.7,.16,.16,0);},
  drop(){tone(240,70,.25,.35);click(500,1,.25,.35,0);},
  beep(hi){tone(hi?1046:523,hi?1040:520,hi?.35:.14,.14,'square');},
  win(w){(w?[523,659,784,1046,784,1046]:[392,370,349,330]).forEach((f,i)=>tone(f,f,.3,.14,'square',0,.5+i*.13));},
  ui(){tone(700,900,.05,.08,'square');},
};
