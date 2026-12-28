// WebSocket front door for the race rooms. No third-party packages. The rules live in dist/rooms-core.js.
import {createHash} from 'node:crypto';
import {createRooms} from '../dist/rooms-core.js';

const MAX_FRAME=16384;
function frame(data,opcode=1){
  const n=data.length;
  const head=n<126?Buffer.from([128|opcode,n]):n<65536?Buffer.from([128|opcode,126,n>>8,n&255]):null;
  if(!head)throw new Error('message too large');
  return Buffer.concat([head,data]);
}
export function attachRooms(server){
  const conns=new Set(),{handle,drop:lose,watch:check}=createRooms();
  const watch=setInterval(()=>{
    const now=Date.now();
    for(const c of conns){if(now-c.alive>15000)c.drop();else if(!c.socket.destroyed)c.socket.write(frame(Buffer.alloc(0),9))}
    check();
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
    const conn={socket,alive:Date.now()};
    conn.player={room:null,heard:0,link:conn,cut:()=>socket.destroy(),tx:msg=>{
      // A player on a slow line skips old positions rather than falling further and further behind.
      if(socket.destroyed||msg.t==='state'&&socket.writableLength>65536)return;
      socket.write(frame(Buffer.from(JSON.stringify(msg))));
    }};
    let buffer=Buffer.alloc(0),over=false;
    const drop=conn.drop=()=>{
      if(over)return;over=true;conns.delete(conn);socket.destroy();
      lose(conn.player,conn);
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
