import {colours,fmt,clamp,mod,mix,rpm,corners} from './simulation.js';
import {TYRES} from './strategy.js';
const esc=n=>String(n).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const elTouch=box=>box.closest('#game')?.classList.contains('touchmode');
const gapText=s=>(s<0?'−':'+')+Math.abs(s).toFixed(s>99||s<-99?0:1);
// Amber for an approaching car, red when another driver has overlap.
export function proximity(r,c){
 const levels=[0,0];
 if(!r.cfg.radar||r.count>0||c.finish||c.soft>0||c.back)return levels;
 for(const other of r.cars){
  if(other===c||other.gone||other.away||other.soft>0)continue;
  const gap=r.delta(other.s-c.s),side=other.d-c.d;
  if(Math.abs(side)<.7||Math.abs(side)>6.5||gap>4.8||gap< -11)continue;
  const level=Math.abs(gap)<4.9&&Math.abs(side)<4.4?2:gap>=-6||other.v>c.v+1?1:0;
  levels[+(side>0)]=Math.max(levels[+(side>0)],level);
 }
 return levels;
}
// Tyres, damage and what the engineer thinks, plus a small timer while the car is in the pit lane.
export const tyreIcon=k=>'<i class="ty" style="--ink:'+TYRES[k].ink+'">'+TYRES[k].name[0]+'</i>';
function showStop(h,r,c,slow,touch,id){
 if(!h.pit){
   h.box.classList.add('withPit');h.pit=document.createElement('div');h.pit.className='pitstatus';h.box.querySelector('.left .topbox').after(h.pit);
   h.stop=document.createElement('div');h.stop.className='pittime';h.stop.hidden=true;h.stop.innerHTML='<small>Pit lane</small><strong></strong><ol><li>Jacks</li><li>Wheels off</li><li>New tyres</li><li>Go</li></ol>';h.box.append(h.stop);h.timeLeft=h.stop.querySelector('strong');h.steps=[...h.stop.querySelectorAll('li')];
 }
 if(slow){
  const left=Math.max(0,Math.round(100*c.tyre)),ask=c.human&&!c.finish?r.advice(c):null;
  const word=c.inpit?'In the pit lane':c.call?'<b class="box">Box this lap</b>'+tyreIcon(c.call-1):ask?.stop?'Stop now: '+ask.why:left<22?'Tyres are going off':c.damage>.25?'Front wing damaged':c.stops?'Stopped '+(c.stops>1?c.stops+' times':'once'):TYRES[c.comp].name+' tyres';
  const status=tyreIcon(c.comp)+'<span class="life'+(left<22?' bad':left<45?' mid':'')+'"><i style="width:'+left+'%"></i></span><b>'+left+'%</b><small>'+word+(c.damage>.25&&!c.inpit?' · damage '+Math.round(c.damage*100)+'%':'')+'</small>';
  if(h.lastPit!==status){h.lastPit=status;h.pit.innerHTML=status}
  h.pit.classList.toggle('now',!!(c.call||ask?.stop)&&!c.inpit);
 }
 h.stop.hidden=!c.inpit;
 if(c.inpit){
  const need=c.need||2.4,held=c.hold||0,u=held/need,t=c.fresh?held.toFixed(1)+' s':held>0?held.toFixed(1)+' s':'80 km/h';if(h.timeLeft.textContent!==t)h.timeLeft.textContent=t;
  const at=c.fresh?4:held<=0?0:u<.2?1:u<.4?2:u<.9?3:4;if(h.at!==at){h.at=at;h.steps.forEach((e,i)=>e.className=i<at?'on':'');h.stop.classList.toggle('go',!!c.fresh);h.stop.classList.toggle('work',at>0)}
 }
}
export class HUD {
 constructor(el,race){
   this.r=race;this.time=this.slow=0;this.turns=corners(race.track);
   el.replaceChildren();
   this.items=race.humans.map((c,n)=>{
     const box=document.createElement('div');box.className='hud'+(race.duo?' split':'')+(n?' second':'');
     box.style.setProperty('--col',colours[c.color]);
     box.innerHTML='<div class="tags"></div><i class="spot"></i><i class="spot r"></i><div class="left"><div class="topbox"><span class="pos"></span><span class="lap"></span></div><div class="board"></div></div><div class="right"><div class="topbox"><label>Lap time</label><b class="timer"></b></div><div class="board best"></div><div class="sectors"><i></i><i></i><i></i></div></div><div class="mapbox"><canvas width="560" height="400"></canvas></div><div class="turn" hidden><svg viewBox="0 0 48 48" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="6" stroke-linejoin="round" stroke-linecap="round"/></svg><span><b></b><small></small></span></div><div class="gauge"><div class="rev">'+('<i></i>'.repeat(15))+'</div><div class="dials"><strong></strong><b></b><label>km/h</label></div><div class="pedals"><i class="gas"></i><i class="brk"></i></div><div class="energy"><span>ERS</span><div><i></i></div><span class="percent"></span></div></div><div class="start"></div><div class="message" hidden></div>';
     el.append(box);
     const parts={box};for(let k of ['pos','lap','timer','board','best','gauge','start','message','percent','tags','turn','sectors'])parts[k]=box.querySelector('.'+k);
     parts.spots=[...box.querySelectorAll('.spot')];parts.revs=[...box.querySelectorAll('.rev i')];parts.gear=box.querySelector('.dials strong');parts.speed=box.querySelector('.dials b');parts.ers=box.querySelector('.energy i');parts.gas=box.querySelector('.gas');parts.brk=box.querySelector('.brk');
     parts.map=box.querySelector('canvas').getContext('2d');parts.tag=new Map();
     // Sector and live-delta timing
     parts.trace=[];parts.bestTrace=null;parts.sector=[0,0,0];parts.bestSector=[1e9,1e9,1e9];parts.mark=0;parts.lapNo=0;
     return parts;
   });
   this.base=this.drawCircuit();
 }
 xy(s,d=0){
  const t=this.r.track,p=t.sample(s,d),k=this.fit||=(()=>{const xs=t.samples.map(q=>q.x),zs=t.samples.map(q=>q.z),x0=Math.min(...xs),z0=Math.min(...zs),k=Math.min(480/t.w,320/t.h);return {x0,z0,k,ox:(560-t.w*k)/2,oy:(400-t.h*k)/2}})();
  return [k.ox+(p.x-k.x0)*k.k,k.oy+(p.z-k.z0)*k.k];
 }
 // The fixed part of the map is painted once: road, three sectors, start line and corner numbers.
 drawCircuit(){
  const tr=this.r.track,canvas=document.createElement('canvas');canvas.width=560;canvas.height=400;
  const c=canvas.getContext('2d');c.lineJoin='round';c.lineCap='round';
  const stroke=(from,to,width,color)=>{c.beginPath();for(let s=from;s<to;s+=tr.ds)c.lineTo(...this.xy(s));c.lineTo(...this.xy(to));c.lineWidth=width;c.strokeStyle=color;c.stroke()};
  c.shadowColor='#000b';c.shadowBlur=14;stroke(0,tr.L,20,'#0b0e16');c.shadowBlur=0;stroke(0,tr.L,17,'#dfe4ec');stroke(0,tr.L,12,'#262c38');
  ['#ff5560','#48c8ff','#ffd04a'].forEach((col,i)=>stroke(tr.L*i/3+6,tr.L*(i+1)/3-6,4,col));
  const [sx,sy]=this.xy(0),p=tr.near(0);
  c.save();c.translate(sx,sy);c.rotate(Math.atan2(p.tz,p.tx));for(let i=0;i<2;i++)for(let j=0;j<6;j++){c.fillStyle=(i+j)%2?'#14161f':'#fff';c.fillRect(-6+i*6,-18+j*6,6,6)}c.restore();
  c.font='700 25px Barlow,Arial';c.textAlign='center';c.textBaseline='middle';c.lineWidth=6;c.strokeStyle='#0b0e16';
  const placed=[];
  this.turns.forEach((turn,i)=>{
   const q=tr.near(turn.s),[x,y]=this.xy(turn.s),out=turn.k<0?28:-28,lx=x-q.tz*out,ly=y+q.tx*out;
   if(placed.some(([a,b])=>Math.hypot(a-lx,b-ly)<24))return;placed.push([lx,ly]);c.strokeText(i+1,lx,ly);c.fillStyle='#fff';c.fillText(i+1,lx,ly);
  });
  return canvas;
 }
 timing(h,c,t){
  const r=this.r,L=r.track.L;if(r.count>0)return;
  if(c.lap!==h.lapNo){ // a lap was completed
   const whole=c.last;h.sector[2]=c.times.at(-1)?.split[2]??(whole-h.sector[0]-h.sector[1]);this.close(h,2);
   if(whole<=c.best+1e-6&&h.trace.length>20)h.bestTrace=h.trace;
   h.trace=[];h.sector=[0,0,0];h.lapNo=c.lap;h.mark=0;h.wipe=r.t+4;
  }
  if(c.finish){h.delta=null;return}
  const s=c.s-c.lap*L;if(s<0)return;
  const k=Math.floor(s/25);if(h.trace[k]===undefined)h.trace[k]=t;
  const at=Math.floor(s/L*3);if(at>h.mark&&at<3){h.sector[h.mark]=(c.splits[h.mark]??t)-(h.mark?h.sector[0]:0);this.close(h,h.mark);h.mark=at}
  const b=h.bestTrace?.[k];h.delta=b===undefined?null:h.trace[k]-b;
 }
 close(h,i){
  const v=h.sector[i];if(!(v>0))return;
  h.result||=['','',''];if(i===0)h.result=['','',''];
  h.result[i]=h.bestSector[i]>1e8?'ok':v<h.bestSector[i]?'best':'slow';h.bestSector[i]=Math.min(h.bestSector[i],v);
 }
 draw(now,force=false,view=null,net=null){
   const r=this.r;if(view?.tags)this.names(view.tags);
   if(now-this.time<32&&!force)return;
   this.time=now;const slow=force||now-this.slow>220;if(slow)this.slow=now;
   r.humans.forEach((own,i)=>{
     const c=!i&&r.watch||own,away=c!==own;
     const h=this.items[i],tr=r.track,lap=Math.min(r.laps,c.lap+1),best=c.best;
     const set=(el,s)=>{if(el._data!==s){el._data=s;el.innerHTML=s}};
     const cur=c.finish?c.last:Math.max(0,r.t-c.lapStart);if(!away)this.timing(h,c,cur);
     h.box.classList.toggle('hit',c.flash>0);
     if(!i)h.box.closest('#game')?.classList.toggle('cockpit',c.cam===1&&!c.back&&!!view?.hdr&&!!view.cars?.[c.id]?.rim);
     proximity(r,c).forEach((level,j)=>{
       const el=h.spots[j];
       if(el.level!==level){el.level=level;el.classList.toggle('close',level===2);el.classList.toggle('warn',level===1)}
     });
     set(h.pos,r.trial?'<label>Time trial</label>':'<label>'+(r.duo?'P'+(i+1)+' · ':'')+'Pos</label><b>'+c.rank+'</b><small> / '+r.total+'</small>');
     set(h.lap,'<label>Lap</label><b>'+lap+'</b><small> / '+r.laps+'</small>');
     if(c.pits)showStop(h,r,c,slow);
     h.timer.textContent=c.finish?fmt(c.last):fmt(Math.max(.00001,cur));
     if(!r.duo){
       if(slow){
        const d=h.delta;set(h.best,'<div>Best <b>'+fmt(best)+'</b></div>'+(d===null||d===undefined?'':'<div class="delta '+(d<0?'up':'down')+'">'+(d<0?'−':'+')+Math.abs(d).toFixed(2)+'</div>')+(net?'<div>Ping <b>'+Math.round(net.clock.rtt)+' ms</b></div>':''));
        const from=clamp(c.rank-4,0,Math.max(0,r.order.length-7)),rows=r.order.filter(o=>!o.gone).slice(from,from+7);
        set(h.board,r.trial?'<div>Last <b>'+fmt(c.last)+'</b></div>':rows.map(o=>{
         const g=(c.s-o.s)/Math.max(18,(o.rank<c.rank?c:o).v);
         return '<div class="entry '+(o===c?'me':'')+(o.away?' away':'')+'" style="--col:'+colours[o.color]+'"><b>'+o.rank+'</b><span>'+(o.pits?tyreIcon(o.comp??1):'')+(o.human&&o!==c?'● ':'')+esc(o.name)+'</span><span>'+(o.finish?'Done':o.inpit?'PIT':o===c?'You':o.away?'Offline':r.t<4?'':gapText(g))+'</span></div>'}).join(''));
       }
       [...h.sectors.children].forEach((e,k)=>e.className=(h.result?.[k]&&(k<h.mark||h.wipe>r.t)?h.result[k]:k===h.mark&&r.count<=0?'now':''));
       const ctx=h.map;ctx.clearRect(0,0,560,400);ctx.drawImage(this.base,0,0);
       for(let o of r.cars.slice().reverse()){
         if(o===c||o.gone)continue;
         const v=r.view(o),[x,y]=this.xy(v.s);ctx.beginPath();ctx.arc(x,y,o.human?13:9.5,0,Math.PI*2);ctx.fillStyle=colours[o.color];ctx.fill();ctx.strokeStyle=o.human?'#fff':'#0b0e16';ctx.lineWidth=3.5;ctx.stroke();
       }
       const v=r.view(c),[x,y]=this.xy(v.s),p=tr.sample(v.s);
       ctx.save();ctx.translate(x,y);ctx.rotate(Math.atan2(p.tz,p.tx)+c.yaw);
       ctx.beginPath();ctx.moveTo(24,0);ctx.lineTo(-16,16);ctx.lineTo(-8,0);ctx.lineTo(-16,-16);ctx.closePath();
       ctx.fillStyle=colours[c.color];ctx.strokeStyle='#fff';ctx.lineWidth=5;ctx.lineJoin='round';ctx.stroke();ctx.fill();ctx.restore();
       this.next(h,c);
     }
     h.gear.textContent=r.count>0?'N':c.gear;h.speed.textContent=Math.round(c.v*3.6);h.ers.style.width=c.energy+'%';h.percent.textContent=Math.round(c.energy)+'%';
     h.gas.style.transform='scaleX('+(c.gas||0).toFixed(2)+')';h.brk.style.transform='scaleX('+(c.brake||0).toFixed(2)+')';
     h.gauge.classList.toggle('boosting',!!c.boost);
     h.stuck=r.t>5&&c.v<2.5&&!c.finish&&c.gas>.3?(h.stuck||0)+1:0;
     const rev=rpm(c),lit=Math.round(rev*15);
     if(h.lit!==lit){h.lit=lit;h.revs.forEach((led,j)=>led.className=j<lit?(j<6?'g':j<11?'r':'b'):'')}
     h.gauge.classList.toggle('limit',rev>.985&&c.gear<8&&r.cfg.manual);
     h.start.hidden=r.t>1;
     if(!h.start.hidden){
       h.start.classList.toggle('go',r.count<=0);
       set(h.start,r.count>0?Array.from({length:5},(_,j)=>'<i class="'+(j<Math.floor((3.5-r.count)*1.9)?'lit':'')+'"></i>').join(''):'Go!');
     }
     const msg=away?(c.finish?c.name+' finished P'+c.rank:''):c.finish?(r.trial?'Finished':'Finished P'+c.rank):c.promptTime>0?c.prompt:c.inpit?'':tr.paved(c.s,c.d)&&c.d>9.35?'Pit entry':Math.abs(c.d)>9.35?'Off track':h.stuck>45?(elTouch(h.box)?'Stuck? Tap reset':'Stuck? Press '+(i?'O':'R')):r.t>1&&r.t<5&&c.v<3?(elTouch(h.box)?'Hold GAS':('Accelerate · '+(i?'↑':'W'))):c.split&&r.t-c.split<3?'Lap '+c.lap+' · '+fmt(c.last)+(c.last<=c.best&&c.lap>1?' · Best':''):r.cfg.manual&&rev>.98&&c.gear<8?'Shift up':c.boost?'ERS active':c.draft?'Slipstream':'';
     h.message.hidden=!msg||r.t<1;if(h.message.textContent!==msg)h.message.textContent=msg;
     h.message.classList.toggle('flag',!!c.finish);
   });
 }
 // What is coming: which way the next corner goes, how far it is and the speed it takes.
 next(h,c){
  const r=this.r,L=r.track.L,s=mod(c.s,L);let best=null;
  this.turns.forEach((t,i)=>{const d=mod(t.s-s,L);if(!best||d<best.d)best={d,i,t}});
  const on=best&&best.d<330&&best.d>6&&!c.finish&&r.count<=0;h.turn.hidden=!on;if(!on)return;
  if(h.turnAt!==best.i){h.turnAt=best.i;const hard=Math.abs(best.t.k)>.022,q=best.t.k>0?1:-1,X=x=>24+q*(x-24);
   h.turn.querySelector('path').setAttribute('d',hard?`M${X(14)} 42 V22 Q${X(14)} 12 ${X(24)} 12 H${X(38)} M${X(30)} 4 L${X(39)} 12 L${X(30)} 20`:`M${X(16)} 43 Q${X(16)} 24 ${X(33)} 11 M${X(20)} 9 L${X(34)} 10 L${X(32)} 24`);
   h.limit=Math.round(r.track.near(best.t.s).limit*3.6/5)*5}
  const b=h.turn.querySelector('b'),m='Turn '+(best.i+1)+' · '+Math.round(best.d/10)*10+' m';if(b.textContent!==m)b.textContent=m;
  const t=h.limit>=300?'Flat out':'About '+h.limit+' km/h',e=h.turn.querySelector('small');if(e.textContent!==t)e.textContent=t;
  h.turn.classList.toggle('fast',c.v*3.6>h.limit+18&&best.d<Math.max(40,(c.v*c.v-(h.limit/3.6)**2)/50));
 }
 // Name tags over other real players
 names(tags){
  const h=this.items[0],seen=new Set();
  for(const t of tags){
   seen.add(t.id);let e=h.tag.get(t.id);
   if(!e){e=document.createElement('div');e.className='tag';e.textContent=this.r.cars[t.id].human?this.r.cars[t.id].name:this.r.cars[t.id].name.slice(0,3).toUpperCase();e.classList.toggle('ai',!this.r.cars[t.id].human);e.style.setProperty('--col',colours[this.r.cars[t.id].color]);h.tags.append(e);h.tag.set(t.id,e)}
   e.hidden=false;e.style.transform='translate(-50%,-100%) translate('+(t.x*100).toFixed(2)+'vw,'+(t.y*100).toFixed(2)+'vh)';e.style.opacity=clamp(((this.r.cars[t.id].human?150:62)-t.far)/(this.r.cars[t.id].human?60:22),0,1);
  }
  for(const [id,e] of h.tag)if(!seen.has(id))e.hidden=true;
 }
}
export class Sound{
 constructor(cfg){this.cfg=cfg;this.beat=-1;this.voices=[]}
 unlock(){
   if(!this.cfg.sound)return;
   try{
    if(!this.ctx){
     const ctx=this.ctx=new AudioContext();
     this.master=ctx.createGain();this.master.gain.value=.34;const lim=ctx.createDynamicsCompressor();lim.threshold.value=-14;lim.ratio.value=6;this.master.connect(lim).connect(ctx.destination);
     const len=ctx.sampleRate*2,buf=ctx.createBuffer(1,len,ctx.sampleRate),d=buf.getChannelData(0);let b=0;for(let i=0;i<len;i++){const w=Math.random()*2-1;b=b*.94+w*.06;d[i]=w*.35+b*1.6}
     const curve=new Float32Array(513);for(let i=0;i<513;i++){const x=i/256-1;curve[i]=Math.tanh(x*2.4)}
     // Noise beds: wind, tyre squeal, kerb and gravel
     const bed=(type,f,q)=>{const src=ctx.createBufferSource(),flt=ctx.createBiquadFilter(),g=ctx.createGain();src.buffer=buf;src.loop=true;flt.type=type;flt.frequency.value=f;flt.Q.value=q;g.gain.value=0;src.connect(flt).connect(g).connect(this.master);src.start(0,Math.random()*2);return {flt,g}};
     // Voices 0 and 1 are the players, 2 is the closest rival.
     for(let i=0;i<3;i++){
      const gain=ctx.createGain();gain.gain.value=0;const pan=ctx.createStereoPanner?.();if(pan)gain.connect(pan).connect(this.master);else gain.connect(this.master);
      const filter=ctx.createBiquadFilter();filter.type='lowpass';filter.frequency.value=1200;filter.Q.value=1.1;filter.connect(gain);
      const drive=ctx.createWaveShaper();drive.curve=curve;drive.connect(filter);
      const parts=[[.5,'sawtooth',.3],[1,'sawtooth',.42],[1.5,'square',.12],[2.012,'sawtooth',.24],[4.01,'sine',.16]].map(([m,type,a])=>{const o=ctx.createOscillator();o.type=type;const g=ctx.createGain();g.gain.value=a;o.connect(g).connect(drive);o.start();return {o,m}});
      this.voices.push({parts,gain,filter,pan});
     }
     this.wind=bed('bandpass',620,.5);this.squeal=bed('bandpass',1550,7);this.rumble=bed('lowpass',130,1);this.spray=bed('highpass',2600,.4);
    }
    if(this.ctx.state==='suspended')this.ctx.resume();
   }catch{}
 }
 set(){this.unlock();if(this.master)this.master.gain.value=this.cfg.sound?.34:0}
 blip(freq,len,vol=.11,type='sine'){
   if(!this.ctx||!this.cfg.sound)return;
   const t=this.ctx.currentTime,o=this.ctx.createOscillator(),g=this.ctx.createGain();
   o.type=type;o.frequency.value=freq;g.gain.setValueAtTime(vol,t);g.gain.exponentialRampToValueAtTime(.0001,t+len);
   o.connect(g).connect(this.master);o.start(t);o.stop(t+len);
 }
 silence(){if(!this.ctx)return;this.beat=-1;const t=this.ctx.currentTime;for(const g of [...this.voices.map(v=>v.gain),...[this.wind,this.squeal,this.rumble,this.spray].filter(Boolean).map(b=>b.g)])g.gain.setTargetAtTime(0,t,.03)}
 update(r){
   if(!this.ctx||!this.cfg.sound||!this.voices.length)return;
   const t=this.ctx.currentTime;
   const step=clamp(Math.floor((3.5-r.count)*1.9),0,5);
   const beat=r.count<=0?6:step;
   if(beat>0&&this.beat!==beat){if(beat<6||r.t<1)this.blip(beat===6?1040:520,beat===6?.49:.18,.35);this.beat=beat}
   const play=(v,c,vol,shift=1)=>{
    const power=rpm(c),pitch=(48+power*205+c.v*.35)*shift*(c.shift>0?.86:1);
    v.parts.forEach(({o,m})=>o.frequency.setTargetAtTime(pitch*m,t,.022));
    v.filter.frequency.setTargetAtTime(500+power*1700+(c.gas||0)*1300,t,.04);v.gain.gain.setTargetAtTime(vol*(.1+.15*(c.gas||0)+.05*power),t,.04);
   };
   r.humans.forEach((c,i)=>{
    const v=this.voices[i];play(v,c,r.duo?.62:1);
    if(c.flash>0&&!v.hit){this.blip(62,.26,.5);this.blip(190,.09,.2,'square')}
    v.hit=c.flash>0;
    // Wheel guns: a rattle to loosen, a clunk as the wheels go on, a rattle to fasten, and the car dropping off its jacks.
    if(c.inpit&&c.hold>0&&!c.fresh){const h=c.hold/(c.need||2.4)*2.2,k=h<.04?0:h<.44?1:h<1.3?2:h<1.8?3:h<2.02?4:5;if((k===1||k===3)&&t>(v.gun||0)){v.gun=t+.045;this.blip(1500+Math.random()*900,.05,.09,'square');this.blip(260,.04,.09,'sawtooth')}if(v.stage!==k){v.stage=k;if(k===2)this.blip(150,.12,.25,'square');if(k===5)this.blip(70,.2,.45)}}else v.stage=-1;
   });
   if(!r.duo)this.voices[1].gain.gain.setTargetAtTime(0,t,.05);
   const c=r.humans[0];let near=null,far=70;
   for(const o of r.cars){if(r.humans.includes(o)||o.gone)continue;const d=Math.abs(r.delta(o.s-c.s));if(d<far){far=d;near=o}}
   const v=this.voices[2];
   if(near){const q=(1-far/70)**2,side=clamp((near.d-c.d)/7,-1,1),pass=1-clamp(Math.sign(r.delta(near.s-c.s))*(near.v-c.v)/340,-.18,.18);play(v,near,q*.55,pass);v.pan?.pan.setTargetAtTime(side,t,.06)}
   else v.gain.gain.setTargetAtTime(0,t,.08);
   const fast=(c.v/95)**2,off=Math.abs(c.d)>9.35&&!c.pit&&!r.track.paved(c.s,c.d),kerb=Math.abs(c.d)>8.05&&!off,bite=!off&&c.v>14?Math.max((c.brake||0)>.75?.45:0,c.slip||0):0,wet=r.track.look.damp>.25;
   this.wind.g.gain.setTargetAtTime(fast*.3,t,.1);this.wind.flt.frequency.setTargetAtTime(420+fast*900,t,.1);
   this.squeal.g.gain.setTargetAtTime(bite*(wet?.05:.16),t,.05);this.squeal.flt.frequency.setTargetAtTime(1250+c.v*7,t,.08);
   this.rumble.g.gain.setTargetAtTime(c.v>4?(off?.8:kerb?.6:0):0,t,.03);this.spray.g.gain.setTargetAtTime(wet?fast*.2:0,t,.1);
 }
}
