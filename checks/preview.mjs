import assert from 'node:assert/strict';
import {GRID,CARS} from '../dist/cars.js';
import {Race} from '../dist/simulation.js';
import {newSeason,recordResult,table,CALENDAR} from '../dist/season.js';
import {cleanOptions,cleanDriver} from '../dist/net.js';
import {linkFor,qrImage} from '../dist/invite.js';
assert.equal(GRID.length,11);
const pilot={car:12,name:'Guest',num:7,color:4};
assert.equal(cleanDriver(pilot).car,12);
for(const laps of [5,7,9]){
 assert.equal(cleanOptions({laps}).laps,laps);
}
assert.equal(linkFor('file:///game.html','BETA'),'');
assert.equal(linkFor('http://localhost:8000','BETA'),'');
const link=linkFor('https://example.org/game/?t=2#/online','BETA');
assert.equal(link,'https://example.org/game/#join-BETA');
assert.match(qrImage(link),/viewBox/);
const opts={track:0,mode:0,laps:5,ai:0,skill:1,assist:2,camera:0};
const go={steer:0,gas:1,brake:0,touch:true};
function drive(o,want){
 const race=new Race(o,[pilot,{...pilot,car:4}]);race.count=0;const c=race.cars[0];
 let stationary=0,pit=0,jump=0,side=0,need=0;
 for(let i=0;i<400000&&!race.done;i++){
   const was=[c.v,c.d,c.pit];race.step(.01,[go,go]);if(was[2]&&c.pit){jump=Math.max(jump,Math.abs(c.v-was[0]));side=Math.max(side,Math.abs(c.d-was[1]));need=c.need}
   if(c.pit){pit++;if(c.v<.001)stationary++}
 }
 assert(race.done);
 if(want===0)assert(race.humans.every(c=>c.stops===0));
 if(want){assert(race.humans.every(c=>c.stops>=1),'no stop in '+o.laps+' laps');assert(Math.abs(stationary-need*100)<=3*c.stops+need*100*(c.stops-1)+150,'stop '+stationary);assert(jump<2,'speed jumps '+jump);assert(side<.2,'car jumps sideways '+side)}
 return c.finish;
}
for(const laps of [5,7,9]){
 const base=drive({...opts,laps},0),withPit=drive({...opts,laps,pits:1},1);
 console.log(laps,'laps Costa Veloce, guided. Added time with stops and tyre wear:',(withPit-base).toFixed(2),'s');
}
drive({...opts,laps:2,pits:1},0);
drive({...opts,mode:1,pits:1},0);
drive({...opts,mode:2,ai:5,pits:1},1);
// Stops follow the race, not a lap number: over a few circuits they fall on different laps, and nobody waits until the tyres are gone for good.
{const seen=new Map();let cars=0,stopped=0;
 for(const track of [3,9,17,25,11]){const r=new Race({...opts,track,laps:7,ai:9,skill:2,pits:1},[pilot]);r.count=0;const was=new Map();
  for(let i=0;i<120000&&!r.cars.every(c=>c.finish);i++){r.lap2=true;r.step(.01,[go]);for(const c of r.cars)if(!c.human&&c.stops!==(was.get(c.id)||0)){was.set(c.id,c.stops);seen.set(c.lap,(seen.get(c.lap)||0)+1);stopped++;assert(c.lap<r.laps,'stop after the finish')}}
  cars+=9;assert(r.cars.every(c=>c.finish),r.track.name+' not finished');assert(r.cars.every(c=>c.stops<4),'too many stops')}
 assert(seen.size>=3,'stops all on the same laps');assert(stopped>cars*.5,'hardly anybody stops');
 console.log('AI stops per lap in 7 lap races:',[...seen].sort((a,b)=>a[0]-b[0]).map(([l,n])=>'L'+l+' '+n).join(', '))}
// The player decides: no stop without a call, a call brings the asked tyre, damage makes the stop longer.
{const r=new Race({...opts,laps:9,pits:1,pitcall:1},[pilot]),c=r.cars[0];r.count=0;const run=f=>{let n=0;while(!f()&&n++<90000)r.step(.01,[go]);assert(n<90000)};
 run(()=>c.lap===3);assert.equal(c.stops,0);c.damage=.6;r.callPit(c);const want=c.call-1;assert(want>=0);run(()=>c.stops===1);assert.equal(c.comp,want);assert.equal(c.damage,0);assert(c.need>4,'repair takes time');
 r.callPit(c);r.callPit(c);r.callPit(c);r.callPit(c);assert.equal(c.call,0);run(()=>c.lap===5);assert.equal(c.stops,1)}
// Easy steering for phones keeps the car on the road, whatever the thumb does.
{for(const track of [3,17,9]){const r=new Race({...opts,track,laps:1,assist:1},[pilot]),c=r.cars[0];r.count=0;let off=0;while(!r.done){r.step(.01,[{steer:Math.sin(r.t*.9)>0?1:-1,gas:1,brake:0,touch:true,easy:true}]);if(Math.abs(c.d)>9.35)off++}assert.equal(off,0,r.track.name+' off the road')}}
const season=newSeason(pilot,5,1,1);
for(const [round,track] of CALENDAR.entries()){
 const r=new Race({...opts,field:season.field,track,round,ai:10,pits:1},[pilot]);r.count=0;
 assert.equal(new Set(r.cars.map(c=>c.car)).size,11);
 for(let i=0;i<160000&&r.cars.some(c=>!c.finish);i++){r.lap2=true;r.step(.01,[go])}
 assert(r.cars.every(c=>c.finish)&&r.cars.some(c=>c.stops));
 assert(recordResult(season,round,r.order));assert(!recordResult(season,round,r.order));
 console.log(r.track.name, '11 finishes,',r.cars.filter(c=>c.stops).length,'cars stopped');
}
assert.equal(table(season).reduce((n,c)=>n+c.points,0),505);
console.log('Championship, tyre stops, time trials, two drivers, invites and roster passed');
import {packState,applyState,cleanCars} from '../dist/net.js';
const rules=cleanOptions({track:0,laps:7,ai:3,pits:1,guide:2});
assert.equal(rules.pits,1);assert.equal(rules.guide,2);
const [a,b]=[0,1].map(()=>new Race({...opts,...rules,humans:2},[pilot,{...pilot,car:2}]));
a.count=b.count=0;a.owned=new Set([0,2,3,4]); b.owned=new Set([1]);const car=a.cars[2];car.s=2*a.track.L+a.track.pit.start-60;car.lap=1;car.v=60;car.call=2;
for(let i=0;i<3000&&!(car.pit?.hold>1);i++)a.step(.01,[go]);assert(car.pit.hold>1);
const msg=packState(a);b.t=a.t;msg.cars=cleanCars(msg.cars,()=>true);applyState(b,msg);assert(b.cars[2].pit);b.owned.add(2);for(let j=0;j<1400;j++)b.step(.01,[,go]);assert(b.cars[2].stops===1&&!b.cars[2].pit&&b.cars[2].comp===1);
console.log('Pit timing survived a simulated change of host');

// Nothing solid may stand where a car can be: the tyres before a corner, the walls and the pit lane.
import {tracks,PIT} from '../dist/simulation.js';
for(const t of tracks)for(const bend of t.bends){
 const q=bend.k<0?1:-1;for(let s=bend.s-26;s<bend.s+44;s+=2){const z=((s+t.L/2)%t.L+t.L)%t.L-t.L/2;if(q>0&&z>t.pit.from-6&&z<t.pit.out+16)continue;assert(t.edge(s,q)+1.02<=13.66,t.name+' tyres at '+s)}
}
{const r=new Race({track:0,mode:0,laps:3,ai:0,skill:1,assist:2,camera:0},[pilot]),c=r.cars[0];r.count=0;r.t=5;const b=r.track.bends[1],q=b.k<0?1:-1;c.s=b.s;c.d=q*13.5;c.v=3.6;
 for(let i=0;i<900;i++)r.step(.01,[{steer:q,gas:1,brake:0,touch:true}]);assert(c.v>8,'held by the tyres at '+c.v);
 c.s=b.s;c.d=q*12;c.v=0;for(let i=0;i<900;i++){c.v=Math.min(c.v,2);r.step(.01,[{steer:q,gas:1,brake:0,touch:true}])}assert(c.jump>0,'never put back on the road')}
for(const t of tracks){const P=t.pit,slots=[...Array(PIT.slots)].map((_,i)=>P.box(i));assert.equal(new Set(slots).size,PIT.slots);assert(Math.min(...slots)>P.wallFrom+25&&Math.max(...slots)<P.wallTo-5);assert(P.start<P.from&&P.from<P.wallFrom&&P.wallTo<P.out&&P.start>-t.L/2);assert(PIT.front-PIT.wall>10,'pit lane too narrow')}
console.log('Tyre walls, recovery and pit boxes passed on '+tracks.length+' circuits');
