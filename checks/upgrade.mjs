import assert from 'node:assert/strict';
import {Race,tracks} from '../dist/simulation.js';
import {ReplayTape} from '../dist/replay.js';
import {Renderer} from '../dist/world.js';
import {proximity} from '../dist/telemetry.js';
import {PerspectiveCamera} from '../dist/lib/three.js';
import {cleanOptions,applyState,packState} from '../dist/net.js';
import {readFileSync,existsSync} from 'node:fs';
const names=[{name:'A',color:0,num:7},{name:'B',color:1,num:21}];
const config={mode:2,track:0,laps:2,ai:0,skill:3,assist:2,radar:1,camera:0};
assert.equal(cleanOptions(config).skill,3);
const r=new Race(config,names);r.count=0;
const [a,b]=r.cars;
a.s=3;a.d=0;b.s=r.track.L+2;b.d=2;
assert.deepEqual(proximity(r,a),[0,2]);assert.deepEqual(proximity(r,b),[2,0]);
b.away=true;assert.deepEqual(proximity(r,a),[0,0]);b.away=false;
b.s=-6;b.v=40;assert.deepEqual(proximity(r,a),[0,1]);
const tape=new ReplayTape(r);
for(let i=0;i<=2100;i++){
 r.t=i*.05;b.s=i*.75;b.v=15;tape.capture(r);
}
assert.equal(tape.length,90);assert.equal(tape.first,15);
let copy=tape.create(r);
assert.equal(tape.sample(copy,0,1,0).s,225);
assert.equal(tape.sample(copy,90,1,0).s,1575);
assert(Math.abs(tape.sample(copy,1.025,1,0).s-240.375)<.001);
assert.equal(b.s,1575);
b.jump=1;b.s=520;r.t+=.05;tape.capture(r);
assert.equal(tape.sample(copy,89.99,1,0).s,1575);
assert.equal(tape.sample(copy,90,1,0).s,520);
console.log('90 second replay, interpolation, reset, live isolation and proximity alerts passed');
for(const track of tracks){
 const race=new Race({...config,mode:1,track:track.id},names);race.count=0;
 const car=race.cars[0];
 for(let i=0;i<45000&&!race.done;i++)race.step(.01,[{gas:1,brake:0,steer:0}]);
 assert.equal(car.times.length,2);
 for(const item of car.times){
  assert(item.split.every(t=>t>0));
  assert(Math.abs(item.split.reduce((a,b)=>a+b,0)-item.lap)<1e-6);
  assert(item.top>120&&item.speeds.length===121);
 }
 const renderer=Object.create(Renderer.prototype);
 renderer.race=race;race.replay=true;race.alpha=1;renderer.camera=new PerspectiveCamera();
 for(const motion of [0,1,2])for(let cam=0;cam<5;cam++){
  race.cfg.motion=motion;car.cam=cam;let V={fresh:true,trauma:0};
  for(let i=0;i<180;i++){
   car.s=track.L*i/180;car.prev=null;car.v=71;car.yaw=.15*Math.sin(i);
   renderer.look(car,V,1600,900,1/60);V.fresh=false;
   assert(renderer.camera.matrixWorld.elements.every(Number.isFinite));
   if(cam===0&&motion===0)assert.equal(renderer.camera.fov,63-6*(1600/900-1.6));
  }
 }
 console.log(track.name,'sector and speed data plus five camera transforms across all motion settings passed');
}
const sources=names.map((_,i)=>{const r=new Race({...config,mode:0,humans:2},names);r.owned=new Set([i]);r.count=0;return r});
const queue=[];let worst=0;
for(let tick=0;tick<680;tick++){
 while(queue[0]?.at===tick){const x=queue.shift();applyState(sources[1-x.id],x.data)}
 for(const [i,r] of sources.entries())r.step(.01,{[i]:{gas:1,steer:0,brake:0}});
 if(tick%4===0&&(tick<400||tick>450))for(const [id,r] of sources.entries())queue.push({at:tick+7,id,data:packState(r)});
 if(tick>200)for(let j=0;j<2;j++)worst=Math.max(worst,Math.abs(sources[0].cars[j].s-sources[1].cars[j].s));
}
console.log('Simulated 70 ms latency and 0.5 s packet interruption, maximum position error',worst.toFixed(2),'m');assert(worst<2.5);
const assets=JSON.parse(readFileSync('dist/sw.js','utf8').match(/const FILES=(\[.*\]);/)[1]);
for(const file of assets)assert(existsSync('dist/'+file));
for(const name of ['replay.js','race.css'])assert(assets.includes(name));
