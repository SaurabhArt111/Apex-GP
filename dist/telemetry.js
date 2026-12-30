import {colours,fmt,clamp,mod,mix,rpm,corners} from './simulation.js';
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
// Top-down diagram driven by simulation time, so pausing also stops the wheel change.
function serviceBoard(h,c){
 h.box.classList.add('withPit');const a=h.pit=document.createElement('div');a.className='pitstatus';h.box.querySelector('.left .topbox').after(a);
 const v=h.service=document.createElement('div');v.className='pitview';v.hidden=true;h.box.append(v);
 const wheels=[-1,1].map(k=>[66,187].map(x=>'<g transform="translate('+x+' 60) scale(1 '+k+')"><path d="M0 12v28" stroke="#aab9b9" stroke-width="3"/><g class="tyreset"><rect x="-13" y="23" width="26" height="16" rx="3" fill="#15191d" stroke="#f3c94c" stroke-width="2"/><circle cy="45" r="6" fill="#ddd"/></g></g>').join('')).join('');
 v.innerHTML='<small>PIT LANE</small><svg viewBox="0 0 248 120"><path fill="#243841" d="M0 0h248v120H0z"/><path fill="none" stroke="#cee6e7" stroke-width="2" d="M21 12h206v96H21ZM0 60h21m206 0h21"/><g fill="'+colours[c.color]+'" stroke="#020e16" stroke-width="2"><path d="M32 54h60l19-17h45l42 17h14v12h-14l-42 17h-45L92 66H32z"/><path d="M30 24h14v72H30zM206 32h13v56h-13z"/></g><ellipse cx="111" cy="60" rx="15" ry="10" fill="#090e14"/><circle cx="116" cy="60" r="6" fill="white"/>'+wheels+'</svg><strong></strong>';
 h.sets=v.querySelectorAll('.tyreset');h.timeLeft=v.querySelector('strong');
}
function showStop(h,c,lap){
 if(!h.pit)serviceBoard(h,c);
 const t=c.pit?.t;
 const status='<b>Tyres '+Math.round(100*c.tyre)+'%</b>'+(c.pit?'Auto pit':c.served?'Stop complete':lap===c.boxLap?'Box this lap':'Box on lap '+c.boxLap);
 if(h.lastPit!==status){h.lastPit=status;h.pit.innerHTML=status}
 h.service.hidden=!c.pit;
 if(c.pit){
   const u=clamp((t-5)/2.4,0,1);
   h.sets.forEach(g=>{g.setAttribute('transform','translate(0 '+(14*Math.sin(u*Math.PI))+')');g.firstChild.setAttribute('stroke',u>.5?'#7af7c2':'#f3c94c')});
   h.timeLeft.textContent=t<5?'Entry · '+(5-t).toFixed(1)+' s':t<7.4?'Tyres · '+(7.4-t).toFixed(1)+' s':'Exit · '+(12.4-t).toFixed(1)+' s';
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
     if(c.boxLap)showStop(h,c,lap);
     h.timer.textContent=c.finish?fmt(c.last):fmt(Math.max(.00001,cur));
     if(!r.duo){
       if(slow){
        const d=h.delta;set(h.best,'<div>Best <b>'+fmt(best)+'</b></div>'+(d===null||d===undefined?'':'<div class="delta '+(d<0?'up':'down')+'">'+(d<0?'−':'+')+Math.abs(d).toFixed(2)+'</div>')+(net?'<div>Ping <b>'+Math.round(net.clock.rtt)+' ms</b></div>':''));
        const from=clamp(c.rank-4,0,Math.max(0,r.order.length-7)),rows=r.order.filter(o=>!o.gone).slice(from,from+7);
        set(h.board,r.trial?'<div>Last <b>'+fmt(c.last)+'</b></div>':rows.map(o=>{
         const g=(c.s-o.s)/Math.max(18,(o.rank<c.rank?c:o).v);
         return '<div class="entry '+(o===c?'me':'')+(o.away?' away':'')+'" style="--col:'+colours[o.color]+'"><b>'+o.rank+'</b><span>'+(o.human&&o!==c?'● ':'')+esc(o.name)+'</span><span>'+(o.finish?'Done':o.pit?'PIT':o===c?'You':o.away?'Offline':r.t<4?'':gapText(g))+'</span></div>'}).join(''));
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
     const msg=away?(c.finish?c.name+' finished P'+c.rank:''):c.finish?(r.trial?'Finished':'Finished P'+c.rank):c.promptTime>0?c.prompt:Math.abs(c.d)>9.35?'Off track':h.stuck>45?(elTouch(h.box)?'Stuck? Tap reset':'Stuck? Press '+(i?'O':'R')):r.t>1&&r.t<5&&c.v<3?(elTouch(h.box)?'Hold GAS':('Accelerate · '+(i?'↑':'W'))):c.split&&r.t-c.split<3?'Lap '+c.lap+' · '+fmt(c.last)+(c.last<=c.best&&c.lap>1?' · Best':''):r.cfg.manual&&rev>.98&&c.gear<8?'Shift up':c.boost?'ERS active':c.draft?'Slipstream':'';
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
   if(!e){e=document.createElement('div');e.className='tag';e.textContent=this.r.cars[t.id].name;e.style.setProperty('--col',colours[this.r.cars[t.id].color]);h.tags.append(e);h.tag.set(t.id,e)}
   e.hidden=false;e.style.transform='translate(-50%,-100%) translate('+(t.x*100).toFixed(2)+'vw,'+(t.y*100).toFixed(2)+'vh)';e.style.opacity=clamp((150-t.far)/60,0,1);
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
   });
   if(!r.duo)this.voices[1].gain.gain.setTargetAtTime(0,t,.05);
   const c=r.humans[0];let near=null,far=70;
   for(const o of r.cars){if(r.humans.includes(o)||o.gone)continue;const d=Math.abs(r.delta(o.s-c.s));if(d<far){far=d;near=o}}
   const v=this.voices[2];
   if(near){const q=(1-far/70)**2,side=clamp((near.d-c.d)/7,-1,1),pass=1-clamp(Math.sign(r.delta(near.s-c.s))*(near.v-c.v)/340,-.18,.18);play(v,near,q*.55,pass);v.pan?.pan.setTargetAtTime(side,t,.06)}
   else v.gain.gain.setTargetAtTime(0,t,.08);
   const fast=(c.v/95)**2,off=Math.abs(c.d)>9.35,kerb=Math.abs(c.d)>8.05&&!off,bite=!off&&c.v>14?Math.max((c.brake||0)>.75?.45:0,c.slip||0):0,wet=r.track.look.damp>.25;
   this.wind.g.gain.setTargetAtTime(fast*.3,t,.1);this.wind.flt.frequency.setTargetAtTime(420+fast*900,t,.1);
   this.squeal.g.gain.setTargetAtTime(bite*(wet?.05:.16),t,.05);this.squeal.flt.frequency.setTargetAtTime(1250+c.v*7,t,.08);
   this.rumble.g.gain.setTargetAtTime(c.v>4?(off?.8:kerb?.6:0):0,t,.03);this.spray.g.gain.setTargetAtTime(wet?fast*.2:0,t,.1);
 }
}
