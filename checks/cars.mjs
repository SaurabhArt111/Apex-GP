// Every car is different, and every car can win. Players who go silent never block the road.
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {Race,tracks} from '../dist/simulation.js';
import {CARS,RATINGS,rating} from '../dist/cars.js';
const sum=CARS.map(()=>0),list=[0,3,8,13,17,22];
for(const t of list){
 const laps=CARS.map((_,car)=>{const r=new Race({track:t,mode:0,laps:2,ai:0,skill:1,assist:2,camera:0},[{name:'a',color:0,num:1,car}]),c=r.cars[0];r.count=0;let n=0;
  while(!c.finish&&n++<60000){const p=r.track.sample(c.s+20);r.step(.01,[{steer:0,gas:1,brake:0,boost:c.energy>30&&Math.abs(p.k)<.002,touch:true}])}assert(c.finish);return c.last});
 const mean=laps.reduce((a,b)=>a+b)/laps.length;laps.forEach((v,i)=>sum[i]+=v/mean-1);
}
const gap=sum.map(v=>v/list.length*100);assert(Math.max(...gap)-Math.min(...gap)<1.6,'car balance '+gap.map(v=>v.toFixed(2)));
console.log('Lap time by car against the average: '+CARS.map((c,i)=>c.id+' '+(gap[i]>0?'+':'')+gap[i].toFixed(2)+'%').join(', '));
assert(new Set(CARS.map(c=>RATINGS.map(([k])=>rating(c,k)).join())).size===CARS.length,'two cars have the same ratings');
for(const c of CARS)assert(existsSync(new URL('../dist/car-'+(c.base||c.id)+'.bin',import.meta.url)),c.id);
{
 // The host stops sending. On the other phone his car keeps racing along and can be driven through.
 const r=new Race({track:0,mode:0,laps:3,ai:0,skill:1,assist:2,camera:0,humans:2},[{name:'a',color:0,num:1},{name:'b',color:1,num:2}]);r.count=0;r.owned=new Set([0]);
 const [a,b]=r.cars;for(let i=0;i<1500;i++)r.step(.01,{0:{steer:0,gas:1,brake:0,touch:true}});
 assert(b.v>15,'silent car stopped at '+b.v);b.s=a.s+7;b.d=a.d;b.v=0;const v=a.v;r.step(.01,{0:{steer:0,gas:1,brake:0,touch:true}});assert(a.v>v-2);
 console.log('A silent player keeps rolling and never blocks the road');
}
{
 // One stopped car on the racing line must not hold up the field.
 const r=new Race({track:3,mode:0,laps:1,ai:7,skill:1,assist:2,camera:0},[{name:'a',color:0,num:1}]);r.count=0;let n=0;
 while(r.cars.slice(1).some(c=>!c.finish)&&n++<40000)r.step(.01,[{steer:0,gas:0,brake:1}]);assert(r.cars.slice(1).every(c=>c.finish),'AI stuck');
 console.log('AI drivers get past a stopped car');
}
