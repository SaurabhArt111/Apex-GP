// Room server for online races. No third-party packages: a small WebSocket implementation and the race rooms.
// It keeps the shared race clock, checks every report, holds the seat of a player whose connection drops,
// and hands the AI cars to another player if the host goes quiet.
import {createHash,randomBytes} from 'node:crypto';
import {cleanCars,cleanDriver,cleanOptions,fitAI,newCode,MAX_PLAYERS} from '../dist/net.js';

const MAX_FRAME=16384,HOLD=20000,COUNTDOWN=5000,rooms=new Map(),tokens=new Map();
function frame(data,opcode=1){
  const n=data.length;
  const head=n<126?Buffer.from([128|opcode,n]):n<65536?Buffer.from([128|opcode,126,n>>8,n&255]):null;
  if(!head)throw new Error('message too large');
  return Buffer.concat([head,data]);
}
const send=(p,msg)=>{
  const s=p.socket;if(!s||s.destroyed)return;
  // A player on a slow line skips old positions rather than falling further and further behind.
  if(msg.t==='state'&&s.writableLength>65536)return;
  s.write(frame(Buffer.from(JSON.stringify(msg))));
};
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
  player.token=randomBytes(16).toString('hex');tokens.set(player.token,player);
  send(player,{t:'token',token:player.token});roomInfo(room);
}
function create(player,m){
  let code;do code=newCode();while(rooms.has(code));
  const room={code,players:[],host:player,opts:cleanOptions(m.opts),started:false,at:0};
  rooms.set(code,room);enter(room,player,m);
}
function handle(conn,m){
  let player=conn.player;
  if(m.t==='ping')return send(player,{t:'pong',c:m.c,s:Date.now()});
  if(m.t==='resume'){
    const back=tokens.get(String(m.token));
    if(!back?.room)return send(player,{t:'error',msg:'That race is over'});
    if(back.socket!==player.socket)back.socket?.destroy();
    clearTimeout(back.hold);back.socket=player.socket;back.away=false;back.heard=Date.now();conn.player=back;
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
  else if(m.t==='options'&&host&&!room.started){room.opts=cleanOptions(m,room.opts);roomInfo(room)}
  else if(m.t==='start'&&host&&!room.started){
    room.started=true;room.at=Date.now()+COUNTDOWN;room.humans=room.players.length;
    const opts=fitAI(room.opts,room.humans);
    room.players.forEach((p,i)=>{p.car=i;p.track=null;p.heard=Date.now()});
    room.players.forEach((p,i)=>send(p,{t:'start',you:i,host:p===room.host,at:room.at,opts,drivers:room.players.map(q=>q.driver)}));
  }else if(m.t==='lobby'&&host&&room.started){
    room.started=false;
    for(const p of room.players.filter(p=>p.away))leave(p);
    roomInfo(room);
  }else if(m.t==='state'&&room.started&&Number.isFinite(m.rt)){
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
export function attachRooms(server){
  const conns=new Set();
  const watch=setInterval(()=>{
    const now=Date.now();
    for(const c of conns){if(now-c.alive>15000)c.drop();else if(!c.player.socket.destroyed)c.player.socket.write(frame(Buffer.alloc(0),9))}
    for(const room of rooms.values())if(room.started&&now>room.at&&now-room.host.heard>2500&&room.players.some(p=>p!==room.host&&now-p.heard<1500))passHost(room);
  },1000);
  watch.unref();server.on('close',()=>clearInterval(watch));
  server.on('upgrade',(req,socket)=>{
    const key=req.headers['sec-websocket-key'];
    let sameSite=false;
    try{sameSite=new URL(req.headers.origin).host===req.headers.host}catch{}
    if(req.url!=='/ws'||!key||!sameSite){socket.destroy();return}
    const accept=createHash('sha1').update(key+'258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
    socket.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: '+accept+'\r\n\r\n');
    socket.setNoDelay(true);
    const conn={player:{socket,room:null,heard:0},alive:Date.now()};
    let buffer=Buffer.alloc(0),over=false;
    const drop=conn.drop=()=>{
      if(over)return;over=true;conns.delete(conn);socket.destroy();
      const p=conn.player,room=p.room;
      if(p.socket!==socket)return;
      if(room?.started){
        // Keep the seat for a moment: Wi-Fi drops and phone calls should not end someone's race.
        p.away=true;all(room,{t:'away',id:p.car},p);p.hold=setTimeout(()=>leave(p),HOLD);p.hold.unref();
        if(room.host===p)passHost(room);
        if(room.players.every(q=>q.away))room.players.slice().forEach(leave);
      }else leave(p);
    };
    conns.add(conn);
    socket.on('data',chunk=>{
      conn.alive=Date.now();
      buffer=buffer.length?Buffer.concat([buffer,chunk]):chunk;
      while(buffer.length>=2&&!over){
        const opcode=buffer[0]&15, fin=buffer[0]&128, masked=buffer[1]&128;
        let length=buffer[1]&127, offset=2;
        if(length===126){if(buffer.length<4)return;length=buffer.readUInt16BE(2);offset=4}
        if(!fin||!masked||length===127||length>MAX_FRAME)return drop();
        if(buffer.length<offset+4+length)return;
        const mask=buffer.subarray(offset,offset+4), data=Buffer.from(buffer.subarray(offset+4,offset+4+length));
        for(let i=0;i<data.length;i++)data[i]^=mask[i&3];
        buffer=buffer.subarray(offset+4+length);
        if(opcode===8)return drop();
        if(opcode===9){socket.write(frame(data.subarray(0,125),10));continue}
        if(opcode!==1)continue;
        try{const m=JSON.parse(data);if(m&&typeof m==='object')handle(conn,m)}catch{return drop()}
      }
    });
    socket.on('error',drop);socket.on('close',drop);
  });
}
