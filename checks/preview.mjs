import assert from 'node:assert/strict';
import {GRID,CARS} from '../dist/cars.js';
import {Race} from '../dist/simulation.js';
import {newSeason,recordResult,table,CALENDAR,schedule} from '../dist/season.js';
import {cleanOptions,cleanDriver} from '../dist/net.js';
import {linkFor,qrImage} from '../dist/invite.js';
assert.equal(GRID.length,11);
const pilot={car:12,name:'Guest',num:7,color:4};
assert.equal(cleanDriver(pilot).car,12);
for(const laps of [5,7,9]){
 assert.equal(cleanOptions({laps}).laps,laps);
 assert.equal(schedule(laps,0),Math.floor(laps/2));
}
assert.equal(linkFor('file:///game.html','BETA'),'');
assert.equal(linkFor('http://localhost:8000','BETA'),'');
const link=linkFor('https://example.org/game/?t=2#/online','BETA');
assert.equal(link,'https://example.org/game/#join-BETA');
assert.match(qrImage(link),/viewBox/);
const opts={track:0,mode:0,laps:5,ai:0,skill:1,assist:2,camera:0};
const go={steer:0,gas:1,brake:0,touch:true};
function drive(o){
 const race=new Race(o,[pilot,{...pilot,car:4}]);race.count=0;const c=race.cars[0];
 let stationary=0,pit=0,jump=0,side=0;
 for(let i=0;i<300000&&!race.done;i++){
   const was=[c.v,c.d,c.pit];race.step(.01,[go,go]);if(was[2]&&c.pit){jump=Math.max(jump,Math.abs(c.v-was[0]));side=Math.max(side,Math.abs(c.d-was[1]))}
   if(c.pit){pit++;if(c.v<.001)stationary++}
 }
 assert(race.done);
 const on=o.pits&&o.mode!==1&&o.laps>=5;
 assert(race.humans.every(c=>c.served===!!on));
 if(on){assert(Math.abs(stationary-240)<=3,'stop '+stationary);assert(pit>900&&pit<1800,'pit '+pit);assert(jump<2,'speed jumps '+jump);assert(side<.12,'car jumps sideways '+side)}
 return c.finish;
}
for(const laps of [5,7,9]){
 const base=drive({...opts,laps}),withPit=drive({...opts,laps,pits:1});
 console.log(laps,'laps Costa Veloce, guided. Added time with stop and tyre wear:',(withPit-base).toFixed(2),'s');
}
drive({...opts,laps:3,pits:1});
drive({...opts,mode:1,pits:1});
drive({...opts,mode:2,ai:5,pits:1});
const season=newSeason(pilot,5,1,1,0);
for(const [round,track] of CALENDAR.entries()){
 const r=new Race({...opts,field:season.field,track,round,ai:10,pits:1},[pilot]);r.count=0;
 assert.equal(new Set(r.cars.map(c=>c.car)).size,11);
 for(let i=0;i<160000&&r.cars.some(c=>!c.finish);i++){r.lap2=true;r.step(.01,[go])}
 assert(r.cars.every(c=>c.served&&c.finish));
 assert(recordResult(season,round,r.order));assert(!recordResult(season,round,r.order));
 console.log(r.track.name, '11 finishes and tyre changes');
}
assert.equal(table(season).reduce((n,c)=>n+c.points,0),505);
console.log('Championship, tyre stops, time trials, two drivers, invites and roster passed');
import {packState,applyState,cleanCars} from '../dist/net.js';
const rules=cleanOptions({track:0,laps:7,ai:3,pits:1,guide:2,plan:0});
assert.equal(rules.pits,1);assert.equal(rules.guide,2);
const [a,b]=[0,1].map(()=>new Race({...opts,...rules,humans:2},[pilot,{...pilot,car:2}]));
a.count=b.count=0;a.owned=new Set([0,2,3,4]); b.owned=new Set([1]);const car=a.cars[2];car.s=car.boxLap*a.track.L-221.99;car.v=60;
for(let i=0;i<3000&&!(car.pit?.hold>1);i++)a.step(.01,[go]);assert(car.pit.hold>1);
const msg=packState(a);b.t=a.t;msg.cars=cleanCars(msg.cars,()=>true);applyState(b,msg);assert(b.cars[2].pit);b.owned.add(2);for(let j=0;j<1400;j++)b.step(.01,[,go]);assert(b.cars[2].served&&!b.cars[2].pit);
console.log('Pit timing survived a simulated change of host');

// Nothing solid may stand where a car can be: the tyres before a corner, the walls and the pit lane.
import {tracks,PIT,boxAt} from '../dist/simulation.js';
for(const t of tracks)for(const bend of t.bends){
 const q=bend.k<0?1:-1;for(let s=bend.s-26;s<bend.s+44;s+=2){const z=((s+t.L/2)%t.L+t.L)%t.L-t.L/2;if(q>0&&z>PIT.from-6&&z<9)continue;assert(t.edge(s,q)+1.02<=13.66,t.name+' tyres at '+s)}
}
{const r=new Race({track:0,mode:0,laps:3,ai:0,skill:1,assist:2,camera:0},[pilot]),c=r.cars[0];r.count=0;r.t=5;const b=r.track.bends[1],q=b.k<0?1:-1;c.s=b.s;c.d=q*13.5;c.v=3.6;
 for(let i=0;i<900;i++)r.step(.01,[{steer:q,gas:1,brake:0,touch:true}]);assert(c.v>8,'held by the tyres at '+c.v);
 c.s=b.s;c.d=q*12;c.v=0;for(let i=0;i<900;i++){c.v=Math.min(c.v,2);r.step(.01,[{steer:q,gas:1,brake:0,touch:true}])}assert(c.jump>0,'never put back on the road')}
const slots=[...Array(PIT.slots)].map((_,i)=>boxAt(i));assert.equal(new Set(slots).size,PIT.slots);assert(Math.min(...slots)>PIT.from+30&&Math.max(...slots)<-20);
console.log('Tyre walls, recovery and pit boxes passed on '+tracks.length+' circuits');
