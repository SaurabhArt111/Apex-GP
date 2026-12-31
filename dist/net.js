// Online racing. Two ways to connect, one set of messages for the game:
//  - SocketLink talks to server/rooms.mjs (node start.mjs --lan, or any Node host).
//  - ClaudeLink uses the live room of a shared Claude artifact, so no server is needed there.
// Every player drives their own car, all share one race clock, and AI cars are driven by the host.
import {clamp,circuits} from './simulation.js';
import {CARS} from './cars.js';
import {Relay,relayServers,every,randomId} from './relay.js';

export const MAX_PLAYERS=8,MAX_CARS=12;
const int=(v,a,b,f)=>Number.isInteger(v)&&v>=a&&v<=b?v:f, pick=(v,list,f)=>list.includes(v)?v:f;
export const cleanDriver=m=>({name:(String(m?.name||'').replace(/[\u0000-\u001f\u007f]/g,'').trim()||'Driver').slice(0,13),color:int(m?.color,0,7,0),num:int(m?.num,1,99,7),car:int(m?.car,0,CARS.length-1,0),paint:int(m?.paint,0,1,0),tyre:int(m?.tyre,0,3,0)});
export const cleanOptions=(m,o={track:0,laps:3,ai:5,skill:1,open:1})=>({track:int(m?.track,0,circuits.length-1,o.track),laps:pick(m?.laps,[1,2,3,5,7,9,10],o.laps),ai:pick(m?.ai,[0,3,5,7,9],o.ai),skill:int(m?.skill,0,4,o.skill),level:Number.isFinite(m?.level)?clamp(m.level,.1,1.25):o.level??.6,pits:int(m?.pits,0,1,o.pits??0),guide:int(m?.guide,0,2,o.guide??1),open:int(m?.open,0,1,o.open)});
// id, s, d, v, yaw, steer, gear, brake, boost, finish, lap, best, last, jump
// The last five values describe the pit stop and tyres, so another host can take over an AI car in the middle of a stop.
const FIELDS=24;
export const cleanCars=(cars,mayDrive)=>!Array.isArray(cars)?[]:cars.slice(0,MAX_CARS+8).filter(c=>Array.isArray(c)&&(c.length===14||c.length===FIELDS)&&c.every((v,i)=>i===11&&v===null||Number.isFinite(v))
  &&Math.abs(c[2])<=18.6&&c[3]>=0&&c[3]<=100&&Math.abs(c[4])<=1&&Math.abs(c[1])<1e6&&mayDrive(c[0]));
export const newCode=()=>Array.from({length:4},()=>'ABCDEFGHJKLMNPQRSTUVWXYZ'[Math.random()*24|0]).join('');
export const fitAI=(opts,players)=>({...opts,ai:Math.min(opts.ai,MAX_CARS-players)});

export function packState(race){
  const r=v=>Math.round(v*1000)/1000;
  return {rt:r(race.t),cars:[...race.owned].map(id=>{const c=race.cars[id];return [id,r(c.s),r(c.d),r(c.v),r(c.yaw),r(c.steer),c.gear,r(c.brake),c.boost?1:0,r(c.finish),c.lap,Number.isFinite(c.best)?r(c.best):null,r(c.last),c.jump||0,r(c.pit?.t||0),r(c.pit?.hold||0),r(c.pit?.d||0),r(c.pit?.need||0),c.pit?.done?1:0,r(c.tyre??1),c.comp??1,c.call||0,r(c.damage||0),c.stops||0]})};
}
// A report describes the past. Move it forward to the present using its own speed, then ease the car onto that point.
export function applyState(race,{rt,cars}){
  for(const [id,s,d,v,yaw,steer,gear,brake,boost,finish,lap,best,last,jump,pitTime,held,entryD,need,done,tyre,comp,call,damage,stops] of cars){
    const c=race.cars[id];if(!c||race.owned?.has(id))continue;
    if(c.seen!==undefined&&rt<=c.seen)continue;
    const gap=c.seen===undefined?0:rt-c.seen,age=clamp(race.t-rt,-.08,1.25);
    // Extrapolate across irregular frame delivery. A brief lift during an
    // upshift should not leave a coasting car metres behind the next report.
    const raw=gap>.009&&gap<1.6?(v-c.lastV)/gap:0;
    const canPull=Math.max(0,13-.062*v-.0009*v*v+(boost?4.9:0));
    c.accel=clamp(raw,brake>.1?-45:-15,canPull+2);
    if(!brake&&v>3&&raw>=0&&c.accel>0)c.accel=.74*c.accel+.26*Math.min(c.accel*1.45,canPull);
    c.seen=rt;c.lastV=v;c.quiet=0;c.away=false;
    const duration=c.accel<0?Math.min(age,-v/c.accel):age;
    const p=race.track.sample(s),now=s+(v*duration+.5*c.accel*duration*duration)*Math.cos(yaw)/clamp(1-d*p.k,.78,1.23),side=clamp(d+Math.sin(yaw)*v*Math.min(age,.2),-18.5,18.5);
    const ds=now-c.s,dd=side-c.d,far=Math.abs(ds)>35||Math.abs(dd)>9||jump!==(c.jump||0);
    if(far){c.s=now;c.d=side;c.yaw=yaw;c.err={s:0,d:0,yaw:0};c.prev=null;if(jump!==(c.jump||0))c.soft=2}
    else c.err={s:ds,d:dd,yaw:yaw-c.yaw};
    if(c.pits&&Number.isFinite(pitTime)){
      const active=pitTime>0&&pitTime<60&&Math.abs(entryD)<=18.6&&need>=1&&need<=12&&held>=0&&held<=need;
      if(active||c.pit)c.soft=1.5;
      // z is left out: a host who takes over in the middle of a stop steers from the normal starting point.
      c.pit=active?{t:pitTime,hold:held,d:entryD,need,done:done===1?1:0}:null;
      c.tyre=clamp(tyre,-.6,1);c.comp=int(comp,0,2,1);c.call=int(call,0,3,0);c.damage=clamp(damage,0,1);c.stops=int(stops,0,20,0);
    }
    if(brake>.1)c.accel=Math.min(c.accel,0);
    Object.assign(c,{v:clamp(v+c.accel*age,0,99),steer,gear,brake,boost:!!boost,finish,lap,best:best??Infinity,last,jump});
  }
}
// Remembers the most trustworthy (fastest) clock samples.
class Clock{
  constructor(){this.samples=[];this.offset=0;this.rtt=0}
  add(sent,theirs,now=Date.now()){
    const rtt=now-sent;if(rtt<0||rtt>4000)return;
    this.samples.push({rtt,offset:theirs+rtt/2-now});if(this.samples.length>12)this.samples.shift();
    const best=this.samples.reduce((a,b)=>b.rtt<a.rtt?b:a);
    this.offset=this.samples.length<3?best.offset:this.offset+(best.offset-this.offset)*.35;this.rtt=best.rtt;
  }
  now(){return Date.now()+this.offset}
}

class SocketLink{
  constructor(net){this.net=net;this.token=null;this.tries=0}
  open(first){
    let ws;
    try{ws=new WebSocket((location.protocol==='https:'?'wss://':'ws://')+location.host+'/ws')}catch{return this.net.on({t:'closed'})}
    this.ws=ws;
    ws.onopen=()=>{this.tries=0;this.send(first);this.ping();this.timer=setInterval(()=>this.ping(),1000)};
    ws.onmessage=e=>{
      if(this.ws!==ws)return;
      let m;try{m=JSON.parse(e.data)}catch{return}
      if(m.t==='pong')return this.net.clock.add(m.c,m.s);
      if(m.t==='token'){this.token=m.token;return}
      this.net.receive(m);
    };
    ws.onclose=()=>{
      if(this.ws!==ws)return;
      clearInterval(this.timer);this.ws=null;
      // A dropped connection mid-race is retried for 20 seconds. The room keeps the seat.
      if(this.token&&this.net.racing&&this.tries++<14){this.net.on({t:'reconnecting'});this.retry=setTimeout(()=>this.open({t:'resume',token:this.token}),Math.min(2000,300*this.tries));return}
      this.net.room=null;this.net.on({t:'closed'});
    };
  }
  ping(){this.send({t:'ping',c:Date.now()})}
  send(m){if(this.ws?.readyState===1)this.ws.send(JSON.stringify(m))}
  close(){clearInterval(this.timer);clearTimeout(this.retry);const ws=this.ws;this.ws=null;this.token=null;if(ws){try{ws.send('{"t":"leave"}')}catch{}ws.close()}}
}

// One shared "record" written by the host lists the players, the options and the start time. Everything travels as presence.
class ClaudeLink{
  constructor(net,api){this.net=net;this.api=api}
  rooms(){return this.api.peers().filter(p=>!p.sameTab&&p.presence?.open).map(p=>p.presence.open).filter(o=>/^[A-Z]{4}$/.test(o?.code)).map(o=>({code:o.code,n:int(o.n,1,MAX_PLAYERS,1),track:int(o.track,0,circuits.length-1,0),host:cleanDriver({name:o.host}).name}))}
  async open(m){
    this.driver=cleanDriver(m);
    if(m.t==='list')return this.net.receive({t:'rooms',rooms:this.rooms()});
    if(m.t==='quick'){const r=this.rooms().find(r=>r.n<MAX_PLAYERS);m=r?{...m,t:'join',code:r.code}:{...m,t:'create'}}
    const code=m.t==='create'?newCode():m.code;
    try{
      const room=await this.api.join('apex90-'+code.toLowerCase());
      if(this.closed)return room.leave();
      this.r=room;this.code=code;this.rec=null;this.sent={};this.gone=new Set();
      await room.presence({driver:this.driver});
      this.off=room.onPeers(()=>this.refresh(),()=>this.lost());
      this.timer=setInterval(()=>this.tick(),700);
      if(m.t==='create'){await this.meReady();this.rec={ep:1,host:this.me,code,opts:cleanOptions(m.opts),started:0,players:[]};this.publish()}
      else this.deadline=setTimeout(()=>{if(!this.rec){this.net.on({t:'error',msg:'No room with that code is open right now'})}},5000);
      this.refresh();
    }catch(e){this.net.on({t:'error',msg:e?.code==='not_permitted'||e?.code==='not_granted'?'You need to be signed in and invited to this page to race online':'Could not open the room. Try again.'})}
  }
  get me(){return this.r?.peers().find(p=>p.sameTab)?.peer}
  async meReady(){for(let i=0;i<60&&!this.me;i++)await new Promise(r=>setTimeout(r,100))}
  lost(){if(!this.closed){this.net.room=null;this.net.on({t:'closed'})}}
  publish(){if(this.rec?.host===this.me)this.r.presence({rec:this.rec});this.list()}
  list(){
    const r=this.rec,open=r&&r.host===this.me&&!r.started&&r.opts.open&&r.players.length<MAX_PLAYERS?{code:r.code,n:Math.max(1,r.players.length),track:r.opts.track,host:this.driver.name}:null;
    const k=JSON.stringify(open);if(k!==this.listed){this.listed=k;this.api.presence({open}).catch(()=>{})}
  }
  tick(){
    if(!this.r)return;
    this.pingId=(this.pingId||0)+1;this.pingAt=Date.now();
    if(this.rec&&this.rec.host!==this.me)this.r.presence({ping:[this.pingId,this.pingAt]});
    this.refresh();
  }
  refresh(){
    const me=this.me;if(!me||!this.r)return;
    const peers=this.r.peers().filter(p=>p.kind!=='agent'),here=new Map(peers.map(p=>[p.peer,p]));
    for(const p of peers){
      const q=p.presence?.rec;
      if(!q||q.host!==p.peer||!Array.isArray(q.players)||!Number.isInteger(q.ep))continue;
      if(!this.rec||q.ep>this.rec.ep||q.ep===this.rec.ep&&(q.host===this.rec.host?!p.sameTab:q.host<this.rec.host))
        this.rec={ep:q.ep,host:q.host,code:this.code,opts:cleanOptions(q.opts),started:Number.isFinite(q.started)?q.started:0,go:Number.isFinite(q.go)?q.go:0,race:Array.isArray(q.race)?q.race.slice(0,MAX_PLAYERS).map(x=>({peer:String(x?.peer),driver:cleanDriver(x?.driver)})):null,players:q.players.slice(0,MAX_PLAYERS).map(x=>({peer:String(x?.peer),driver:cleanDriver(x?.driver)}))};
    }
    const rec=this.rec;if(!rec)return;
    clearTimeout(this.deadline);
    // The host left: the first remaining player on the list takes over.
    if(!here.has(rec.host)){
      const heir=rec.players.find(p=>here.has(p.peer));
      if(heir?.peer!==me)return;
      rec.host=me;rec.ep++;rec.players=rec.players.filter(p=>here.has(p.peer));this.publish();
      if(rec.started&&this.playing===rec.started)this.net.receive({t:'host'});
    }
    const host=rec.host===me;
    if(host){
      const before=JSON.stringify(rec.players),keep=rec.players.filter(p=>here.has(p.peer));
      for(const p of peers)if(p.presence?.driver&&keep.length<MAX_PLAYERS&&!keep.some(k=>k.peer===p.peer))keep.push({peer:p.peer,driver:null});
      for(const k of keep)k.driver=cleanDriver(here.get(k.peer).presence.driver);
      rec.players=keep;if(JSON.stringify(keep)!==before||!here.get(me).presence.rec)this.publish();
      const pong={};let any=false;
      for(const p of peers)if(!p.sameTab&&Array.isArray(p.presence?.ping)){const [n,c]=p.presence.ping;if(this.sent[p.peer]!==n){this.sent[p.peer]=n;this.pongs={...this.pongs,[p.peer]:[n,c,Date.now()]};any=true}}
      if(any){for(const k in this.pongs)if(here.has(k))pong[k]=this.pongs[k];this.pongs=pong;this.r.presence({pong})}
      this.net.clock.offset=0;
    }else{
      const back=here.get(rec.host)?.presence?.pong?.[me];
      if(Array.isArray(back)&&back[0]===this.pingId&&back[0]!==this.gotPong){this.gotPong=back[0];this.net.clock.add(this.pingAt,back[2])}
    }
    if(rec.started&&rec.race){
      const you=rec.race.findIndex(p=>p.peer===me);
      if(this.playing!==rec.started){
        if(you<0)return this.tell(rec,me,host);
        this.playing=rec.started;this.gone=new Set();this.stamp={};
        this.net.receive({t:'start',you,host,at:null,opts:rec.opts,drivers:rec.race.map(p=>p.driver)});
      }
      if(host&&!rec.go){const all=rec.race.every(p=>!here.has(p.peer)||here.get(p.peer).presence?.load?.k===rec.started&&here.get(p.peer).presence.load.p>=1);if(all||Date.now()-rec.started>30000){rec.go=Date.now()+4600;this.publish()}}
      if(this.playing===rec.started&&!rec.go){const list=JSON.stringify(rec.race.map(p=>{const l=here.get(p.peer)?.presence?.load;return l?.k===rec.started?l.p:0}));if(list!==this.loads){this.loads=list;this.net.receive({t:'loading',list:JSON.parse(list)})}}
      if(rec.go&&this.gone4!==rec.started&&this.playing===rec.started){this.gone4=rec.started;this.net.receive({t:'go',at:rec.go})}
      rec.race.forEach((p,id)=>{
        const st=here.get(p.peer)?.presence?.st;
        if(!here.has(p.peer)){if(!this.gone.has(id)){this.gone.add(id);this.net.receive({t:'gone',id})}}
        else if(id!==you&&st&&st.k===rec.started&&Number.isFinite(st.rt)&&this.stamp[id]!==st.rt){this.stamp[id]=st.rt;
          this.net.receive({t:'state',rt:st.rt,cars:cleanCars(st.cars,n=>n===id||p.peer===rec.host&&n>=rec.race.length)})}
      });
    }else{this.playing=0;this.tell(rec,me,host)}
  }
  tell(rec,me,host){
    const m={t:'room',code:rec.code,you:rec.players.findIndex(p=>p.peer===me),host,started:!!rec.started,opts:rec.opts,players:rec.players.map(p=>p.driver)};
    const k=JSON.stringify(m);if(k!==this.told){this.told=k;this.net.receive(m)}
  }
  send(m){
    const rec=this.rec,host=rec?.host===this.me;
    if(m.t==='driver'){this.driver=cleanDriver(m);this.r?.presence({driver:this.driver}).then(()=>this.refresh())}
    else if(m.t==='state'){if(this.playing)this.r?.presence({st:{k:this.playing,rt:m.rt,cars:m.cars}}).catch(()=>{})}
    else if(m.t==='load'){if(this.playing)this.r?.presence({load:{k:this.playing,p:m.p}})}
    else if(m.t==='list')this.net.receive({t:'rooms',rooms:this.rooms()});
    else if(!host)return;
    else if(m.t==='options'){rec.opts=cleanOptions(m,rec.opts);this.publish();this.refresh()}
    else if(m.t==='start'){rec.race=rec.players;rec.opts=fitAI(rec.opts,rec.players.length);rec.started=Date.now();rec.go=0;this.told='';this.publish();this.refresh()}
    else if(m.t==='lobby'){rec.started=0;rec.go=0;rec.race=null;this.told='';this.r.presence({st:null});this.publish();this.refresh()}
  }
  close(){this.closed=true;clearInterval(this.timer);clearTimeout(this.deadline);this.off?.();this.r?.leave();this.r=null;this.rec=null;this.api.presence({open:null}).catch(()=>{})}
}

// Internet rooms without a server of your own: browsers connect to each other directly (WebRTC). A free public service
// (PeerJS cloud) only introduces them. If a network blocks the direct link, relay.js carries the race instead. The host's browser runs the same room code as the Node server.
// To use your own introduction server, set PEER, for example {host:'peer.example.com',port:443,path:'/',secure:true}.
const PEER=globalThis.APEX_PEER||{config:{iceServers:[{urls:['stun:stun.l.google.com:19302','stun:stun.cloudflare.com:3478']},{urls:['turn:eu-0.turn.peerjs.com:3478','turn:us-0.turn.peerjs.com:3478'],username:'peerjs',credential:'peerjsp'}],sdpSemantics:'unified-plan'}},WIRE=90,PREFIX='apexgp90-',BASE='apexgp90/',OLDER=['apexgp81/'],QUICK=['QKAA','QKBB','QKCC','QKDD'];
let library=null;
const loadPeer=()=>library||=import('./lib/peerjs.js').then(()=>{const P=globalThis.peerjs?.Peer||globalThis.Peer;if(!P)throw new Error('missing');return P}).catch(e=>{library=null;throw e});
class PeerLink{
  constructor(net){this.net=net;this.token=null}
  step(k,ok=null){if(!this.closed)this.net.on({t:'step',k,ok})}
  fail(msg){if(!this.closed)this.net.on({t:'error',msg})}
  // Opens our own end. Resolves with the peer, or rejects with the reason.
  async mine(id){
    const Peer=await loadPeer();
    return new Promise((ok,no)=>{
      const p=id?new Peer(PREFIX+id,PEER):new Peer(PEER),wait=setTimeout(()=>{p.destroy();no({type:'network'})},12000);
      p.on('open',()=>{clearTimeout(wait);ok(p)});p.on('error',e=>{clearTimeout(wait);p.said?.(e);no(e)});
      p.on('disconnected',()=>{if(!this.closed&&!p.destroyed)setTimeout(()=>{try{p.reconnect()}catch{}},1500)});
    });
  }
  async open(m){
    if(m.t==='list')return this.net.receive({t:'rooms',rooms:[]});
    try{
      if(m.t==='quick'){
        this.peer=await this.mine().catch(()=>null);let free=null;
        for(const code of QUICK){
          if(this.closed)return;
          const r=await this.join(code,m,7000);if(r===true)return;
          if(r==='none'){free=code;break}
        }
        this.peer?.destroy();if(this.closed)return;
        return await this.host({...m,code:free||newCode(),opts:{...m.opts,open:1}});
      }
      if(m.t==='create')return await this.host({...m,code:newCode()});
      this.hello=m;this.step('intro');const mine=this.mine().catch(()=>null);this.peer=await Promise.race([mine,new Promise(r=>setTimeout(r,5000))])||null;if(!this.peer)mine.then(p=>p?.destroy());if(this.closed)return;this.step('intro',!!this.peer);const r=await this.join(m.code,m,75000,true);
      if(r!==true)this.fail(r==='none'?'No room '+m.code+' is open right now. Check the letters, and ask your friend to keep the game open on their screen.':r==='slow'?'Room '+m.code+' did not answer. Your friend must keep the game open on their screen, and you both need version 9.':r);
    }catch(e){this.fail(e?.type==='browser-incompatible'?'This browser cannot join online rooms':'Could not reach the online service. Check your internet connection.')}
  }
  async host(m,again=0){
    const {createRooms}=await import('./rooms-core.js');
    let why=null;try{this.peer=await this.mine(m.code)}catch(e){if(e?.type==='unavailable-id'&&again<4)return this.host({...m,code:newCode()},again+1);why=e;this.peer=null}
    if(this.closed)return this.peer?.destroy();
    const core=this.core=createRooms(),me=this.self={room:null,heard:0,link:this,tx:msg=>queueMicrotask(()=>this.take(msg))},guests=new Map();
    // Guests who cannot connect directly arrive here. Positions go out in one bundle for all of them, about 12 times a second.
    const base=BASE+m.code+'/',far=new Map(),bundle=new Map();
    const wrong=OLDER.map(o=>o+m.code+'/');
    const relay=this.relay=new Relay([base+'h/+',...wrong.map(o=>o+'h/+')],{topic:base+'info',text:'',keep:true},{keep:true,
     // A note that stays at the service while this room is open. Guests see at once that the room exists, even if this page is asleep.
     up:l=>{l.echo=Date.now();l.sure=false;l.asked=0;l.send(base+'info',{t:'info',v:WIRE,at:Date.now()},true)},
     message:(topic,msg,line)=>{
      if(topic===base+'h/-'){line.echo=Date.now();line.sure=true;return}
      // Somebody with an older game knocks: say why it does not work instead of staying silent.
      const old=wrong.find(o=>topic.startsWith(o));
      if(old){const id=topic.slice(old.length+2);if(/^[a-z0-9]{9}$/.test(id)&&msg.t==='join')line.send(old+'g/'+id,{t:'error',n:1,msg:'This room uses version 9. Close the game and open it again to update.'});return}
      const id=topic.slice(base.length+2);if(!/^[a-z0-9]{9}$/.test(id))return;let g=far.get(id);
      if(!g){
       if(!['join','resume'].includes(msg.t)||far.size>30)return;
       // Everything goes over every service this guest is heard on. Numbers weed out the copies, so one service failing goes unnoticed.
       g={lines:new Map(),seen:new Set(),n:0,live:true,sent:[]};far.set(id,g);const conn=g.conn={};
       conn.player={room:null,heard:0,link:g,cut:()=>{g.live=false;far.delete(id)},tx:x=>{if(x.t==='state'){bundle.set(x.cars[0][0],x);return}const y={...x,n:++g.n};if(x.t!=='pong'){g.sent.push(y);if(g.sent.length>8)g.sent.splice(1,1)}for(const l of g.lines.keys())l.send(base+'g/'+id,y)}};
      }
      if(msg.t==='bye'){g.lines.delete(line);if(!g.lines.size){far.delete(id);g.live=false;core.drop(g.conn.player,g)}return}
      g.lines.set(line,g.at=Date.now());
      // Knocking again means our answer got lost on the way: say it once more.
      if(fresh(g.seen,msg.n)){if(['join','resume'].includes(msg.t)&&g.sent.length&&!(Date.now()-g.told<900)){g.told=Date.now();for(const y of g.sent)line.send(base+'g/'+id,y)}return}g.told=Date.now();
      if(msg.t!=='create'&&msg.t!=='quick')try{core.handle(g.conn,msg)}catch{}
      if(msg.t==='leave')far.delete(id);
     }});
    let count=0;this.code=m.code;this.flush=setInterval(()=>{if(!bundle.size||!far.size)return bundle.clear();const x={t:'bundle',n:++count,list:[...bundle.values()]},now=Date.now(),lines=new Set();bundle.clear();for(const g of far.values())for(const [l,at] of g.lines){if(now-at>8000)g.lines.delete(l);else lines.add(l)}for(const l of lines)if(!l.busy)l.send(base+'a',x)},80);
    this.far=far;const awake=()=>{if(document.hidden||this.closed)return;relay.wake();const p=this.peer;if(p&&!p.destroyed&&p.disconnected)try{p.reconnect()}catch{}};this.awake=awake;addEventListener('visibilitychange',awake);addEventListener('online',awake);
    if(!this.peer){for(let i=0;i<80&&!relay.ready;i++)await new Promise(r=>setTimeout(r,100));if(!relay.ready)throw why;if(this.closed)return}
    core.handle({player:me},{...m,t:'create'});
    this.peer?.on('connection',c=>{
      const fast=c.label==='fast';let g=guests.get(c.peer);
      c.on('open',()=>{
        if(!g||!g.live&&!fast){g=guests.get(c.peer)||{};guests.set(c.peer,g)}
        if(fast){g.fast=c;return}
        g.main=c;g.live=true;g.at=Date.now();const conn=g.conn={};
        conn.player={room:null,heard:0,link:c,cut:()=>c.close(),tx:msg=>{const line=msg.t==='state'&&g.fast?.open?g.fast:c;try{if(line.open&&(msg.t!=='state'||(line.dataChannel?.bufferedAmount||0)<60000))line.send(msg)}catch{}}};
      });
      c.on('data',d=>{const h=g||guests.get(c.peer);if(h)h.at=Date.now();if(h?.conn&&d&&typeof d==='object'&&d.t!=='create'&&d.t!=='quick'){try{core.handle(h.conn,d)}catch{}}});
      if(!fast)c.on('close',()=>{const h=guests.get(c.peer);if(h?.main===c){h.live=false;core.drop(h.conn.player,c)}});
      c.on('error',()=>{});
    });
    let beat=Date.now(),reach='';this.stop=every(()=>{
      // The host knocks on its own door through every service. A line that stops delivering is opened again.
      const at=Date.now();for(const l of relay.lines)if(l.ready){if(at-beat>2500)l.echo=at;if(at-l.asked>=(l.sure?8000:2000)){l.asked=at;l.send(base+'h/-',{t:'self'})}if(at-l.echo>26000)l.drop()}
      const now=[!!this.peer?.open&&!this.peer.disconnected,relay.lines.filter(l=>l.ready&&l.sure).length],key=now.join();if(key!==reach){reach=key;this.net.on({t:'reach',intro:now[0],relay:now[1]})}core.watch();const t=Date.now();if(t-beat>2500)for(const h of [...guests.values(),...far.values()])h.at=t;beat=t;for(const [id,h] of far)if(t-h.at>12000){far.delete(id);h.live=false;core.drop(h.conn.player,h)}for(const h of guests.values())if(h.live&&t-h.at>12000){h.live=false;h.main.close();core.drop(h.conn.player,h.main)}});
  }
  // true when in, 'none' when nobody has that code, 'slow' when the two networks cannot reach each other, else the host's answer.
  // The direct way starts first. After three seconds without an answer the relay is tried as well, and the first to answer wins.
  // With `patient` a missing room is not the end: friends often switch to a chat app to send the code, which puts the host's game to sleep for a moment.
  join(code,m,limit,patient=false){
    // After a drop, start with the route that worked before.
    const again=m.t==='resume',hurry=again&&this.relayed;
    this.code=code;this.relay?.close();this.relay=null;this.relayed=hurry;
    return new Promise(done=>{
      let over=false,found=false,missing=!this.peer,c=null,relay=null,seen=false;const say=again?m:{...m,t:'join',code};
      const end=(r,by)=>{if(over)return;over=true;clearTimeout(wait);clearTimeout(second);clearInterval(look);if(this.peer)this.peer.said=null;
        if(by!=='direct')c?.close();if(by!=='relay'){if(relay){if(!again)for(const l of relay.lines)l.send(relay.up,{t:'leave'});relay.close()}if(this.relay===relay)this.relay=null}done(r)};
      const wait=setTimeout(()=>end(missing?'none':'slow'),limit);
      const start=conn=>{this.main=conn;this.heard=Date.now();this.ping();this.stop?.();this.stop=every(()=>this.ping())};
      const second=setTimeout(()=>viaRelay(),this.peer&&!hurry?2000:0);
      // Did the host's browser answer the direct call? Then the room exists, whatever the networks do with the link itself.
      const look=setInterval(()=>{if(!found&&c?.peerConnection?.remoteDescription){found=true;this.step('room',true)}},500);
      const viaRelay=()=>{
        if(over||relay||this.closed)return;
        const id=randomId(),base=BASE+code+'/',up=base+'h/'+id,seenA=new Set(),seenG=new Set();let joined=false,last=0,count=1;
        this.step('relay');
        const conn={relay:true,get open(){return relay.ready},close(){relay.close()},send:x=>{if(x.t==='state'){const t=Date.now();if(t-last<78)return;last=t}x={...x,n:++count};for(const l of relay.lines)if(l.ready&&!(x.t==='state'&&l.busy))l.send(up,x)}};
        relay=this.relay=new Relay([base+'g/'+id,base+'a',base+'info',...OLDER.map(o=>o+code+'/g/'+id)],{topic:up,text:'{"t":"bye"}'},{keep:true,
          // The host may still be opening its own line, so knock again until someone answers.
          up:l=>{this.step('relay',true);const knock=()=>{if(!joined&&!over&&l.ready){l.send(up,{...say,n:1});if(!again)for(const o of OLDER)l.send(o+code+'/h/'+id,{...say,n:1});setTimeout(knock,2500)}};knock()},
          message:(topic,x,l)=>{
            if(over&&this.main!==conn)return;const all=topic===base+'a';
            if(topic===base+'info'){if(!over&&x.t==='info'&&Math.abs(Date.now()-x.at)<864e5){found=true;this.step('room',true);if(x.v!==WIRE)end('Your friend has another version of the game. Close it on both sides and open it again to update.')}return}
            const old=OLDER.find(o=>topic.startsWith(o));if(old){if(!over){l.send(old+code+'/h/'+id,{t:'leave'});end('Your friend has an older version of the game. Both of you need version 9: close the game and open it again.')}return}
            if(all&&x.t==='bye'){if(x.end&&joined)this.lostMain(conn);return}
            if(fresh(all?seenA:seenG,x.n))return;
            if(all){if(joined&&x.t==='bundle'&&Array.isArray(x.list))x.list.slice(0,MAX_PLAYERS).forEach(q=>q?.t==='state'&&this.take(q));return}
            if(!joined){if(x.t==='error')return end(String(x.msg).slice(0,90));joined=true;relay.trim(l);this.relayed=true;this.fast=null;start(conn);end(true,'relay')}
            this.take(x);
          },
          down:()=>{}
        });relay.up=up;
      };
      if(!this.peer)return;
      const reach=()=>{
      if(over||this.closed||this.peer.destroyed)return;if(!missing)this.step('direct');
      const c1=c=this.peer.connect(PREFIX+code,{label:'main',reliable:true,serialization:'json'});if(!c1)return;
      this.peer.said=e=>{if(e.type==='peer-unavailable'){missing=!found;this.step('direct',false);if(!found)this.step('room',false);viaRelay();if(patient)setTimeout(()=>{if(!over){c1.close();reach()}},4000);else setTimeout(()=>end('none'),4500)}};
      c.on('open',()=>{
        if(over||c!==c1)return c1.close();
        missing=false;c.send(say);const f=this.peer.connect(PREFIX+code,{label:'fast',reliable:false,serialization:'json'});f.on('data',d=>{if(this.main===c)this.take(d)});f.on('error',()=>{});c.quick=f;
      });
      c.on('data',d=>{
        if(!d||typeof d!=='object')return;
        if(!seen&&!over&&d.t==='error')return end(String(d.msg).slice(0,90));
        if(!seen&&d.t!=='pong'){if(over)return c1.close();seen=true;this.fast=c.quick;this.relayed=false;start(c);end(true,'direct')}
        if(this.main===c1)this.take(d);
      });
      c1.on('close',()=>{if(this.main===c1)this.lostMain(c1)});c1.on('error',()=>{});
      };reach();
    });
  }
  // Mid-race drop: try to get back to the same seat before giving up.
  async lostMain(from){
    if(from&&this.main!==from||this.losing)return;
    this.losing=true;this.stop?.();this.main=null;if(this.closed)return;
    if(this.token&&this.net.racing){
      this.net.on({t:'reconnecting'});const until=Date.now()+18000;
      while(Date.now()<until&&!this.closed){
        try{if(!this.relayed&&(!this.peer||this.peer.destroyed))this.peer=await this.mine().catch(()=>null);if(await this.join(this.code,{t:'resume',token:this.token},14000)===true){this.losing=false;return}}catch{}
        await new Promise(r=>setTimeout(r,800));
      }
    }
    // Lost in the waiting room, for example while the phone showed another app: walk in again.
    else if(this.hello&&this.net.room){
      this.net.on({t:'reconnecting'});const until=Date.now()+30000;
      while(Date.now()<until&&!this.closed){
        while(document.hidden&&!this.closed)await new Promise(r=>setTimeout(r,500));
        try{if(!this.peer||this.peer.destroyed)this.peer=await this.mine().catch(()=>null);const r=await this.join(this.code,this.hello,14000);if(r===true){this.losing=false;return}if(r!=='none'&&r!=='slow')break}catch{}
        await new Promise(r=>setTimeout(r,900));
      }
    }
    if(!this.closed){this.net.room=null;this.net.on({t:'hostgone'})}
  }
  take(m){
    this.heard=Date.now();
    if(this.closed||!m||typeof m!=='object')return;
    if(m.t==='pong')return this.net.clock.add(m.c,m.s);
    if(m.t==='token'){this.token=m.token;return}
    if(m.t==='state')m.cars=cleanCars(m.cars,()=>true);
    this.net.receive(m);
  }
  // A vanished connection can stay silent for half a minute, so six quiet seconds count as lost.
  ping(){
    // If this page itself was busy (building a circuit), the silence is ours: start counting again.
    const t=Date.now();if(t-(this.beat||t)>2500)this.heard=t;this.beat=t;
    if(this.main&&t-this.heard>(this.main.relay?9000:6000)){const c=this.main;this.main=null;c.close();return this.lostMain()}this.send({t:'ping',c:Date.now()})}
  send(m){
    if(this.core)return this.core.handle({player:this.self},m);
    const line=m.t==='state'&&this.fast?.open?this.fast:this.main;
    try{if(line?.open&&(m.t!=='state'||(line.dataChannel?.bufferedAmount||0)<60000))line.send(m)}catch{}
  }
  close(){if(this.closed)return;try{this.send({t:'leave'})}catch{}this.closed=true;if(this.awake){removeEventListener('visibilitychange',this.awake);removeEventListener('online',this.awake)}this.stop?.();clearInterval(this.flush);const p=this.peer,y=this.relay;setTimeout(()=>{p?.destroy();if(y){if(this.core)for(const l of y.lines){l.send(BASE+this.code+'/a',{t:'bye',end:1});l.send(BASE+this.code+'/info',null,true)}y.close()}},150)}
}

// True for a message that was already seen on the other line.
function fresh(seen,n){if(n===undefined)return false;if(seen.has(n))return true;seen.add(n);if(seen.size>400)seen.delete(seen.values().next().value);return false}

// Checks each way to reach other players and reports it step by step: say(name, true | false, detail).
export async function testConnection(say){
  const out={};
  const intro=loadPeer().then(P=>new Promise(ok=>{const p=new P(PEER),t=setTimeout(()=>{p.destroy();ok(false)},9000);p.on('open',()=>{clearTimeout(t);p.destroy();ok(true)});p.on('error',()=>{clearTimeout(t);p.destroy();ok(false)})})).catch(()=>false).then(v=>{out.intro=v;say('intro',v)});
  const direct=(async()=>{
    // Ask two address servers. If they see different doors for the same line, this network blocks most direct links.
    try{const pc=new RTCPeerConnection({iceServers:PEER.config?.iceServers||[]}),found=[];pc.createDataChannel('x');
      await new Promise(done=>{const t=setTimeout(done,6000);pc.onicecandidate=e=>{if(!e.candidate){clearTimeout(t);return done()}const c=e.candidate;if(/ typ srflx/.test(c.candidate))found.push(c.port+'/'+c.relatedPort)};pc.createOffer().then(o=>pc.setLocalDescription(o)).catch(done)});pc.close();
      const by={};for(const f of found){const [a,b]=f.split('/');(by[b]||=new Set()).add(a)}
      return found.length?Object.values(by).some(s=>s.size>1)?'hard':'easy':'none'}catch{return 'none'}
  })().then(v=>{out.direct=v;say('direct',v==='easy',v)});
  // Every relay service on its own: send ourselves a message and time it.
  const relay=Promise.all(relayServers.map(url=>new Promise(ok=>{
    const topic=BASE+'test/'+randomId();let at=0,over=false;const r=new Relay([topic],null,{up:l=>{at=performance.now();l.send(topic,{t:'echo'})},message:()=>end(Math.round(performance.now()-at))},[url]);
    const end=v=>{if(over)return;over=true;r.close();ok([new URL(url).hostname,v])};setTimeout(()=>end(null),9000);
  }))).then(v=>{out.relay=v.some(x=>x[1]!==null);say('relay',out.relay,v)});
  // Then the real thing: open a room, and join it through the relay as a second player.
  const room=relay.then(async()=>{
    if(!out.relay)return {ok:false};
    const stub=()=>({on(){},receive(){},clock:new Clock(),room:null}),host=new PeerLink(stub()),guest=new PeerLink(stub()),code=newCode();host.mine=()=>Promise.reject({type:'skip'});
    try{await host.host({t:'create',code,name:'Test',opts:{open:0}});const t=performance.now(),r=await guest.join(code,{name:'Test 2'},12000);return {ok:r===true,ms:Math.round(performance.now()-t),why:r}}catch(e){return {ok:false,why:String(e?.message||e?.type)}}finally{guest.close();setTimeout(()=>host.close(),300)}
  }).then(v=>{out.room=v.ok;say('room',v.ok,v)});
  await Promise.all([intro,direct,relay,room]);return out;
}

let claudeRoom=null;
// Resolves to the live room of a Claude artifact, or null everywhere else.
export function findRoom(){return claudeRoom||=Promise.resolve().then(()=>globalThis.claude?.use?.('room')??null).catch(()=>null)}

// The Node launcher answers online.json when it was started for other devices (--lan or a public host).
let serverKind=null;
export const findServer=()=>serverKind||=(typeof location==='undefined'||!location.protocol.startsWith('http')?Promise.resolve('peer'):fetch('online.json',{cache:'no-store'}).then(r=>r.ok?r.json():null).then(j=>j?.rooms===true?'server':'peer').catch(()=>'peer'));

export class Net{
  constructor(on){this.on=on;this.room=null;this.last=0;this.link=null;this.clock=new Clock();this.racing=false;this.at=0}
  async open(first){
    this.close();const mine=this.ticket={};this.clock=new Clock();
    const api=await findRoom();if(this.ticket!==mine)return;
    const kind=this.kind=api?'claude':await findServer();if(this.ticket!==mine)return;
    this.link=kind==='claude'?new ClaudeLink(this,api):kind==='server'?new SocketLink(this):new PeerLink(this);
    this.link.open(first);
  }
  receive(m){
    if(m.t==='room'){this.room=m;this.racing=false}
    if(m.t==='start'){this.at=null;this.racing=true}
    if((m.t==='go'||m.t==='resumed')&&Number.isFinite(m.at))this.at=m.at;
    this.on(m);
  }
  send(m){this.link?.send(m)}
  close(){this.ticket=null;const l=this.link;this.link=null;this.room=null;this.racing=false;l?.close()}
  // Seconds since the lights went out, on the clock everyone shares. Negative during the countdown.
  raceTime(){return this.at===null?-9:(this.clock.now()-this.at)/1000}
  publish(race,now){if(now-this.last<33)return;this.last=now;this.send({t:'state',...packState(race)})}
}
