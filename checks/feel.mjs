// Crash push and phone driving.
import assert from 'node:assert/strict';
import {Race,tracks} from '../dist/simulation.js';
const drivers=[{name:'A',color:0,num:7},{name:'B',color:1,num:8}];
{
 // A 290 km/h car runs into one doing 100 km/h.
 const r=new Race({track:0,mode:2,laps:3,ai:0,skill:1,assist:0,camera:0},drivers);r.count=0;const [a,b]=r.cars;
 a.s=200;b.s=206;a.d=b.d=0;a.v=80;b.v=28;const before=b.v,x=b.d;let most=0;
 for(let i=0;i<150;i++){r.step(.01,[{steer:0,gas:0,brake:0},{steer:0,gas:0,brake:0}]);most=Math.max(most,b.v-before)}
 assert(most<4,'pushed car gained '+most);assert(a.v<=b.v+3);assert(Math.abs(b.d-x)<.6);
 console.log('Rear hit with 187 km/h difference: the car in front gains '+(most*3.6).toFixed(1)+' km/h');
}
{
 // Into the wall at a shallow and at a steep angle: no throw back across the road.
 for(const yaw of [.12,.45]){const r=new Race({track:0,mode:0,laps:3,ai:0,skill:1,assist:0,camera:0},drivers);r.count=0;const c=r.cars[0];c.s=200;c.d=12.5;c.v=75;c.yaw=yaw;let back=0;
  for(let i=0;i<60;i++){r.step(.01,[{steer:0,gas:0,brake:0}]);back=Math.max(back,13.55-c.d>1.1&&i>20?13.55-c.d:0)}assert(back<1.6,'thrown back '+back)}
 console.log('Wall contact slides along the barrier');
}
let worst=0,name='';
for(const t of tracks){
 // Hands off: automatic gas, guided driving, no steering at all.
 const r=new Race({track:t.id,mode:0,laps:1,ai:0,skill:1,assist:2,camera:0},drivers),c=r.cars[0];r.count=0;let off=0,n=0;
 while(!c.finish&&n<40000){r.step(.01,[{steer:0,gas:1,brake:0,touch:true}]);if(Math.abs(c.d)>9.35)off++;n++}
 assert(c.finish,t.name);const share=off/n;if(share>worst){worst=share;name=t.name}
}
console.log('Phone default, thumbs off the steering: every circuit can be finished, most time off the road '+(worst*100).toFixed(1)+'% ('+name+')');
