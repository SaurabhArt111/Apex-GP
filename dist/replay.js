// A bounded circular buffer, sampled from simulation time, independently of display fps.
import {clamp,mix,mod,colours} from './simulation.js';
const fields=['s','d','v','yaw','steer','gas','brake','energy','slip','flash','gear','boost','jump','rank','soft','scrape','hold','inpit','fresh','need','comp','tyre','call'];
const freq=20, capacity=90*freq+1;
export class ReplayTape{
 constructor(race){
  this.stride=race.cars.length*fields.length;
  this.buffer=new Float32Array(this.stride*capacity);
  this.times=new Float64Array(capacity);this.count=0;this.next=0;
 }
 capture(r){
  if(r.count>0||r.t+1e-7<this.next)return;
  const i=this.count++%capacity;
  this.times[i]=r.t;this.next=r.t+1/freq;
  let at=i*this.stride;
  for(const c of r.cars)for(const key of fields)this.buffer[at++]=c[key]||0;
 }
 get first(){return this.times[Math.max(0,this.count-capacity)%capacity]}
 get last(){return this.times[mod(this.count-1,capacity)]}
 get length(){return this.last-this.first}
 // Playback has its own car objects and clock. No writes back to the live race.
 create(r){
  return {track:r.track,players:1,alpha:1,cars:r.cars.map(c=>({...c,prev:null,back:false})),
   cfg:{...r.cfg,line:0},view:c=>c,delta:s=>r.delta(s),ghostFrame:()=>null,count:0,replay:true};
 }
 sample(copy,offset,id,camera){
  const t=this.first+clamp(offset,0,this.length);
  const index=clamp(Math.floor((t-this.first)*freq+1e-7),0,Math.min(this.count,capacity)-1);
  const a=(Math.max(0,this.count-capacity)+index)%capacity,b=(a+1)%capacity;
  const weight=clamp((t-this.times[a])*freq,0,1);
  let from=this.stride*a,to=this.stride*b;
  copy.t=t;
  for(const c of copy.cars){
   const step=this.buffer[from+12]!==this.buffer[to+12];
   for(let j=0;j<fields.length;j++){
    const x=this.buffer[from++],y=this.buffer[to++];
    c[fields[j]]=j>=10&&fields[j]!=='hold'&&fields[j]!=='tyre'||step?x:mix(x,y,weight);
   }
   c.cam=camera;
  }
  copy.humans=[copy.cars[id]];
  return copy.cars[id];
 }
}

const cams=['Chase','Cockpit','Nose','Flyby','Aerial','Onboard'];
export class ReplayPlayer{
 constructor(tape,race,renderer,exit){
  this.tape=tape;this.race=race;this.copy=tape.create(race);this.renderer=renderer;this.exit=exit;
  this.id=Math.max(0,race.cars.indexOf(race.watch||race.humans[0]));this.mode=renderer.fallback||!race.cfg.motion?0:3;this.speed=1;this.play=true;this.time=Math.max(0,tape.length-12);
  this.rate=[1,.5,.25,2];this.rates=0;this.dirty=true;
  const el=this.el=document.createElement('section');el.id='replay';
  el.innerHTML='<div class="filmhead"><b>Instant replay</b><span></span><button data-r="exit">Exit</button></div>'+
   '<div class="filmdeck"><div class="filmdata"><strong></strong><span></span><time></time></div>'+
   '<input type="range" aria-label="Replay playhead" min="0" step="0.01" value="0">'+
   '<div class="filmkeys"><button data-r="play">Pause</button><button data-r="speed">1×</button><button data-r="camera"></button><button data-r="driver">Next car</button></div></div>';
  document.body.append(el);
  this.find=q=>el.querySelector(q);
  this.find('.filmhead span').textContent=race.track.name;
  this.range=this.find('input');this.range.max=tape.length;
  this.range.oninput=()=>{this.play=false;this.seek(+this.range.value)};
  this.find('[data-r=driver]').disabled=this.copy.cars.length===1;
  el.onclick=e=>{const b=e.target.closest('[data-r]');if(b)this.action(b.dataset.r)};
  renderer.race=this.copy;this.reset();
 }
 reset(){
  this.dirty=true;
  this.renderer.views?.forEach(v=>v.fresh=true);
  if(this.renderer.particles)this.renderer.particles.list=[];
 }
 seek(t){this.time=clamp(t,0,this.tape.length);this.reset()}
 action(a){
  if(a==='exit'){
   this.el.remove();this.renderer.race=this.race;this.reset();this.exit();return;
  }
  if(a==='play'){if(!this.play&&this.time>=this.tape.length-.001)this.seek(0);this.play=!this.play}
  if(a==='driver'){this.id=(this.id+1)%this.copy.cars.length;this.reset()}
  if(a==='camera'){this.mode=(this.mode+1)%(this.renderer.fallback?3:6);this.reset()}
  if(a==='speed'){this.rates=(this.rates+1)%4;this.speed=this.rate[this.rates]}
  if(a==='back'||a==='forward')this.seek(this.time+(a==='back'?-2:2));
  this.dirty=true;
 }
 key(k){
  const a={Escape:'exit',Backspace:'exit',Space:'play',Enter:'play',KeyP:'play',KeyC:'camera',KeyD:'driver',KeyS:'speed',ArrowLeft:'back',ArrowRight:'forward'}[k];
  if(a)this.action(a);
 }
 tick(dt){
  let step=this.play?Math.min(.1,dt)*this.speed:0;
  const size=innerWidth+'x'+innerHeight;
  if(!this.dirty&&!step&&this.size===size)return;
  this.size=size;this.dirty=false;
  this.time=Math.min(this.tape.length,this.time+step);
  if(this.time===this.tape.length)this.play=false;
  const c=this.tape.sample(this.copy,this.time,this.id,this.mode);
  this.renderer.draw(step);
  this.range.value=this.time;
  this.range.style.setProperty('--done',100*this.time/this.tape.length+'%');
  this.find('.filmdata strong').textContent='P'+c.rank+'   '+c.name;
  this.find('.filmdata strong').style.borderColor=colours[c.color]||'var(--red)';
  this.find('.filmdata span').textContent=Math.round(c.v*3.6)+' km/h   ·   G'+c.gear;
  this.find('time').textContent='−'+(this.tape.length-this.time).toFixed(1)+' s';
  this.find('[data-r=play]').textContent=this.play?'Pause':this.time===this.tape.length?'Replay':'Play';
  this.find('[data-r=speed]').textContent=this.speed+'×';
  this.find('[data-r=camera]').textContent=cams[this.mode];
 }
}
