// Room server for online races. No third-party packages: a minimal WebSocket implementation and a relay.
// Each player's browser drives its own car (no input lag); the room host also drives the AI cars.
import {createHash} from 'node:crypto';

const MAX_PLAYERS=4, MAX_FRAME=16384, rooms=new Map();
const int=(v,a,b,fallback)=>Number.isInteger(v)&&v>=a&&v<=b?v:fallback;
const pick=(v,list,fallback)=>list.includes(v)?v:fallback;
const driver=m=>({name:String(m.name||'Driver').slice(0,13),color:int(m.color,0,7,0),num:int(m.num,1,99,7)});
const options=(m,o={track:0,laps:3,ai:5,skill:1})=>({track:int(m.track,0,2,o.track),laps:pick(m.laps,[1,2,3,5,10],o.laps),ai:pick(m.ai,[0,3,5,7,9],o.ai),skill:int(m.skill,0,2,o.skill)});

function frame(data,opcode=1){
  const n=data.length;
  const head=n<126?Buffer.from([128|opcode,n]):n<65536?Buffer.from([128|opcode,126,n>>8,n&255]):null;
  return Buffer.concat([head,data]);
}
const send=(p,msg)=>{if(!p.socket.destroyed)p.socket.write(frame(Buffer.from(JSON.stringify(msg))))};
const roomInfo=room=>room.players.forEach(p=>send(p,{t:'room',code:room.code,you:room.players.indexOf(p),host:room.players[0]===p,started:room.started,opts:room.opts,players:room.players.map(q=>q.driver)}));

function newCode(){
  const abc='ABCDEFGHJKLMNPQRSTUVWXYZ';
  let code;
  do code=Array.from({length:4},()=>abc[Math.random()*abc.length|0]).join('');while(rooms.has(code));
  return code;
}
function leave(player){
  const room=player.room;if(!room)return;
  player.room=null;
  const wasHost=room.players[0]===player;
  room.players.splice(room.players.indexOf(player),1);
  if(!room.players.length){rooms.delete(room.code);return}
  if(room.started&&player.car!==undefined){
    for(const p of room.players){
      send(p,{t:'gone',id:player.car});
      if(wasHost&&p===room.players[0])send(p,{t:'host'});
    }
    player.car=undefined;
  }else roomInfo(room);
}
function handle(player,m){
  const room=player.room;
  if(m.t==='create'){
    leave(player);
    const next={code:newCode(),players:[player],opts:options(m.opts||{}),started:false};
    rooms.set(next.code,next);player.room=next;player.driver=driver(m);roomInfo(next);
  }else if(m.t==='join'){
    leave(player);
    const next=rooms.get(String(m.code||'').toUpperCase());
    if(!next)return send(player,{t:'error',msg:'No room with that code'});
    if(next.started)return send(player,{t:'error',msg:'That race has already started'});
    if(next.players.length>=MAX_PLAYERS)return send(player,{t:'error',msg:'Room is full'});
    next.players.push(player);player.room=next;player.driver=driver(m);roomInfo(next);
  }else if(!room)return;
  else if(m.t==='leave')leave(player);
  else if(m.t==='options'&&room.players[0]===player&&!room.started){room.opts=options(m,room.opts);roomInfo(room)}
  else if(m.t==='start'&&room.players[0]===player&&!room.started){
    room.started=true;
    room.players.forEach((p,i)=>p.car=i);
    room.humans=room.players.length;
    room.players.forEach((p,i)=>send(p,{t:'start',you:i,host:i===0,opts:room.opts,drivers:room.players.map(q=>q.driver)}));
  }else if(m.t==='lobby'&&room.players[0]===player&&room.started){
    room.started=false;roomInfo(room);
  }else if(m.t==='state'&&room.started&&Array.isArray(m.cars)){
    // A player may only report their own car; the host may also report AI cars.
    const host=room.players[0]===player;
    const cars=m.cars.slice(0,16).filter(c=>Array.isArray(c)&&c.length===13&&c.every(v=>v===null||Number.isFinite(v))&&(c[0]===player.car||host&&c[0]>=room.humans));
    if(cars.length)for(const p of room.players)if(p!==player)send(p,{t:'state',cars});
  }
}
export function attachRooms(server){
  server.on('upgrade',(req,socket)=>{
    const key=req.headers['sec-websocket-key'];
    let sameSite=false;
    try{sameSite=new URL(req.headers.origin).host===req.headers.host}catch{}
    if(req.url!=='/ws'||!key||!sameSite){socket.destroy();return}
    const accept=createHash('sha1').update(key+'258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
    socket.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: '+accept+'\r\n\r\n');
    socket.setNoDelay(true);
    const player={socket,room:null};
    let buffer=Buffer.alloc(0);
    const drop=()=>{leave(player);socket.destroy()};
    socket.on('data',chunk=>{
      buffer=Buffer.concat([buffer,chunk]);
      while(buffer.length>=2){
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
        try{const m=JSON.parse(data);if(m&&typeof m==='object')handle(player,m)}catch{return drop()}
      }
    });
    socket.on('error',drop);socket.on('close',drop);
  });
}
