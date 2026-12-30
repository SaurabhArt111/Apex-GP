import {TYRES,lifeOf,fade,advise,REPAIR} from './strategy.js';
import {CatmullRomCurve3,Vector3} from './lib/three.js';

export const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)), mix=(x,y,t)=>x+(y-x)*t;
export const mod=(x,y)=>(x%y+y)%y;
import {circuits,looks} from './tracks.js';
import {CARS} from './cars.js';
export {circuits};
export const colours=['#fc2629','#00cfff','#ffae13','#8058ff','#13e1ac','#fafafa','#ff5099','#99eb24'];
export const fmt=t=>!t||!Number.isFinite(t)?'—:——.———':Math.floor(t/60)+':'+(Math.floor(t%60)+'').padStart(2,'0')+'.'+(Math.floor(t*1000%1000)+'').padStart(3,'0');
export const gears=[0,88,125,157,191,228,266,303,352];
export const rpm=c=>clamp(.39+.61*(c.v*3.6-gears[c.gear-1])/(gears[c.gear]-gears[c.gear-1]),.17,1);
const ramp=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t)};
// The pit complex lies along the start straight, on the right. From the track outwards: a pit wall, the fast lane, the boxes, the garages.
// An entry road leads in before the wall and an exit road leads back out behind it. Distances are measured from the line.
export const PIT={wall:10.65,lane:12.9,box:16.9,front:21,speed:22.2,slots:12,gap:8.4};
// Every circuit has a different straight, so the whole complex slides back where the first corner comes early.
function pitPlan(at,ds){
 let ahead=0;while(ahead<200&&Math.abs(at(Math.round((ahead+3)/ds)).k)<.0085)ahead+=3;
 const out=clamp(ahead-6,40,130),wallTo=out-62,last=wallTo-13,first=last-PIT.gap*(PIT.slots-1),wallFrom=first-32,from=wallFrom-78;
 return {start:from-96,from,wallFrom,first,last,wallTo,out,
  // Neighbouring numbers get boxes far apart, so two crews are rarely busy side by side.
  box:id=>first+PIT.gap*(id*5%PIT.slots),
  // The wall on the garage side steps back along the entry road and returns along the exit road.
  outer:z=>14.98+(PIT.front-14.98)*Math.min(ramp(from,from+58,z),1-ramp(wallTo+10,out+12,z))};
}
export function buildTrack(id){
 const data=circuits[id],curve=new CatmullRomCurve3(data.points.map(([x,z])=>new Vector3(x,0,z)),true);
 curve.arcLengthDivisions=5000;
 const L=curve.getLength(), N=Math.round(L/3), ds=L/N;
 const samples=Array.from({length:N},(_,i)=>{
   const u=i/N, {x,z}=curve.getPointAt(u),{x:tx,z:tz}=curve.getTangentAt(u);
   // Heights come from a smooth map of the land, so two stretches of road that pass close by are always at a similar level.
   const y=data.elev===undefined?data.hill*(Math.sin(x/231+data.points[3][0])+Math.sin(z/197+data.points[5][1])+.6*Math.sin((x+z)/133))*.62:(1-Math.cos(2*Math.PI*u))*(5.5*Math.sin(u*4*Math.PI)+2*Math.sin(u*Math.PI*8))*data.elev;
   return {x,y,z,tx,tz};
 });
 const ground=samples[0].y;for(const p of samples)p.y-=ground;
 const at=i=>samples[mod(i,N)];
 const index=s=>mod(Math.round(s/ds),N);
 const near=s=>samples[index(s)];
 for(let i=0;i<N;i++){
   const p=at(i),a=at(i-2),b=at(i+2);
   p.k=(a.tx*b.tz-a.tz*b.tx)/(4*ds);
   p.dy=(b.y-a.y)/(4*ds);
   p.limit=clamp(Math.sqrt(29/Math.max(.0001,Math.abs(p.k)-.0017)),21,95);
   // What the car can really do here with a good line: the wings add grip with speed.
   p.fast=clamp(Math.sqrt(28.4/Math.max(.0001,Math.abs(p.k)*.94-.004)),23,97);
 }
 for(let i=N*2-1;i>=0;i--){
   let p=at(i);
   p.limit=Math.min(p.limit,Math.sqrt(at(i+1).limit**2+ds*42));
   p.fast=Math.min(p.fast,Math.sqrt(at(i+1).fast**2+ds*62));
 }
 for(let i=0;i<N;i++){
   let p=at(i),current=0,future=0;
   for(let j=-8;j<=8;j++){current+=at(i+j).k;future+=at(i+26+j).k}
   p.line=clamp(28*current-19*future,-4.8,4.8);
 }
 const sample=(s,d=0)=>{
  let u=mod(s,L)/ds,i=Math.floor(u),f=u-i,a=at(i),b=at(i+1),tx=mix(a.tx,b.tx,f),tz=mix(a.tz,b.tz,f);
  return {limit:mix(a.limit,b.limit,f),fast:mix(a.fast,b.fast,f),line:mix(a.line,b.line,f),x:mix(a.x,b.x,f)-tz*d,z:mix(a.z,b.z,f)+tx*d,y:mix(a.y,b.y,f),tx,tz,dy:mix(a.dy,b.dy,f),angle:Math.atan2(tx,-tz),k:mix(a.k,b.k,f)};
 };
 const xs=samples.map(p=>p.x),zs=samples.map(p=>p.z),left=Math.min(...xs),top=Math.min(...zs),w=Math.max(...xs)-left,h=Math.max(...zs)-top;
 const map=s=>{const p=near(s);return [(p.x-left)/w,(p.z-top)/h]};
 // How far off centre a car can get on each side: up to the wall, or to the tyres stacked in front of it.
 const wallL=new Float32Array(N).fill(13.55),wallR=new Float32Array(N).fill(13.55),bends=corners({N,at,ds});
 const pit=pitPlan(at,ds),fromLine=s=>mod(s+L/2,L)-L/2,zone=z=>z>pit.from-3&&z<pit.out+14;
 // Beside the pit wall the road ends at the wall. Cars that are not stopping are led past its nose.
 for(let i=0;i<N;i++){const z=fromLine(i*ds);if(zone(z))wallR[i]=mix(13.55,PIT.wall-.25-1.03,Math.min(ramp(pit.wallFrom-52,pit.wallFrom-8,z),1-ramp(pit.wallTo+3,pit.wallTo+34,z)))}
 for(const t of bends){const side=t.k<0?wallR:wallL;
  for(let s=t.s-41;s<t.s+59;s+=ds){const i=index(s);if(side===wallR&&zone(fromLine(i*ds)))continue;side[i]=Math.min(side[i],mix(13.55,12.45,Math.min(ramp(t.s-41,t.s-27,s),1-ramp(t.s+45,t.s+59,s))))}}
 const edge=(s,side)=>{const u=mod(s,L)/ds,i=Math.floor(u)%N,w=side<0?wallL:wallR;return mix(w[i],w[(i+1)%N],u-Math.floor(u))};
 // Tarmac beside the road: the roads into and out of the pit lane.
 const paved=(s,d)=>{const z=fromLine(s);return d>9.35&&z>pit.from+8&&z<pit.out-4};
 return {...data,look:looks[data.look],id,L,N,ds,at,samples,near,sample,index,map,w,h,edge,paved,bends,pit};
}
// Standing water: fixed patches [distance, offset, half length, half width]. The road shader, spray and ripples all read this list.
export function puddles(track){
 const list=[],{pools:every,poolSide:edge}=track.look;
 for(let s=95,i=0;s<track.L-60;s+=every*(.7+.6*mod(Math.sin(i*12.9898)*43758.5,1)),i++){
  const a=mod(Math.sin(i*78.233+track.id)*43758.5,1),b=mod(Math.sin(i*39.425+track.id*3)*24634.6,1);
  const side=a<.5?-1:1,wide=edge?1.1+b*.9:1.5+b*1.9;
  list.push([s,side*(edge?5.4+b*1.4:2.4+a*4.2),5+b*9,wide]);
 }
 return list;
}
// A circuit is only calculated when something asks for its road, so the menu opens at once with any number of circuits.
export const tracks=circuits.map((c,id)=>{
 const t={...c,look:looks[c.look],id};
 for(const k of ['L','N','ds','at','samples','near','sample','index','map','w','h','edge','paved','bends','pit'])Object.defineProperty(t,k,{configurable:true,enumerable:true,get(){const full=buildTrack(id);for(const q of ['L','N','ds','at','samples','near','sample','index','map','w','h','edge','paved','bends','pit'])Object.defineProperty(t,q,{value:full[q],enumerable:true,configurable:true});return full[k]}});
 return t;
});
// Numbered corners, found from curvature: one entry at the apex of each bend.
export function corners(track){
 const found=[];
 let best=null,quiet=0;
 for(let i=0;i<track.N;i++){
  const k=track.at(i).k;
  if(Math.abs(k)>.008){
   if(best&&(Math.sign(k)!==Math.sign(best.k)||quiet>8)){found.push(best);best=null}
   if(!best||Math.abs(k)>Math.abs(best.k))best={s:i*track.ds,k};
   quiet=0;
  }else quiet++;
 }
 if(best)found.push(best);
 return found;
}
const aiNames=['Vega','Sato','Bianchi','Weber','Laurent','Avery','Rossi','Patel','Costa','Mori','Evans'];
export class Race{
 constructor(cfg,drivers,ghost=null){
   this.cfg={...cfg};
   this.track=tracks[cfg.track];this.t=0;this.count=3.4;this.laps=cfg.laps;
   this.trial=cfg.mode===1;this.duo=cfg.mode===2;
   this.players=cfg.humans||(this.duo?2:1);this.total=this.trial?1:this.players+cfg.ai;this.owned=null;
   this.cars=[];this.order=[];this.recording=[];this.ghost=ghost;
   this.done=false;this.bestRun=null;
   let grid=Math.min(Math.floor(this.total*.55),this.total-this.players);
   for(let i=0;i<this.total;i++){
     let human=i<this.players, ai=i-this.players, slot=human?grid+i:ai>=grid?ai+this.players:ai;
     const d=this.trial?0:slot%2?-3:3,s=this.trial?0:-slot*8-4;
     let car={id:i,human,s,d,v:0,yaw:0,steer:0,gear:1,energy:100,boost:false,brake:0,gas:0,slip:0,flash:0,hit:0,
      times:[],splits:[],topSpeed:0,speeds:[],rank:slot+1,lap:0,lapStart:0,best:Infinity,last:0,finish:0,split:0,cam:cfg.camera===3?5:cfg.camera,
      name:human?drivers[i].name:aiNames[ai],car:human?drivers[i].car??0:mod(ai*3+1,CARS.length),paint:human?drivers[i].paint??0:0,color:human?drivers[i].color:CARS[mod(ai*3+1,CARS.length)].color,num:human?drivers[i].num:[41,12,86,3,56,23,17,63,91,32,18][ai],
      reflex:.13+.36*mod(slot*3.147,1),nerve:mod(Math.sin(i*91.7+cfg.track*7.3+(cfg.round||0)*3.1)*4375.85,1),care:mod(Math.sin(i*37.1+cfg.track*2.9+5)*9281.3,1),lane:0,shift:0,back:false,prompt:'',promptTime:0};
     if(cfg.field){
       car.car=cfg.field[i];if(!human){car.color=CARS[car.car].color;car.name=CARS[car.car].team}
     }
     // Tyres: everybody starts on the set their team or the player picked. Stops are decided during the race.
     car.pits=!!(cfg.pits&&!this.trial&&cfg.laps>=3);
     car.comp=!car.pits?1:human?[1,0,1,2][drivers[i].tyre??0]:car.nerve<.36?0:car.nerve<.82?1:2;
     car.tyre=1;car.damage=0;car.stops=0;car.call=0;car.held=0;car.fresh=0;car.inpit=0;car.hold=0;car.need=0;
     car.k=CARS[car.car]||CARS[0];this.cars.push(car);
   }
   // How good the AI is, from 0 to about 1.2. "Adaptive" follows the player's own results.
   this.level=cfg.skill===4?clamp(cfg.level??.6,.1,1.25):[.08,.45,.76,1.02][cfg.skill]??.45;
   this.humans=this.cars.slice(0,this.players);this.sort();
 }
 sort(){
   this.order=this.cars.slice().sort((a,b)=>a.finish&&b.finish?a.finish-b.finish||a.id-b.id:a.finish?-1:b.finish?1:b.s-a.s||a.id-b.id);
   this.order.forEach((c,i)=>c.rank=i+1);
 }
 // Where to draw a car: between the last two physics steps, so motion stays even at any refresh rate.
 view(c,a=this.alpha??1){
  const p=c.prev;
  if(!p||Math.abs(c.s-p.s)>4||Math.abs(c.d-p.d)>2)return c;
  return {s:mix(p.s,c.s,a),d:mix(p.d,c.d,a),yaw:mix(p.yaw,c.yaw,a)};
 }
 shift(c,dir){
  if(!this.cfg.manual||c.finish||!c.human)return;
  if(dir<0&&c.v*3.6>gears[c.gear-1]+12)return;
  c.gear=clamp(c.gear+dir,1,8);c.shift=.085;
 }
 reset(c){
  if(!c||c.pit||c.finish||this.count>0||c.away)return;
  c.s=Math.max(c.s-5,c.lap?c.lap*this.track.L:-150);
  // Rejoin in the clearest lane, and pass through other cars for a moment instead of landing on one.
  const room=d=>this.cars.reduce((m,o)=>o===c||o.gone?m:Math.min(m,Math.abs(this.delta(o.s-c.s))+(Math.abs(o.d-d)<2.4?0:40)),99);
  c.d=[0,-3.6,3.6].reduce((a,b)=>room(b)>room(a)+4?b:a);
  c.v=Math.min(c.v,16);c.yaw=c.steer=0;c.gear=1;c.hit=.8;c.soft=2;c.prev=null;c.jump=(c.jump||0)+1;
  c.prompt='Back on track';c.mired=0;c.promptTime=1;
 }
 // Hard contact bends the front wing. A stop repairs it.
 hurt(c,x){if(c.pits&&x>.3)c.damage=Math.min(1,c.damage+(x-.2)*.45)}
 keep(c,d){const w=this.track.edge(c.s,Math.sign(d));return clamp(d,-w,w)}
 delta(s){const L=this.track.L;return mod(s+L/2,L)-L/2}
 ai(c,p,dt){
   const lv=this.level,slotted=1-(.0075-.004*lv)*(c.id-this.players);
   // Late on the brakes or careful, brave or patient: every driver is a little different, and changes a little from lap to lap.
   const mood=.011*Math.sin(this.t*.043+c.nerve*40)+.012*(c.nerve-.5);
   const tyre=1-(c.pits?.5*(fade(1-c.tyre)+.07*c.damage-(TYRES[c.comp].grip-1)):0);
   let target=p.line*mix(.62,.86,Math.min(1,lv)),pace=p.fast*(.84+.53*lv)*(1+mood)*slotted*tyre*Math.sqrt(c.k.grip),reach=6.3,wild=.205;
   const slot=Math.max(0,1-this.t/5);
   if(this.t<c.reflex+(1-Math.min(1,lv))*.25)return {gas:0,brake:0,steer:0};
   let ahead=null,closest=42;
   for(let o of this.cars){
    if(o===c||o.pit||o.gone)continue;
    const dist=this.delta(o.s-c.s);
    if(dist>.5&&dist<closest&&Math.abs(o.d-c.d)<3.1&&o.v<c.v+4){closest=dist;ahead=o}
   }
   if(ahead){
    // Pick a side once and keep it until the pass is over. Re-choosing every step is what made cars weave.
    if(c.pass!==ahead.id){c.pass=ahead.id;c.side=ahead.d>.4?-1:ahead.d<-.4?1:(p.line>ahead.d?1:-1)}
    if(Math.abs(ahead.d+c.side*3.4)>5.9)c.side=-c.side;
    c.passTime=1.2;
   }else if((c.passTime=(c.passTime||0)-dt)<=0)c.pass=-1;
   const rival=this.cars[c.pass];
   if(rival&&!rival.gone&&Math.abs(this.delta(rival.s-c.s))<34){
    target=rival.d+c.side*3.4;
    const dist=this.delta(rival.s-c.s);
    // Never wait behind a stopped car: creep out and around it.
    if(dist>0&&dist<16&&Math.abs(c.d-rival.d)<2.4)pace=Math.min(pace,Math.max(7,rival.v+Math.max(-9,(dist-7.5)*1.6)));
   }
   // Leave a car's width to anyone alongside.
   for(let o of this.cars){
    if(o===c||o.pit||o.gone||Math.abs(this.delta(o.s-c.s))>6.2)continue;
    const gap=o.d-c.d;
    if(gap>=0&&gap<5)target=Math.min(target,o.d-2.75);else if(gap<0&&gap>-5)target=Math.max(target,o.d+2.75);
   }
   // Good drivers cover the inside once when somebody closes in.
   if(lv>.6&&!rival)for(const o of this.cars){const back=this.delta(c.s-o.s);if(o!==c&&!o.gone&&!o.pit&&back>5&&back<13&&o.v>c.v-1&&Math.abs(o.d-c.d)<4.5){target=mix(target,clamp(o.d,-4.6,4.6),.45);break}}
   // Mistakes. Now and then a driver brakes too late for a corner, more often with somebody on the gearbox or on worn tyres.
   const bend=p.fast<62;
   if(bend&&!c.inBend&&!c.finish&&this.t>14&&c.v>24){
    let push=1;for(const o of this.cars){const back=this.delta(c.s-o.s);if(o!==c&&!o.gone&&back>4&&back<11)push=2}
    const chance=mix(.0085,.0022,Math.min(1,lv))*(1.5-c.care)*push*(c.pits&&c.tyre<.2?2:1);
    if(Math.random()<chance)c.slipup={t:0,side:-Math.sign(p.k||1),off:Math.random()<.5};
   }
   c.inBend=bend;c.slip=0;
   if(c.slipup){
    const e=c.slipup;e.t+=dt;
    // First too fast with locked wheels, then wide, then carefully back.
    if(e.t<.75){pace*=1.13;c.slip=.8}else pace*=e.off?.66:.8;
    target=e.side*(e.off?10.9:7.4);reach=11.2;wild=.3;
    if(e.t>(e.off?2.3:1.5))c.slipup=null;
   }
   if(c.finish)pace=Math.min(pace,38);
   target=clamp(target,-reach,reach);
   c.aim=mix(c.aim??c.d,target,Math.min(1,dt*3.2));target=c.aim;
   if(slot>.72){target=c.d;c.aim=c.d}
   const turnIn=c.v<14?.42:wild;let yaw=clamp((target-c.d)/Math.max(9,c.v*.50),-turnIn,turnIn);
   c.yaw=mix(c.yaw,yaw,Math.min(1,dt*5.1));
   // Battery: spend it where the road ahead is open, save it for the next straight otherwise.
   const open=this.track.near(c.s+c.v*1.1).fast>c.v*1.08&&p.fast>c.v*1.08,want=(ahead&&closest<28?18:40)+(1-Math.min(1,lv))*40;
   return {gas:clamp((pace-c.v)*.47,0,1)*Math.min(1,.84+.2*lv),brake:clamp((c.v-pace)*.25,0,1),steer:p.k*50,boost:open&&!c.slipup&&pace>c.v+3&&c.energy>(c.boost?2:want)};
 }
 // ---- Pit stops
 // The engineer looks at tyre wear, damage, traffic and the laps that remain, once per lap for the AI and all the time for the player's display.
 advice(c){
   let ahead=99,busy=false;const box=this.track.pit.box(c.id);
   for(const o of this.cars){if(o===c||o.gone)continue;const g=this.delta(o.s-c.s);if(g>0&&g<ahead&&!o.pit)ahead=g;if(o.pit&&!o.pit.done&&Math.abs(this.track.pit.box(o.id)-box)<9)busy=true}
   return advise(c,this.laps-(c.lap+1),this.laps,{traffic:ahead<26?(c.trail||0):0,busy});
 }
 // The player asks for a stop: once for the advised tyre, again for the next one, and after the last one it is cancelled.
 callPit(c){
   if(!c||!c.pits||c.pit||c.finish)return;
   if(this.laps-(c.lap+1)<1){c.prompt='Too late to stop';c.promptTime=1.4;return}
   const first=this.advice(c).comp;
   if(!c.call){c.call=first+1;c.asked=1}else{c.asked++;c.call=c.asked>3?0:(c.call%3)+1}
   c.veto=c.call?-1:c.lap;c.prompt=c.call?'Box this lap · '+TYRES[c.call-1].name:'Stay out';c.promptTime=1.6;
 }
 wear(c,off,kerb,dt){
   const life=lifeOf(c.comp,this.laps)*this.track.L;
   c.tyre=Math.max(-.6,c.tyre-c.v*dt/life*(1+(c.slip||0)*1.4+(kerb?.5:0)+(off?1.2:0)+(c.brake>.92?.3:0))*(c.human?1:.9+c.care*.25));
 }
 // The stop drives itself: brake on the entry road, 80 km/h past the garages, stop on the marks, fresh tyres, and out over the exit road.
 // Speed and position never jump, so it reads the same in replays, split screen and online.
 pitStep(c,dt){
   const T=this.track,P=T.pit,z=this.delta(c.s);
   if(!c.pit){
     const auto=!c.human||this.cfg.pitcall!==1,left=this.laps-(c.lap+1);
     // Decision point: a moment before the entry road.
     if(z>P.start-90&&z<P.start-2&&c.asking!==c.lap){
       c.asking=c.lap;const a=this.advice(c);
       if(auto&&!c.call&&c.veto!==c.lap&&a.stop){c.call=a.comp+1;c.asked=1;if(c.human){c.prompt='Box, box · '+a.why;c.promptTime=2.4}}
       else if(c.human&&!c.call&&a.stop){c.prompt='Box now? '+a.why;c.promptTime=2.6}
     }
     // Steering into the entry road is a request too.
     if(c.human&&!c.call&&left>=1&&z>P.from+20&&z<P.wallFrom-34&&c.d>10.4){c.call=this.advice(c).comp+1}
     if(!c.call||c.finish||left<1||z<P.start||z>P.wallFrom-30)return false;
     c.pit={t:0,hold:0,d:c.d,z,done:0,need:2.05+Math.random()**3*1.5+(c.damage>.25?REPAIR:0)};c.asked=0;c.slipup=null;
   }
   const a=c.pit,box=P.box(c.id),left=box-z,was=c.v;a.t+=dt;
   c.soft=.6;c.steer=c.slip=c.scrape=c.shift=0;c.boost=c.back=c.draft=false;c.hit=c.flash=0;c.stuck=0;c.promptTime=Math.max(0,c.promptTime-dt);
   if(!a.done&&left<.035){
     c.s+=left;c.v=0;c.yaw=0;c.brake=1;c.gas=0;c.gear=1;a.hold+=dt;
     if(a.hold>=a.need){a.hold=a.need;a.done=1;c.tyre=1;c.comp=clamp((c.call||2)-1,0,2);c.damage=0;c.call=0;c.stops++;c.prompt=TYRES[c.comp].name+' tyres on';c.promptTime=1.6}
     return true;
   }
   // Fast enough for the road here, slow enough for the lane, and able to stop at the box.
   const inLane=z<P.wallTo+2;
   let want=T.sample(c.s).limit*.94;
   if(inLane)want=Math.min(want,Math.sqrt(PIT.speed**2+2*27*Math.max(0,P.wallFrom-6-z)));
   if(!a.done)want=Math.min(want,Math.sqrt(2*12*Math.max(0,left))+.25);
   c.v=c.v>want?Math.max(want,c.v-44*dt):Math.min(want,c.v+(a.done?12.4:9)*dt);
   c.brake=c.v<was-1e-4?clamp((was-c.v)/dt/32,.15,1):0;c.gas=c.v>was?1:0;
   c.gear=clamp(gears.findIndex(g=>g>c.v*3.6),1,8);
   const from=a.z??P.start,side=z=>{
     const lane=mix(mix(a.d,7.2,ramp(from,Math.max(from+26,P.from+8),z)),PIT.lane,ramp(Math.max(from+12,P.from-4),P.wallFrom-12,z));
     const wide=lane+(PIT.box-PIT.lane)*ramp(box-23,box-7.5,z)*(1-ramp(box+2.4,box+18,z));
     return mix(wide,5.2,z>box?ramp(Math.max(P.wallTo+5,box+16),P.out,z):0);
   };
   const p=T.sample(c.s),step=c.v*dt/clamp(1-c.d*p.k,.5,1.3),d=side(z+step);
   c.yaw=c.v>.5?clamp(Math.atan2(d-c.d,Math.max(1e-6,c.v*dt)),-.4,.4):0;c.d=d;c.s+=step;c.steer=clamp(c.yaw*1.5,-1,1);
   this.cross(c,dt);
   if(a.done&&z>=P.out-.5){c.pit=null;c.aim=c.d;c.yaw=0;c.soft=1}
   return true;
 }
 drive(c,inp,dt){
   if(c.pits&&this.pitStep(c,dt))return;
   c.soft=Math.max(0,(c.soft||0)-dt);
   const T=this.track,K=c.k,p=T.sample(c.s),pilot=c.human&&!c.finish;
   const paved=T.paved(c.s,c.d),off=Math.abs(c.d)>9.35&&!paved,kerb=Math.abs(c.d)>7.7&&!off;
   const drive=pilot?inp:this.ai(c,p,dt);
   let {gas,brake,steer}=drive;
   c.back=pilot&&drive.back;
   c.hit=Math.max(0,c.hit-dt);c.flash=Math.max(0,c.flash-dt);c.promptTime-=dt;
   c.steer=mix(c.steer,steer,Math.min(dt*(steer?7:10),1));
   const assist=this.cfg.assist;
   if(pilot){
     const k=p.k/(1-p.k*c.d),easy=drive.easy&&c.v>3;
     const grip=((off?9:kerb?21:28)+.004*c.v*c.v)*K.grip*(c.pits?TYRES[c.comp].grip*(1-fade(1-c.tyre))*(1-.07*c.damage):1);
     const force=k*c.v*c.v;
     const feed=assist===2?.895:assist===1?.74:.24;
     const sensitivity=[1,.9,.77][assist];
     const input=c.steer*sensitivity*grip;
     const lat=clamp(force*feed+input,-grip,grip);
     let accel=(lat-force);
     // Easy steering for thumbs: the thumb says how far to move sideways, the car follows the road by itself. Letting go keeps the lane.
     if(easy){
       const edge=7.6,side=Math.sign(c.steer),out=side&&side===Math.sign(c.d)?1-ramp(edge-2.4,edge,Math.abs(c.d)):1;
       let want=c.steer*Math.min(.2,8.6/Math.max(12,c.v))*out;
       if(Math.abs(c.d)>edge-.6)want-=Math.sign(c.d)*Math.min(.09,(Math.abs(c.d)-edge+.6)*.035);
       accel=clamp((want-c.yaw)*c.v*6.5,-grip,grip)+Math.sign(-force)*Math.max(0,Math.abs(force)-grip);
     }
     if(assist===2&&!easy)accel-=c.d*.9;
     // Thumbs are less exact than a wheel: near the edge of the road the car leans back towards it.
     if(drive.touch&&assist&&!easy)accel-=Math.sign(c.d)*Math.max(0,Math.abs(c.d)-5.6)*assist*2.6;
     c.yaw+=clamp(accel,-58,58)/Math.max(12,c.v)*dt;
     c.yaw*=Math.exp(-dt*(2.15+assist*.65));
     c.yaw=clamp(c.yaw,-.53,.53);
     const safe=easy?p.fast*.985*Math.sqrt(K.grip)*(c.pits?1-.45*fade(1-c.tyre):1):p.limit*.97*Math.sqrt(K.grip);if((assist===2||easy)&&c.v>safe)brake=Math.max(brake,clamp((c.v-safe)*.4,0,1));
     c.slip=clamp((Math.abs(force)-grip)/22,0,1);
   }
   c.brake=brake;c.gas=gas*(1-brake);
   c.boost=drive.boost&&c.energy>(c.boost?.001:1.5)&&gas>.2&&brake<.1;
   c.energy=clamp(c.energy+dt*(c.boost?-18:(brake*13+(gas<.3?3:.65))*K.ers),0,100);
   let draft=false;
   for(let o of this.cars){
    if(o===c||o.pit||o.gone)continue;
    let gap=this.delta(o.s-c.s);
    if(gap>5&&gap<27&&Math.abs(o.d-c.d)<2.15&&c.v>31)draft=true;
   }
   c.draft=draft;c.shift=Math.max(0,c.shift-dt);
   if(!pilot||!this.cfg.manual){
    if(c.v*3.6>=gears[c.gear]-1&&c.gear<8){c.gear++;c.shift=.06}
    else if(c.v*3.6<gears[c.gear-1]-11&&c.gear>1)c.gear--;
   }
   let motor=(c.pits?1-.45*fade(1-c.tyre)-.06*c.damage:1)*(13.6-.062*c.v/K.top)*K.power*(c.shift>0?.25:1)*(off?.43:1)*(c.gear>1&&c.v*3.6<gears[c.gear-1]-12?.44:1);
   if(c.v*3.6>=gears[c.gear]+1&&c.gear<8){motor=0;draft=false;c.boost=false}
   const drag=.6+.0009*c.v*c.v/(K.top*K.top)+(off?c.v*.49:0)+(kerb?1.5:0)+c.slip*7;
   if(c.pits)this.wear(c,off,kerb,dt);
   c.v=clamp(c.v+dt*(c.gas*motor+(c.boost?4.9:0)+(draft?2:0)-brake*(off?15:30+.0011*c.v*c.v)*K.brake-drag-9.8*p.dy),0,99);
   c.d+=Math.sin(c.yaw)*c.v*dt;
   c.s+=c.v*Math.cos(c.yaw)*dt/clamp(1-c.d*p.k,.78,1.23);
   c.scrape=0;
   // Pushing against something without getting anywhere: slip through it after a moment instead of standing there.
   c.stuck=c.v<4&&c.gas>.3&&this.t>3?(c.stuck||0)+dt:0;if(c.stuck>1.1){c.soft=2.2;c.stuck=0}
   const wall=T.edge(c.s,Math.sign(c.d));
   if(Math.abs(c.d)>wall){
    const q=Math.sign(c.d),into=Math.max(0,q*Math.sin(c.yaw)*c.v);
    // A wall that comes closer (the tyres before a corner) eases the car out instead of moving it in one step.
    c.d=q*Math.max(wall,Math.abs(c.d)-dt*(2+c.v*.25));c.yaw=-q*Math.min(.045,.012+Math.abs(c.yaw)*.12);
    // Slide along the wall and lose speed, without being thrown back across the road. At walking pace it no longer holds the car.
    c.v=Math.max(0,c.v-into*.8-dt*Math.min(9,.4+c.v*.3));c.scrape=1;
    if(into>2.5&&c.hit<=0){c.flash=.22;c.hit=.55;c.knock=Math.min(1,into/16);this.hurt(c,c.knock)}
   }
   // Crawling beside the road with the gas on: put the car back on it.
   if(pilot){c.mired=(off||c.scrape)&&c.v<6&&c.gas>.3&&this.t>3?(c.mired||0)+dt:0;if(c.mired>2.6&&!this.trial){c.mired=0;this.reset(c)}}
   this.cross(c,dt);
 }
 // Laps, sectors and the finish.
 cross(c,dt){
   const T=this.track,pilot=c.human&&!c.finish;
   // Exact crossing times within a physics step, independent of HUD refresh.
   const timeAt=mark=>{
     const start=c.prev?.s??c.s;
     return this.t-dt*clamp((c.s-mark)/Math.max(.000001,c.s-start),0,1);
   };
   if(pilot){
    c.topSpeed=Math.max(c.topSpeed,c.v*3.6);
    const u=clamp(c.s/T.L-c.lap,0,1);
    c.speeds[Math.floor(u*120)]=Math.round(c.v*3.6);
    if(c.splits.length<2&&u>=(c.splits.length+1)/3){
     c.splits.push(timeAt((c.lap+(c.splits.length+1)/3)*T.L)-c.lapStart);
    }
   }
   if(!c.finish&&c.s>=(c.lap+1)*T.L){
    const cross=timeAt((c.lap+1)*T.L);
    if(pilot){
     const [a,b]=c.splits,lap=cross-c.lapStart;
     c.times.push({lap,split:[a,b-a,lap-b],top:c.topSpeed,speeds:c.speeds});
     c.topSpeed=0;c.splits=[];c.speeds=[];
    }
    c.last=cross-c.lapStart;c.lapStart=cross;c.lap++;c.split=this.t;
    if(c.last<c.best){
      c.best=c.last;
      if(this.trial){this.bestRun={time:c.last,frames:this.recording};if(!this.ghost||c.last<(this.ghost.ghostTime||this.ghost.time))this.ghost=this.bestRun;}
    }
    if(this.trial)this.recording=[];
    if(c.lap>=this.laps)c.finish=cross;
   }
 }
 // Cars driven on another computer: carry on from their last report, and ease out the difference when a new one lands.
 coast(c,dt){
  c.soft=Math.max(0,(c.soft||0)-dt);c.flash=Math.max(0,c.flash-dt);
  if(c.gone)return;
  c.quiet=(c.quiet||0)+dt;
  // A car that stops reporting keeps racing along the line at a sensible pace, and cannot be hit, until its owner is back.
  if(c.quiet>.9){const q=this.track.sample(c.s),pace=c.quiet>25?0:Math.min(q.limit*.86,80);c.v+=clamp(pace-c.v,-26*dt,8*dt);c.yaw=mix(c.yaw,clamp((q.line*.6-c.d)*.05,-.15,.15),Math.min(1,dt*3));c.d=clamp(c.d+Math.sin(c.yaw)*c.v*dt,-9,9);c.err=null}
  else {
    if(c.quiet>.2&&c.accel>0)c.accel*=Math.exp(-.22*dt);
    c.v=clamp(c.v+(c.accel||0)*dt,0,99);
  }
  const e=c.err||(c.err={s:0,d:0,yaw:0}),k=1-Math.exp(-dt*9),p=this.track.sample(c.s);
  const correction=clamp(e.s*k,-20*dt,20*dt);
  c.s+=c.v*Math.cos(c.yaw)*dt/clamp(1-c.d*p.k,.78,1.23)+correction;
  c.d=c.pit?clamp(c.d+Math.sin(c.yaw)*c.v*dt*(c.quiet<.25?1:0)+e.d*k,-13.55,18.5):this.keep(c,c.d+Math.sin(c.yaw)*c.v*dt*(c.quiet<.25?1:0)+e.d*k);
  c.yaw+=(e.yaw||0)*k;e.s-=correction;e.d*=1-k;e.yaw=(e.yaw||0)*(1-k);
 }
 step(dt,inputs){
  if(this.done&&!this.lap2)return;
  if(this.count>0){this.count-=dt;return}
  this.t+=dt;
  const mine=c=>!this.owned||this.owned.has(c.id);
  for(let c of this.cars){
   c.prev={s:c.s,d:c.d,yaw:c.yaw};
   if(mine(c))this.drive(c,inputs[c.id],dt);else this.coast(c,dt);
  }
  // Contact: overlapping cars are eased apart over several steps and trade speed once, so they rub instead of jumping.
  const LEN=5.05,WID=2.06;
  for(let i=0;i<this.cars.length;i++)for(let j=i+1;j<this.cars.length;j++){
    const a=this.cars[i],b=this.cars[j];
    if(a.gone||b.gone||a.pit||b.pit||a.soft>0||b.soft>0||a.quiet>.9||b.quiet>.9)continue;
    const ds=this.delta(b.s-a.s),dd=b.d-a.d,px=LEN-Math.abs(ds),py=WID-Math.abs(dd);
    if(px<=0||py<=0)continue;
    // Another player's car is only ever moved by its owner; each side takes its own half of the push.
    const am=mine(a),bm=mine(b),knock=(c,x)=>{if(c.hit<=0){c.hit=.4;c.flash=x>.25?.16:0;c.knock=x;this.hurt(c,x*.8)}};
    if(px*.42<py){
      const f=ds>0?b:a,r=ds>0?a:b,closing=r.v-f.v,push=px*Math.min(1,dt*6)*.5;
      if(mine(f))f.s+=push;
      if(mine(r))r.s-=push;
      if(closing>0){
        // A crash costs the car behind its speed. The car in front only gets a small nudge, it is never launched.
        if(mine(r))r.v=Math.max(0,r.v-closing*.5);
        if(mine(f))f.v=Math.min(99,f.v+Math.min(closing*.06,.35));
        if(closing>2.5){if(mine(r))knock(r,Math.min(1,closing/18));if(mine(f))knock(f,Math.min(1,closing/22))}
      }
    }else{
      const q=Math.sign(dd||1),push=py*Math.min(1,dt*7)*.5,va=Math.sin(a.yaw)*a.v,vb=Math.sin(b.yaw)*b.v,closing=q*(va-vb);
      if(am)a.d=this.keep(a,a.d-q*push);
      if(bm)b.d=this.keep(b,b.d+q*push);
      if(closing>0){
        if(am){a.yaw-=q*closing*.4/Math.max(16,a.v);a.v=Math.max(0,a.v-closing*.06)}
        if(bm){b.yaw+=q*closing*.4/Math.max(16,b.v);b.v=Math.max(0,b.v-closing*.06)}
        if(closing>1.5){if(am)knock(a,Math.min(1,closing/12));if(bm)knock(b,Math.min(1,closing/12))}
      }
    }
  }
  for(const c of this.cars){c.hold=c.pit?.hold||0;c.inpit=c.pit?1:0;c.fresh=c.pit?.done?1:0;c.need=c.pit?.need||0;let g=99;if(c.pits)for(const o of this.cars){const q=o===c||o.gone?0:this.delta(o.s-c.s);if(q>0&&q<g)g=q}c.trail=g<24?(c.trail||0)+dt:0}
  this.sort();
  let c=this.humans[0];
  if(this.trial&&!c.finish&&this.recording.length<=Math.floor((this.t-c.lapStart)*10)){
    this.recording.push([+mod(c.s,this.track.L).toFixed(2),+c.d.toFixed(2),+c.yaw.toFixed(3)]);
  }
  if(this.cars.every(c=>!c.human||c.finish||c.gone))this.done=true;
 }
 ghostFrame(){
   if(!this.trial||!this.ghost||!this.cfg.ghost)return null;
   const t=(this.t-this.humans[0].lapStart)*10,i=Math.floor(t),f=this.ghost.frames;
   if(i+1>=f.length)return null;
   return f[i].map((v,j)=>mix(v,f[i+1][j],t-i));
 }
}


