// Board coordinates are table units from the bullseye, x right, y up. 1 unit = 0.6 m, real board sizes.
const M=1/.6; export const RB=.00635*M,RO=.0159*M,T0=.099*M,T1=.107*M,D0=.162*M,D1=.170*M,RIM=.2255*M;
export const ORDER=[20,1,18,4,13,6,10,15,2,17,3,19,7,16,8,11,14,9,12,5];
export function hit(x,y){
  const r=Math.hypot(x,y); if(r>D1)return{n:0,m:0,s:0,label:'Miss',short:'–'};
  if(r<=RB)return{n:25,m:2,s:50,label:'Bullseye',short:'Bull'}; if(r<=RO)return{n:25,m:1,s:25,label:'Outer bull',short:'25'};
  const i=Math.floor(((Math.atan2(x,y)*180/Math.PI+360+9)%360)/18), n=ORDER[i];
  const m=r>=T0&&r<=T1?3:r>=D0?2:1;
  return{n,m,s:n*m,i,ring:m===3?[T0,T1]:m===2?[D0,D1]:r<T0?[RO,T0]:[T1,D0],label:(m===3?'Treble ':m===2?'Double ':'')+n,short:(m===3?'T':m===2?'D':'')+n};
}
export const spot=(n,m)=>{if(n===25)return[0,0];const a=ORDER.indexOf(n)*Math.PI/10,r=m===3?(T0+T1)/2:m===2?(D0+D1)/2:(T1+D0)/2;return[Math.sin(a)*r,Math.cos(a)*r];};
export const newGame=(start,dbl,first)=>({start,dbl,rem:{1:start,[-1]:start},turn:first,from:start,darts:[],thrown:{1:0,[-1]:0},winner:0,total:0});
// Applies one dart. Returns 'win' | 'bust' | 'end' (third dart) | 'on'.
export function play(g,h){
  const t=g.turn,left=g.rem[t]-h.s; g.darts.push(h); g.thrown[t]++; g.total++;
  if(left===0&&(!g.dbl||h.m===2)){g.rem[t]=0;g.winner=t;return'win';}
  if(left<=0||(g.dbl&&left===1)){g.rem[t]=g.from;return'bust';}
  g.rem[t]=left; return g.darts.length===3?'end':'on';
}
export function next(g){g.turn=-g.turn;g.from=g.rem[g.turn];g.darts=[];}
export const SIG={easy:.052,medium:.031,hard:.0165,cooked:.0075}; // spread in metres
const TG=[]; for(let n=1;n<=20;n++)for(const m of[1,2,3])TG.push(spot(n,m)); TG.push([0,0]);
export const gauss=(r=Math.random)=>Math.sqrt(-2*Math.log(1-r()))*Math.cos(6.28318*r());
// Tries every sensible target with its own accuracy and picks whichever works out best on average.
export function cpuThrow(g,level,rng=Math.random){
  const sg=SIG[level]*M,rem=g.rem[g.turn],open=n=>g.dbl?(n===50||(n<=40&&n%2===0)):(n<=20||n===25||n===50||(n<=40&&n%2===0)||(n<=60&&n%3===0));
  let best=null,bv=-1e9; const N=rem>180?50:110;
  for(const[tx,ty]of TG){let v=0;for(let k=0;k<N;k++){const h=hit(tx+gauss(rng)*sg,ty+gauss(rng)*sg),l=rem-h.s;
      if(l===0&&(!g.dbl||h.m===2))v+=400;else if(l<=0||(g.dbl&&l===1))v-=35+(g.from-rem);else v+=h.s+(open(l)?28:0);}
    if(v>bv){bv=v;best=[tx,ty];}}
  return[best[0]+gauss(rng)*sg,best[1]+gauss(rng)*sg];
}
