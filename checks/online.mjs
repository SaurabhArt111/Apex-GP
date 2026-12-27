// Two players over the real room server: same finish order and times, and the host role moves on if the host leaves.
import assert from 'node:assert';
import {createServer} from 'node:http';
import {attachRooms} from '../server/rooms.mjs';
import {Race} from '../dist/simulation.js';
import {applyState,Net} from '../dist/net.js';

const server=createServer();attachRooms(server);
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const host='127.0.0.1:'+server.address().port;
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function until(test){for(let i=0;i<400;i++){if(test())return;await sleep(5)}throw new Error('timed out')}
function client(){
  const c={log:[],ws:new WebSocket('ws://'+host+'/ws',{headers:{origin:'http://'+host}})};
  c.ws.onmessage=e=>{const m=JSON.parse(e.data);c.log.push(m);if(m.t==='state'&&c.race)applyState(c.race,m.cars);if(m.t==='gone'&&c.race)c.race.cars[m.id].gone=true;if(m.t==='host')c.isHost=true};
  c.send=m=>c.ws.send(JSON.stringify(m));
  c.last=t=>c.log.filter(m=>m.t===t).at(-1);
  return c;
}
const a=client(),b=client();
await until(()=>a.ws.readyState===1&&b.ws.readyState===1);
a.send({t:'create',name:'Asha',color:0,num:7,opts:{track:0,laps:1,ai:3,skill:1}});
await until(()=>a.last('room'));
b.send({t:'join',code:a.last('room').code.toLowerCase(),name:'Zed',color:1,num:21});
await until(()=>a.last('room').players.length===2);
a.send({t:'start'});
await until(()=>a.last('start')&&b.last('start'));
for(const c of [a,b]){
  const m=c.last('start');
  c.race=new Race({assist:2,manual:0,cam:0,mode:0,...m.opts,humans:2},m.drivers);
  c.race.owned=new Set(c.race.cars.filter(o=>o.id===m.you||m.host&&!o.human).map(o=>o.id));
  c.me=m.you;
  c.net=new Net(()=>{});c.net.ws=c.ws;
}
let now=0;
for(let tick=0;tick<60000&&!(a.race.done&&b.race.done);tick++){
  for(const c of [a,b])c.race.step(.01,{[c.me]:{gas:1,brake:0,steer:0}});
  if(tick%4===0){now+=40;a.net.publish(a.race,now);b.net.publish(b.race,now);await sleep(1)}
}
await sleep(100);
for(const c of [a,b]){a.net.last=b.net.last=0;c.net.publish(c.race,now+=40)}
await sleep(100);
assert(a.race.done&&b.race.done,'both races finish');
for(let i=0;i<5;i++)assert(Math.abs(a.race.cars[i].finish-b.race.cars[i].finish)<.01,'finish time of car '+i+' matches');
a.ws.close();
await until(()=>b.isHost&&b.last('gone')?.id===0);
b.ws.close();server.close();
console.log('Online room: two players, matching results and host hand-over passed');
