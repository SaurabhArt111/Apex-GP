// Race rooms: who is in, who hosts, the shared start time and which reports to trust.
// The same code runs inside the Node server and, for internet rooms without a server, inside the host's own browser.
import {cleanCars,cleanDriver,cleanOptions,fitAI,newCode,MAX_PLAYERS} from './net.js';

export const HOLD=20000,COUNTDOWN=4600,LOADTIME=30000;
const token=()=>{const a=new Uint8Array(16);crypto.getRandomValues(a);return Array.from(a,x=>x.toString(16).padStart(2,'0')).join('')};
// Each player object needs tx(message), and may have cut() to close an old connection.
export function createRooms(){
const rooms=new Map(),tokens=new Map(),send=(p,msg)=>p.tx?.(msg);
const all=(room,msg,but)=>room.players.forEach(p=>p!==but&&send(p,msg));
const roomInfo=room=>room.players.forEach((p,i)=>send(p,{t:'room',code:room.code,you:i,host:room.host===p,started:room.started,opts:room.opts,players:room.players.map(q=>q.driver)}));
const list=()=>[...rooms.values()].filter(r=>!r.started&&r.opts.open&&r.players.length<MAX_PLAYERS).slice(0,20).map(r=>({code:r.code,n:r.players.length,track:r.opts.track,host:r.host.driver.name}));

function passHost(room){
  const next=room.players.find(p=>p!==room.host&&!p.away&&Date.now()-p.heard<1500)||room.players.find(p=>!p.away&&p!==room.host);
  if(!next)return false;
  const old=room.host;room.host=next;
  if(room.players.includes(old))send(old,{t:'unhost'});
  send(next,{t:'host'});return true;
}
function leave(player){
  const room=player.room;if(!room)return;
  player.room=null;clearTimeout(player.hold);tokens.delete(player.token);
  const i=room.players.indexOf(player);if(i>=0)room.players.splice(i,1);
  if(!room.players.length){rooms.delete(room.code);return}
  if(room.started){
    if(room.host===player&&!passHost(room))room.host=room.players[0];
    if(player.car!==undefined)all(room,{t:'gone',id:player.car});
  }else{if(room.host===player)room.host=room.players[0];roomInfo(room)}
}
function enter(room,player,m){
  room.players.push(player);player.room=room;player.driver=cleanDriver(m);player.car=undefined;
  player.token=token();tokens.set(player.token,player);
  send(player,{t:'token',token:player.token});roomInfo(room);
}
function create(player,m){
  let code;if(/^[A-Z]{4}$/.test(m.code)&&!rooms.has(m.code))code=m.code;else do code=newCode();while(rooms.has(code));
  const room={code,players:[],host:player,opts:cleanOptions(m.opts),started:false,at:0};
  rooms.set(code,room);enter(room,player,m);
}
// The lights only start when everyone has finished loading, or after half a minute.
function ready(room,force){
  if(!room.started||room.go)return;
  if(!force&&room.players.some(p=>!p.away&&!(p.load>=1)))return;
  room.go=true;room.at=Date.now()+COUNTDOWN;room.players.forEach(p=>{p.heard=Date.now();p.track=null});all(room,{t:'go',at:room.at});
}
function handle(conn,m){
  let player=conn.player;
  if(m.t==='ping')return send(player,{t:'pong',c:m.c,s:Date.now()});
  if(m.t==='resume'){
    const back=tokens.get(String(m.token));
    if(!back?.room)return send(player,{t:'error',msg:'That race is over'});
    if(back.tx!==player.tx)back.cut?.();
    clearTimeout(back.hold);back.tx=player.tx;back.cut=player.cut;back.link=player.link;back.away=false;back.heard=Date.now();conn.player=back;
    all(back.room,{t:'back',id:back.car},back);
    send(back,{t:'resumed',at:back.room.at,host:back.room.host===back});return;
  }
  const room=player.room,host=room?.host===player;
  if(m.t==='list')send(player,{t:'rooms',rooms:list()});
  else if(m.t==='create'){leave(player);create(player,m)}
  else if(m.t==='quick'){leave(player);const r=rooms.get(list()[0]?.code);r?enter(r,player,m):create(player,m)}
  else if(m.t==='join'){
    leave(player);
    const next=rooms.get(String(m.code||'').toUpperCase());
    if(!next)return send(player,{t:'error',msg:'No room with that code'});
    if(next.started)return send(player,{t:'error',msg:'That race has already started'});
    if(next.players.length>=MAX_PLAYERS)return send(player,{t:'error',msg:'Room is full'});
    enter(next,player,m);
  }else if(!room)return;
  else if(m.t==='leave')leave(player);
  else if(m.t==='driver'&&!room.started){player.driver=cleanDriver(m);roomInfo(room)}
  else if(m.t==='options'&&host&&!room.started){room.opts=cleanOptions(m,room.opts);roomInfo(room)}
  else if(m.t==='start'&&host&&!room.started){
    room.started=true;room.go=false;room.at=null;room.since=Date.now();room.humans=room.players.length;
    const opts=fitAI(room.opts,room.humans);
    room.players.forEach((p,i)=>{p.car=i;p.track=null;p.load=0;p.heard=Date.now()});
    room.players.forEach((p,i)=>send(p,{t:'start',you:i,host:p===room.host,at:room.at,opts,drivers:room.players.map(q=>q.driver)}));
  }else if(m.t==='load'&&room.started){
    player.load=Math.max(0,Math.min(1,+m.p||0));all(room,{t:'loading',list:room.players.map(p=>p.load||0)});ready(room);
  }else if(m.t==='lobby'&&host&&room.started){
    room.started=false;
    for(const p of room.players.filter(p=>p.away))leave(p);
    roomInfo(room);
  }else if(m.t==='state'&&room.go&&room.started&&Number.isFinite(m.rt)){
    const now=Date.now();player.heard=now;
    // The race clock is the server's. A report from the future, or a car that covered an impossible distance, is dropped.
    if(m.rt>(now-room.at)/1000+1)return;
    const cars=cleanCars(m.cars,id=>id===player.car||host&&Number.isInteger(id)&&id>=room.humans).filter(c=>{
      if(c[0]!==player.car)return true;
      const p=player.track,ok=!p||c[1]-p.s<=110*Math.max(.05,m.rt-p.rt)+12;
      if(ok)player.track={s:c[1],rt:m.rt};
      return ok;
    });
    if(cars.length)all(room,{t:'state',rt:m.rt,cars},player);
  }
}
// The connection behind a player ended. During a race the seat is kept for a moment.
function drop(player,link){
  if(player.link!==link)return;
  const room=player.room;
  if(room?.started){
    player.away=true;ready(room);all(room,{t:'away',id:player.car},player);player.hold=setTimeout(()=>leave(player),HOLD);player.hold.unref?.();
    if(room.host===player)passHost(room);
    if(room.players.every(q=>q.away))room.players.slice().forEach(leave);
  }else leave(player);
}
function watch(){const now=Date.now();for(const room of rooms.values())if(room.started&&!room.go){if(now-room.since>LOADTIME)ready(room,true)}else if(room.started&&now>room.at&&now-room.host.heard>2500&&room.players.some(p=>p!==room.host&&now-p.heard<1500))passHost(room)}
return {handle,drop,watch,rooms};
}
