// Real room server, real sockets: shared clock, prediction under lag, dropped connection, quiet host and matching results.
import assert from 'node:assert';
import {createServer} from 'node:http';
import {attachRooms} from '../server/rooms.mjs';
import {Race} from '../dist/simulation.js';
import {applyState,packState,Net,findRoom} from '../dist/net.js';

const server=createServer();attachRooms(server);
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const host='127.0.0.1:'+server.address().port,sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function until(test,what){for(let i=0;i<900;i++){if(test())return;await sleep(5)}throw new Error('timed out: '+what)}
function client(first){
  const c={log:[]};
  c.connect=m=>{
    const ws=c.ws=new WebSocket('ws://'+host+'/ws',{headers:{origin:'http://'+host}});
    ws.onopen=()=>c.send(m);
    ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.t==='token')c.token=m.token;if(m.t!=='state')c.log.push(m);else if(c.race)c.lag?setTimeout(()=>applyState(c.race,m),c.lag):applyState(c.race,m)};
  };
  c.send=m=>c.ws.send(JSON.stringify(m));c.last=t=>c.log.filter(m=>m.t===t).at(-1);c.connect(first);return c;
}
const a=client({t:'create',name:'Asha',color:0,num:7,opts:{track:0,laps:1,ai:3,skill:1,open:1}});
await until(()=>a.last('room'),'create');
const b=client({t:'quick',name:'Zed',color:1,num:21});
await until(()=>b.last('room')?.players.length===2,'quick match finds the public room');
a.send({t:'options',guide:2,laps:7,pits:1,level:.9,skill:4});
await until(()=>b.last('room')?.opts?.guide===2&&b.last('room').opts.pits===1&&b.last('room').opts.level===.9&&b.last('room').opts.laps===7,'AMG and pit strategy reach other driver');
a.send({t:'options',guide:1,laps:1,pits:0});
await until(()=>b.last('room')?.opts?.guide===1&&b.last('room').opts.laps===1&&b.last('room').opts.pits===0,'reset before sprint');
console.log('Room host shared safety car and pit settings successfully');
const stray=client({t:'join',code:'ZZZZ'});await until(()=>stray.last('error'),'bad code');stray.ws.close();
a.send({t:'start'});
await until(()=>a.last('start')&&b.last('start'),'start');
assert.equal(a.last('start').at,null,'nobody starts before the others have loaded');
a.send({t:'load',p:1});b.send({t:'load',p:.5});await until(()=>a.last('loading')?.list?.length===2,'loading progress reaches everyone');
await sleep(300);assert(!a.last('go'),'the lights wait for the slowest player');
b.send({t:'load',p:1});await until(()=>a.last('go')&&b.last('go'),'go');
assert.equal(a.last('go').at,b.last('go').at,'both get the same start time');
for(const c of [a,b]){
  const m=c.last('start');c.me=m.you;
  c.race=new Race({assist:2,manual:0,cam:0,mode:0,...m.opts,humans:2},m.drivers);c.race.count=0;
  c.race.owned=new Set(c.race.cars.filter(o=>o.id===m.you||m.host&&!o.human).map(o=>o.id));
}
await sleep(Math.max(0,a.last('go').at-Date.now()));
// 70 ms of lag each way, in real time: how far is each remote car from where its owner really has it, and does it move evenly?
a.lag=b.lag=70;let worst=0,snap=0,lastPub=0;
const t0=Date.now(),drive=c=>({[c.me]:{gas:1,brake:0,steer:c.me?.05*Math.sin(c.race.t):0}});
while(Date.now()-t0<7000){
  const want=(Date.now()-t0)/1000;
  for(const c of [a,b])while(c.race.t<want){const o=c.race.cars[1-c.me],s=o.s;c.race.step(.01,drive(c));if(c.race.t>2)snap=Math.max(snap,Math.abs(o.s-s-o.v*.01))}
  if(want-lastPub>.033){lastPub=want;for(const c of [a,b])c.send({t:'state',...packState(c.race)})}
  if(want>2)for(const [x,y] of [[a,b],[b,a]])worst=Math.max(worst,Math.abs(x.race.cars[y.me].s-y.race.cars[y.me].s));
  await sleep(4);
}
console.log('70 ms lag: remote car within '+worst.toFixed(2)+' m of its owner, largest correction in one step '+(snap*100).toFixed(1)+' cm');
assert(worst<2.5&&snap<.3);
// B's Wi-Fi drops, then B comes back to the same car.
b.ws.close();await until(()=>a.last('away')?.id===1,'away');
b.connect({t:'resume',token:b.token});await until(()=>b.last('resumed')&&a.last('back')?.id===1,'resume');
// A (host) goes quiet, so B is asked to drive the AI.
const beat=setInterval(()=>b.send({t:'state',...packState(b.race)}),100);
await until(()=>b.last('host')&&a.last('unhost'),'quiet host replaced');clearInterval(beat);
b.race.cars.forEach(c=>!c.human&&b.race.owned.add(c.id));a.race.owned=new Set([0]);
a.lag=b.lag=0;
for(let tick=0;tick<60000&&!(a.race.done&&b.race.done);tick++){
  for(const c of [a,b])c.race.step(.01,{[c.me]:{gas:1,brake:0,steer:0}});
  if(tick%5===0)for(const [x,y] of [[a,b],[b,a]])applyState(y.race,JSON.parse(JSON.stringify(packState(x.race))));
}
for(let i=0;i<3000;i++)for(const c of [a,b])c.race.lap2=true,c.race.step(.01,{});
for(const [x,y] of [[a,b],[b,a]]){x.race.t+=.01;applyState(y.race,packState(x.race))}
assert(a.race.done&&b.race.done,'both races finish');
for(let i=0;i<2;i++)assert(Math.abs(a.race.cars[i].finish-b.race.cars[i].finish)<.01,'finish time of car '+i+' matches');
// A cheat that jumps forward or drives someone else's car is not passed on.
let heard=0;a.ws.onmessage=e=>{if(JSON.parse(e.data).t==='state')heard++};
const row=[1,1e5,0,50,0,0,5,0,0,0,0,null,0,0];
b.send({t:'state',rt:8,cars:[row]});b.send({t:'state',rt:8,cars:[[0,...row.slice(1)]]});await sleep(80);assert.equal(heard,0);
a.ws.close();b.ws.close();server.close();server.closeAllConnections();
assert.equal(await findRoom(),null);
console.log('Online: quick match, shared clock, reconnect, host hand-over, cheat filter and matching results passed');
process.exit(0);
