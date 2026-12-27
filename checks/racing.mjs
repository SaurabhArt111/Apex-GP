import {Race,tracks,clamp} from '../dist/simulation.js';
import assert from 'node:assert/strict';
let names=[{name:"Driver 01",color:0,num:7},{name:"Driver 02",color:1,num:21}];
for(let t of tracks){
 for(let mode=0;mode<3;mode++){
  let race=new Race({mode,track:t.id,skill:1,assist:2,laps:2,ai:7,camera:0,ghost:1},names);
  let sawGhost=false;
  assert.equal(race.total,[8,1,9][mode]);
  for(let i=0;i<30000&&!race.done;i++){
   race.step(.01,race.humans.map(c=>({gas:1,brake:0,steer:clamp(-c.d*.02,-1,1),boost:!!(i%800<90)})));
   if(race.ghostFrame())sawGhost=true;
   assert(race.cars.every(c=>Number.isFinite(c.s)&&Math.abs(c.d)<13.56&&c.v>=0&&c.energy>=0&&c.energy<=100));
   assert.equal(new Set(race.order.map(c=>c.rank)).size,race.total);
  }
  if(race.trial){assert(sawGhost);assert(race.bestRun.frames.length>350)}
  assert(race.done);assert(race.humans.every(c=>c.finish>0&&c.lap===2));
  console.log(t.name,['race','time trial','split'][mode],race.humans.map(c=>Math.round(c.finish)+'s P'+c.rank).join(' / '));
 }
}
const r=new Race({track:0,mode:2,skill:0,assist:1,ai:0,laps:1,manual:1},names);
let a={gas:1,brake:0,steer:0},b={gas:0,brake:0,steer:0};
for(let i=0;i<900;i++)r.step(.01,[a,b]);
assert.equal(r.humans[1].v,0);
assert(r.humans[0].v*3.6<90);
r.shift(r.humans[0],1);
for(let i=0;i<110;i++)r.step(.01,[{...a,boost:true,steer:-1},b]);
assert(r.humans[0].v*3.6>95&&r.humans[0].energy<100&&r.humans[0].d<2);
r.reset(r.humans[0]);assert.equal(r.humans[0].d,0);
console.log("Individual controls, boost, manual gears and recovery passed");
