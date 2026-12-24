import Peer from 'peerjs';
const PRE='airtime-hockey-v7-', AB='ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const q=new URLSearchParams(location.search).get('peer'); // test hook: ?peer=host:port
const opts=()=>q?{host:q.split(':')[0],port:+q.split(':')[1],path:'/',secure:false,debug:0}:{debug:0};
const STREAM=new Set(['s','aim','paim','tbat','ping','pong']); // live positions: newest wins, order doesn't matter
const rid=n=>Array.from(crypto.getRandomValues(new Uint8Array(n)),b=>AB[b%AB.length]).join('');
// A room lasts until someone leaves. If the link drops, the joiner keeps redialling the same room for a minute.
export class Net{
  constructor(h){this.h=h;this.rtt=80;this.open=false;this.met=false;this.id=rid(12);}
  _peer(id){const p=id?new Peer(id,opts()):new Peer(opts());this.peer=p;
    p.on('disconnected',()=>setTimeout(()=>{if(!this.dead&&!p.destroyed&&p.disconnected)try{p.reconnect()}catch(e){}},1000)); return p;}
  host(){
    this.isHost=true; const code=this.code=rid(5), p=this._peer(PRE+code);
    p.on('open',()=>{if(!this.met)this.h.code(code);});
    p.on('connection',c=>{const id=c.metadata&&c.metadata.id;
      if(this.guest&&this.guest!==id){c.on('open',()=>{c.send({k:'full'});setTimeout(()=>c.close(),300)});return;}
      this.guest=id;this._wire(c);});
    p.on('error',e=>{if(e.type==='unavailable-id'&&!this.dead&&!this.met){p.destroy();this.host();}else this._err(e);});
  }
  join(code){
    this.isHost=false; this.code=code.toUpperCase(); const p=this._peer();
    p.on('open',()=>{if(!this.met)this._dial();}); p.on('error',e=>this._err(e));
    this.to=setTimeout(()=>{if(!this.met)this._fail('Found the room but couldn\'t connect. One of your networks may be blocking direct connections; a phone hotspot usually gets around it.')},15000);
  }
  _dial(){const n=performance.now();if(this.peer.disconnected||this.peer.destroyed||n-(this.dialAt||-1e9)<12000)return;this.dialAt=n;const c=this.peer.connect(PRE+this.code,{reliable:false,serialization:'json',metadata:{id:this.id}});if(c)this._wire(c);}
  _err(e){ this.dialAt=-1e9;if(this.met||this.dead) return;
    this._fail(e.type==='peer-unavailable'?'No room with that code. Check it with your mate and try again.':
      e.type==='browser-incompatible'?'This browser can\'t do online play. Try Chrome, Edge or Firefox.':
      'Couldn\'t reach the matchmaking server. Check your internet and try again.');}
  _fail(m){if(this.dead)return;this.close();this.h.fail(m);}
  _wire(c){
    if(this.isHost&&!this.met)setTimeout(()=>{if(!this.met&&!this.dead&&c===this.conn&&!c.open){this.conn=null;this.guest=null;try{c.close()}catch(e){}}},12000); // a failed first try must not hold the seat
    const old=this.conn; this.conn=c; if(old&&old!==c)try{old.close()}catch(e){}
    c.on('open',()=>{if(this.dead||c!==this.conn)return;const again=this.met;if(again&&this.open){this.open=false;clearTimeout(this.giveUp);this.h.drop();} // they noticed the drop before we did
      this.met=this.open=true;this.dialAt=-1e9;this.qo=0;this.qi=0;this.held={};clearTimeout(this.to);clearInterval(this.redial);clearTimeout(this.giveUp);this.last=performance.now();
      clearInterval(this.iv);this.iv=setInterval(()=>{if(!this.open)return;this.send({k:'ping',t:performance.now()});if(performance.now()-this.last>7000)this._drop();},500);
      again?this.h.back():this.h.ready(this.isHost);});
    c.on('data',m=>{ if(this.dead||c!==this.conn||!m||typeof m!=='object')return; this.last=performance.now();
      if(m.k==='ping')this.send({k:'pong',t:m.t});
      else if(m.k==='pong')this.rtt+=(Math.min(600,performance.now()-m.t)-this.rtt)*.25;
      else if(m.k==='full')this._fail('That room already has two players.');
      else if(m.k==='bye')this._left();
      else if(m._q===undefined)this.h.msg(m);
      else{this.held[m._q]=m;let x;while((x=this.held[this.qi])){delete this.held[this.qi++];this.h.msg(x);if(this.dead)return;}}}); // game events run in the order they were sent
    c.on('close',()=>{if(c!==this.conn||this.dead)return;if(this.open)this._drop();else if(this.isHost&&!this.met){this.conn=null;this.guest=null;}});
    c.on('error',()=>{});
  }
  _drop(){if(this.dead||!this.open)return;this.open=false;this.h.drop();
    if(!this.isHost){this._dial();this.redial=setInterval(()=>this._dial(),4000);}
    this.giveUp=setTimeout(()=>this._left(),60000);}
  _left(){if(this.dead)return;this.close();this.h.left();}
  send(m){if(!this.open||!this.conn.open)return;if(!STREAM.has(m.k))m={...m,_q:this.qo++};this.conn.send(m);}
  leave(){if(this.open&&this.conn.open)try{this.conn.send({k:'bye'})}catch(e){}this.dead=true;this.open=false;setTimeout(()=>this.close(),400);}
  close(){this.dead=true;this.open=false;[this.iv,this.redial].forEach(clearInterval);[this.to,this.giveUp].forEach(clearTimeout);try{this.peer.destroy()}catch(e){}}
}
