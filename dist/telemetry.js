import {colours,fmt,clamp,mod,rpm,corners} from './simulation.js';
const esc=n=>String(n).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const elTouch=box=>box.closest('#game')?.classList.contains('touchmode');
export class HUD {
 constructor(el,race){
   this.r=race;this.time=0;
   el.replaceChildren();
   this.items=race.humans.map(c=>{
     let box=document.createElement('div');box.className='hud'+(race.duo?' split':'')+(race.humans.indexOf(c)?' second':'');
     box.style.setProperty('--col',colours[c.color]);
     box.innerHTML='<div class="left"><div class="topbox"><span class="pos"></span><span class="lap"></span></div><div class="board"></div></div><div class="right"><div class="topbox"><label>Lap time</label><b class="timer"></b></div><div class="board best"></div></div><div class="mapbox"><canvas width="460" height="330"></canvas></div><div class="gauge"><div class="rev">'+('<i></i>'.repeat(14))+'</div><div class="dials"><strong></strong><b></b><label>km/h</label></div><div class="energy"><span>ERS</span><div><i></i></div><span class="percent"></span></div></div><div class="start"></div><div class="message" hidden></div>';
     el.append(box);
     const parts={box};for(let k of ['pos','lap','timer','board','best','gauge','start','message','percent'])parts[k]=box.querySelector('.'+k);
     parts.revs=[...box.querySelectorAll('.rev i')];parts.gear=box.querySelector('.dials strong');parts.speed=box.querySelector('.dials b');parts.ers=box.querySelector('.energy i');
     parts.map=box.querySelector('canvas').getContext('2d');return parts;
   });
   this.base=this.drawCircuit();
 }
 // Fit the circuit into the canvas without stretching its shape.
 xy(s){
  const t=this.r.track,[x,y]=t.map(s),k=Math.min(392/t.w,262/t.h);
  return [34+(392-t.w*k)/2+x*t.w*k,34+(262-t.h*k)/2+y*t.h*k];
 }
 // The fixed part of the map is painted once: outline, three sectors, start line and corner numbers.
 drawCircuit(){
  const tr=this.r.track,canvas=document.createElement('canvas');canvas.width=460;canvas.height=330;
  const c=canvas.getContext('2d');c.lineJoin='round';c.lineCap='round';
  const stroke=(from,to,width,color)=>{
   c.beginPath();
   for(let s=from;s<to;s+=tr.ds)c.lineTo(...this.xy(s));
   c.lineTo(...this.xy(to));c.lineWidth=width;c.strokeStyle=color;c.stroke();
  };
  stroke(0,tr.L,22,'#0b0e16d9');
  ['#ff5560','#48c8ff','#ffd04a'].forEach((col,i)=>stroke(tr.L*i/3,tr.L*(i+1)/3,9,col));
  const [sx,sy]=this.xy(0),p=tr.near(0);
  c.save();c.translate(sx,sy);c.rotate(Math.atan2(p.tz,p.tx));
  for(let i=0;i<2;i++)for(let j=0;j<6;j++){c.fillStyle=(i+j)%2?'#14161f':'#fff';c.fillRect(-6+i*6,-18+j*6,6,6)}
  c.restore();
  c.font='700 24px Barlow,Arial';c.textAlign='center';c.textBaseline='middle';c.lineWidth=5;c.strokeStyle='#0b0e16';
  const placed=[];
  corners(tr).forEach((turn,i)=>{
   const q=tr.near(turn.s),[x,y]=this.xy(turn.s),out=turn.k<0?23:-23,lx=x-q.tz*out,ly=y+q.tx*out;
   if(placed.some(([a,b])=>Math.hypot(a-lx,b-ly)<20))return;
   placed.push([lx,ly]);c.strokeText(i+1,lx,ly);c.fillStyle='#e8ebf2';c.fillText(i+1,lx,ly);
  });
  return canvas;
 }
 draw(now,force=false){
   let r=this.r;
   if(now-this.time<32&&!force)return;
   this.time=now;
   r.humans.forEach((c,i)=>{
     let h=this.items[i],tr=r.track,lap=Math.min(r.laps,c.lap+1),best=c.best;
     const set=(el,s)=>{if(el._data!==s){el._data=s;el.innerHTML=s}};
     h.box.classList.toggle('hit',c.flash>0);
     set(h.pos,r.trial?'<label>Time trial</label>':'<label>'+(r.duo?'P'+(i+1)+' · ':'')+'Pos</label><b>'+c.rank+'</b><small> / '+r.total+'</small>');
     set(h.lap,'<label>Lap</label><b>'+lap+'</b><small> / '+r.laps+'</small>');
     h.timer.textContent=c.finish?fmt(c.last):fmt(Math.max(.00001,r.t-c.lapStart));
     if(!r.duo){
       set(h.best,'Best &nbsp; '+fmt(best));
       const j=clamp(c.rank-3,0,Math.max(0,r.total-5));
       set(h.board,r.trial?'Last &nbsp; '+fmt(c.last):r.order.filter(o=>!o.gone).slice(j,j+5).map(o=>'<div class="entry '+(o===c?'me':'')+'" style="--col:'+colours[o.color]+'"><b>'+o.rank+'</b><span>'+esc(o.name)+'</span><span>'+(o===c?'YOU':Math.abs(o.s-c.s).toFixed(0)+' m')+'</span></div>').join(''));
       const ctx=h.map;ctx.clearRect(0,0,460,330);ctx.drawImage(this.base,0,0);
       for(let o of r.cars.slice().reverse()){
         if(o===c||o.gone)continue;
         const [x,y]=this.xy(o.s);ctx.beginPath();ctx.arc(x,y,o.human?11:8,0,Math.PI*2);ctx.fillStyle=colours[o.color];ctx.fill();ctx.strokeStyle=o.human?'#fff':'#111';ctx.lineWidth=3;ctx.stroke();
       }
       // Your car: an arrow pointing the way you are heading.
       const [x,y]=this.xy(c.s),p=tr.sample(c.s);
       ctx.save();ctx.translate(x,y);ctx.rotate(Math.atan2(p.tz,p.tx)+c.yaw);
       ctx.beginPath();ctx.moveTo(19,0);ctx.lineTo(-13,13);ctx.lineTo(-6,0);ctx.lineTo(-13,-13);ctx.closePath();
       ctx.fillStyle=colours[c.color];ctx.strokeStyle='#fff';ctx.lineWidth=4;ctx.lineJoin='round';ctx.stroke();ctx.fill();ctx.restore();
     }
     h.gear.textContent=c.gear;h.speed.textContent=Math.round(c.v*3.6);h.ers.style.width=c.energy+'%';h.percent.textContent=Math.round(c.energy)+'%';
     h.gauge.style.borderBottom=c.boost?'3px solid #5effed':'3px solid transparent';
     const rev=rpm(c);
     h.revs.forEach((led,j)=>led.style.background=j<rev*14?(j<6?'#20dd9e':j<10?'#ff313a':'#80c2ff'):'#464a53');
     h.start.hidden=r.t>1;
     if(!h.start.hidden){
       h.start.classList.toggle('go',r.count<=0);
       set(h.start,r.count>0?Array.from({length:5},(_,j)=>'<i class="'+(j<Math.floor((3.5-r.count)*1.9)?'lit':'')+'"></i>').join(''):'GO');
     }
     let msg=c.finish?'Finished P'+c.rank:c.promptTime>0?c.prompt:Math.abs(c.d)>9.35?'Off track':r.t>1&&r.t<5&&c.v<3?(elTouch(h.box)?'Hold GAS':('Accelerate · '+(i?'↑':'W'))):c.split&&r.t-c.split<3?'Lap '+c.lap+' · '+fmt(c.last):r.cfg.manual&&rev>.98&&c.gear<8?'Shift up':c.boost?'ERS active':c.draft?'Slipstream':'';
     h.message.hidden=!msg||r.t<1;h.message.textContent=msg;
   });
 }
}
export class Sound{
 constructor(cfg){this.cfg=cfg;this.beat=-1;this.voices=[]}
 unlock(){
   if(!this.cfg.sound)return;
   try{
    if(!this.ctx){
     const ctx=this.ctx=new AudioContext();
     this.master=ctx.createGain();this.master.gain.value=.34;this.master.connect(ctx.destination);
     for(let i=0;i<2;i++){
      let gain=ctx.createGain();gain.gain.value=0;gain.connect(this.master);
      const filter=ctx.createBiquadFilter();filter.type='lowpass';filter.frequency.value=1200;filter.connect(gain);
      let osc=[1,2.017,3.998].map((v,j)=>{
        let o=ctx.createOscillator();o.type=j===2?'sine':'sawtooth';
        const g=ctx.createGain();g.gain.value=[.47,.25,.19][j];o.connect(g).connect(filter);o.start();
        return o;
      });
      this.voices.push({osc,gain,filter});
     }
    }
    if(this.ctx.state==='suspended')this.ctx.resume();
   }catch{}
 }
 set(){this.unlock();if(this.master)this.master.gain.value=this.cfg.sound?.34:0}
 blip(freq,len,vol=.11){
   if(!this.ctx||!this.cfg.sound)return;
   let t=this.ctx.currentTime,o=this.ctx.createOscillator(),g=this.ctx.createGain();
   o.type='sine';o.frequency.value=freq;g.gain.setValueAtTime(vol,t);g.gain.exponentialRampToValueAtTime(.0001,t+len);
   o.connect(g).connect(this.master);o.start(t);o.stop(t+len);
 }
 silence(){if(!this.ctx)return;this.beat=-1;this.voices.forEach(v=>v.gain.gain.setTargetAtTime(0,this.ctx.currentTime,.025))}
 update(r){
   if(!this.ctx||!this.cfg.sound)return;
   const t=this.ctx.currentTime;
   const step=clamp(Math.floor((3.5-r.count)*1.9),0,5);
   const beat=r.count<=0?6:step;
   if(beat>0&&this.beat!==beat){this.blip(beat===6?1040:520,beat===6?.49:.18,.35);this.beat=beat}
   r.humans.forEach((c,i)=>{
    const v=this.voices[i],power=rpm(c),pitch=41+power*185+c.v*.47;
    v.osc.forEach((o,j)=>o.frequency.setTargetAtTime(pitch*[1,2.017,3.998][j],t,.035));
    v.filter.frequency.setTargetAtTime(420+power*1100+c.gas*470,t,.04);
    v.gain.gain.setTargetAtTime((.09+.16*c.gas+.045*power)/(r.duo?1.6:1),t,.045);
    if(c.flash>0&&!v.hit)this.blip(67,.23,.43);
    v.hit=c.flash>0;
   });
 }
}
