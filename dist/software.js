import {teamInk,CARS} from './cars.js';
import {circuitBoard} from './gantry.js';
import {clamp,mix,mod,colours} from './simulation.js';
const tau=Math.PI*2;
const load=src=>{let im=new Image();im.src=src;return im};
const cutout=load('rear.webp'),panorama=load('mountains.webp');
export const assetsReady=Promise.allSettled([cutout.decode(),panorama.decode()]);
function rectBackground(ctx,w,h,id){ctx.fillStyle=id===1?'#c9eaff28':'#3b154c6b';ctx.fillRect(0,0,w,h)}
function buffer(w,h){let c=document.createElement('canvas');c.width=w;c.height=h;return c}
function noise(x){return mod(Math.sin(x*15.71+1.34)*7134.8,1)}
const carCache=[];
function carImage(i){
 if(!cutout.naturalWidth)return null;
 if(!carCache[i]){
   const b=buffer(650,650),ctx=b.getContext('2d');
   ctx.filter=['none','hue-rotate(185deg) saturate(1.4)','hue-rotate(43deg) saturate(1.4)','hue-rotate(255deg)','hue-rotate(145deg)','saturate(0) brightness(1.38)','hue-rotate(320deg)','hue-rotate(90deg)'][i];
   ctx.drawImage(cutout,0,0,650,650);
   carCache[i]=b;
 }
 return carCache[i];
}
function drawCar(ctx,car,x,y,w,view,ghost){
 const im=carImage(car.paint===1?car.color:CARS[car.car]?.color??car.color);
 const h=w*(view?.78:.66);
 ctx.save();ctx.translate(x,y);
 if(ghost)ctx.globalAlpha=.34;
 if(view){ctx.transform(1,0,-car.yaw*.53,1,0,0)}
 ctx.fillStyle='#0507129e';ctx.beginPath();ctx.ellipse(0,-h*.12,w*.53,h*.18,0,0,tau);ctx.fill();
 if(im)ctx.drawImage(im,-w*.5,-h,w,h);
 else{
  ctx.fillStyle='#18191e';ctx.fillRect(-w*.5,-h*.45,w,.4*h);
  ctx.fillStyle=(teamInk(car)||colours[car.color]);ctx.fillRect(-w*.24,-h*.78,w*.48,h*.61);
  ctx.fillStyle='#101119';ctx.fillRect(-w*.46,-h*.56,w*.92,h*.2);
 }
 if(car.brake>.2||car.boost){
  ctx.globalCompositeOperation='lighter';let gr=ctx.createRadialGradient(0,-.18*h,0,0,-.18*h,w*.16);
  gr.addColorStop(0,car.boost?'#28dfff':'#ff1311');gr.addColorStop(1,'#0000');ctx.fillStyle=gr;ctx.fillRect(-w*.23,-h*.5,w*.46,h*.6);
 }
 ctx.restore();
}
function poly(ctx,col,...v){
 ctx.fillStyle=col;ctx.beginPath();ctx.moveTo(v[0],v[1]);for(let i=2;i<v.length;i+=2)ctx.lineTo(v[i],v[i+1]);ctx.closePath();ctx.fill();
}
function cockpit(ctx,c,w,h){
 const m=w/2,sc=Math.min(w/880,h/650),col=(teamInk(c)||colours[c.color]);
 ctx.save();ctx.translate(m,h);ctx.scale(sc,sc);
 let g=ctx.createLinearGradient(0,-210,0,0);g.addColorStop(0,'#363944');g.addColorStop(.48,'#12131a');g.addColorStop(1,'#03040b');
 for(let q of [-1,1]){
  ctx.save();ctx.scale(q,1);
  poly(ctx,'#14151c',0,0,200,-168,230,-165,130,0);
  poly(ctx,'#14151c',0,-48,245,-128,245,-108,100,-10);
  ctx.fillStyle=g;ctx.beginPath();ctx.roundRect(170,-206,126,246,32);ctx.fill();
  ctx.lineWidth=4;ctx.strokeStyle='#30303a';ctx.stroke();
  poly(ctx,col,0,-180,60,-180,215,0,0,0);
  poly(ctx,'#ffffff9e',23,-180,35,-180,95,0,69,0);
  ctx.restore();
 }
 ctx.fillStyle='#090a11';ctx.beginPath();ctx.ellipse(0,9,178,99,0,0,tau);ctx.fill();
 ctx.lineWidth=17;ctx.strokeStyle='#101118';ctx.beginPath();ctx.moveTo(0,-152);ctx.lineTo(0,-288);ctx.moveTo(-171,0);ctx.bezierCurveTo(-341,-390,341,-390,171,0);ctx.stroke();
 ctx.strokeStyle='#51515e';ctx.lineWidth=2;ctx.stroke();ctx.restore();
}
function treeImage(i){
 const image=buffer(180,300),ctx=image.getContext('2d');
 ctx.fillStyle='#3d3027';ctx.fillRect(86,132,8,166);
 for(let j=0;j<164;j++){
   const y=34+noise(j+i)*145,x=90+(noise(j+6)-.5)*(i===1?60:130);
   ctx.fillStyle=['#182d24','#31482d','#384e31','#526436','#73864a'][Math.floor(noise(j+i*2)*3+clamp((x-y*.5)/53,0,1.98))];
   ctx.beginPath();ctx.arc(x,y,5+noise(j+5)*20,0,tau);ctx.fill();
 }
 return image;
}
function stand(){
 const b=buffer(512,192),c=b.getContext('2d');c.fillStyle='#252633';c.fillRect(0,0,512,192);
 for(let i=0;i<1100;i++){let x=i%64*8,y=Math.floor(i/64)*11;
 c.fillStyle=['#aca9b7','#c96752','#626068','#372f46','#a39781','#33497e'][Math.floor(noise(i)*6)];c.fillRect(x,y,6,9);c.fillStyle='#bca692';c.fillRect(x+1,y-2,3,3)}
 return b;
}
export class CanvasRenderer{
 constructor(){this.fallback=true;this.factor=1;this.trees=[0,1,2].map(treeImage);this.crowd=stand();this.canvas=buffer(1,1);this.ctx=this.canvas.getContext('2d',{alpha:false});
  const b=buffer(640,512),c=b.getContext('2d');let d=c.createImageData(640,512);
  for(let i=0;i<d.data.length;i+=4){let v=Math.random()*30+112;d.data[i]=v;d.data[i+1]=v;d.data[i+2]=v;d.data[i+3]=255}
  c.putImageData(d,0,0);this.grain=this.ctx.createPattern(b,'repeat');
 }
 tune(dt){this.sum=(this.sum||0)+dt;this.n=(this.n||0)+1;if(this.sum>2){const fps=this.n/this.sum;this.factor=clamp(this.factor+(fps<39?-.12:fps>56?.05:0),.58,1);this.sum=this.n=0}}
 prepare(el,race){el.replaceChildren(this.canvas);this.race=race;this.sponsors=[circuitBoard(race.track),circuitBoard(race.track,false)];race.cars.forEach(c=>carImage(c.color))}
 draw(){
   let {canvas,ctx,race}=this;
   const res=Math.min(1.5,devicePixelRatio)*(race.cfg.quality===0?.75:race.cfg.quality===1?this.factor:1),w=Math.round((canvas.clientWidth||innerWidth)*res),h=Math.round((canvas.clientHeight||innerHeight)*res/race.players);
   if(canvas.width!==w||canvas.height!==h*race.players){canvas.width=w;canvas.height=h*race.players}
   for(let car of race.humans){
    ctx.save();ctx.translate(0,h*race.humans.indexOf(car));ctx.beginPath();ctx.rect(0,0,w,h);ctx.clip();this.view(ctx,w,h,car);ctx.restore();
   }
 }
 view(ctx,w,h,car){
  const r=this.race,tr=r.track,id=tr.look.dry||tr.look.night?2:tr.look.sky==='golden'?0:1,back=car.back,sign=back?-1:1,chase=car.cam===0&&!back;
  const motion=globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches?0:[0,.57,1][r.cfg.motion??1];
  const s=car.s,base=tr.sample(s),dist=chase?8.65:back?-2:car.cam===1?-.4:-2.6;
  const focal=h*clamp(w/h*.14+.714,.76,1.13)*(car.boost?1-.05*motion:1),height=chase?3.45:back?1.23:car.cam===1?1.12:.84;
  const horizon=h*(chase?.386:.45)+(Math.abs(car.d)>7.8?Math.sin(r.t*43)*h*.002*motion:0);
  ctx.fillStyle=['#e7c598','#98cae7','#df9288'][id];ctx.fillRect(0,0,w,h);
  let bgH=Math.max(h*.63,w*.36),bgW=Math.max(bgH*2.8,w+5);
  if(panorama.naturalWidth){
    let offset=.5+.5*Math.sin(base.angle+(back?Math.PI:0)+.45);
    let left=-offset*(bgW-w);
    ctx.save();if(id===2)ctx.globalAlpha=.84;
    ctx.drawImage(panorama,left,horizon-bgH*.818,bgW,bgH);ctx.restore();if(id)rectBackground(ctx,w,horizon,id);
  }
  const top=horizon-.006*h;
  ctx.fillStyle=['#7d8650','#81944f','#a27670'][id];ctx.fillRect(0,top,w,h);
  const origin=s-dist,offset=mod(sign*origin,tr.ds);
  const proj=depth=>{
    let st=origin+sign*depth,p=tr.sample(st);
    const z=clamp(depth,1,450),a=focal/z;
    const dx=(p.x-base.x)*(-base.tz)+(p.z-base.z)*base.tx;
    const x=w/2+((dx-car.d)*sign-(st-s)*sign*car.yaw*(.3+.12*motion))*a;
    const y=horizon+(height+clamp(base.y+base.dy*(st-s)-p.y,-.037*z,.052*z))*a;
    return {x,y,a,z,st,p};
  };
  const slices=[];let prev=proj(.3);
  for(let i=1;i<=(r.cfg.quality===0?58:r.duo?72:95);i++){
    const d=i*tr.ds-offset;if(d<=.5)continue;
    const pt=proj(d);
    if(prev.y>pt.y||prev.a>pt.a)slices.push([prev,pt,tr.index((pt.st+prev.st)*.5)]);
    prev=pt;
    if(d>48&&pt.p.tx*base.tx+pt.p.tz*base.tz<.28)break;
  }
  const lanes=(p,b,l,r,color)=>{
   poly(ctx,color,p.x+p.a*l,p.y+.6,p.x+p.a*r,p.y+.6,b.x+b.a*r,b.y-.6,b.x+b.a*l,b.y-.6);
  };
  const side=(p,b,q,l,u,color,edge=15)=>{
    const x=p.x+q*p.a*edge,y=b.x+q*b.a*edge;
    poly(ctx,color,x,p.y-l*p.a,y,b.y-l*b.a,y,b.y-u*b.a,x,p.y-u*p.a);
  };
  const rect=(x,y,w,h,col)=>{ctx.fillStyle=col;ctx.fillRect(x,y,w,h)};
  const sky=id===2;
  const road=ctx.createLinearGradient(0,horizon,0,h);
  road.addColorStop(0,sky?'#696176':'#8f8986');road.addColorStop(.45,sky?'#413b52':'#565459');road.addColorStop(1,sky?'#262235':'#323238');
  for(let k=slices.length-1;k>=0;k--){
   let [p,b,ix]=slices[k];
   if(p.y>b.y)rect(0,b.y-.2,w,p.y-b.y+.52,sky?'#a27670':(ix%12<6?'#748545':'#77894a'));
   lanes(p,b,-8,8,road);
   if(ix%2&&p.z<80)lanes(p,b,-8,8,'#ffffff06');
   for(let q of [-1,1]){
    lanes(p,b,q*7.77,q*8.06,'#fff');
    lanes(p,b,q*8.06,q*9.42,Math.abs(p.p.k)>.0025?(ix%2?'#fff6e9':'#ed2534'):q===1?'#5e7575':'#248877');
    lanes(p,b,q*9.42,q*9.6,'#ddd');
    if(p.z<86)for(let lane of [2.15,4.12])lanes(p,b,q*(lane-.26),q*(lane+.26),'#13131c17');
   }
   // Entry road, pit lane and exit road beside the straight
   {const P=tr.pit,z=mod(p.st+tr.L/2,tr.L)-tr.L/2;if(z>P.from&&z<P.out){const o=Math.min(20.8,P.outer(z)),q=sign;lanes(p,b,q>0?9.6:-o,q>0?o:-9.6,'#55585d');if(z>P.from+24&&z<P.out-6)lanes(p,b,q>0?11.2:-11.4,q>0?11.4:-11.2,'#e9e9e4');if(o>15)lanes(p,b,q>0?14.4:-14.6,q>0?14.6:-14.4,'#e8b92e');
    if(z>P.wallFrom&&z<P.wallTo){lanes(p,b,q>0?10.4:-10.9,q>0?10.9:-10.4,'#c8c8c4');side(p,b,q,0,.9,ix%6<3?'#c3202a':'#e9e9e4',10.4)}}}
   if(ix===0){
    for(let j=0;j<32;j++)for(let m=0;m<4;m++){
     let n=m*.14+.16,l=j*.5-8;
     const sub=v=>({x:mix(p.x,b.x,v),y:mix(p.y,b.y,v),a:mix(p.a,b.a,v)});
     lanes(sub(n),sub(n+.14),l,l+.5,(m+j)%2?'#fff':'#111');
    }
   }
   if(ix>tr.N-45&&ix%3===0){
    let center=(ix%2?3:-3)*sign;
    for(let q of [-1,1])lanes(p,b,center+q*1.4,center+q*1.53,'#fff');
    poly(ctx,'#eee',p.x+(center-1.5)*p.a,p.y,p.x+(center+1.5)*p.a,p.y,p.x+(center+1.5)*p.a,p.y-.044*p.a,p.x+(center-1.5)*p.a,p.y-.044*p.a);
   }
   if(!back&&r.cfg.line&&ix%2===0){
    const a=tr.near(p.st),z=tr.near(b.st),col=car.v>a.limit+2?'#ff3439cc':car.v>a.limit-7?'#ffbc24bd':'#27ec9f95';
    poly(ctx,col,p.x+(a.line-.24)*p.a,p.y,p.x+(a.line+.24)*p.a,p.y,b.x+(z.line+.24)*b.a,b.y,b.x+(z.line-.24)*b.a,b.y);
   }
  }
  ctx.save();ctx.translate(0,mod(car.s*18,512));ctx.globalCompositeOperation='overlay';ctx.fillStyle=this.grain;
  ctx.fillRect(0,horizon-mod(car.s*18,512),w,h);ctx.restore();
  const cars=r.cars.filter(o=>o!==car&&!o.gone).map(o=>({c:o,d:r.delta(o.s-origin)*sign}));
  const e=Math.max(0,3.4-Math.max(0,r.count))+(r.count>0?0:r.t),guideAt=12+2.9*e*e;
  if(r.cfg.guide&&!r.trial&&!r.replay&&e<7&&!back)cars.push({guide:r.cfg.guide,d:r.delta(guideAt-origin),c:{d:tr.sample(guideAt).line*.5}});
  let gh=r.ghostFrame();
  if(gh)cars.push({c:{color:1,d:gh[1]},d:r.delta(gh[0]-origin)*sign,ghost:true});
  for(let k=slices.length-1;k>=0;k--){
    const [p,b,ix]=slices[k];
    let a=p.a;
    const main=ix<53||ix>tr.N-50;
    for(let q of [-1,1]){
     let edge=p.x+q*15*a;
     if((b.x+q*14*b.a>w&&edge>w&&q===1)||(b.x+q*14*b.a<0&&edge<0&&q===-1))continue;
     if(main&&q===-sign||ix>tr.N*.68&&ix<tr.N*.73&&q===sign){
      side(p,b,q,0,10,'#303038',19);
      let x=p.x+q*19*a,z=b.x+q*19*b.a;
      ctx.save();ctx.beginPath();ctx.moveTo(x,p.y-2*a);ctx.lineTo(x,p.y-9*a);ctx.lineTo(z,b.y-9*b.a);ctx.lineTo(z,b.y-2*b.a);ctx.clip();
      const dx=Math.abs(x-z)+1;
      ctx.drawImage(this.crowd,ix%8*64,0,64,192,Math.min(x,z),p.y-9*a-1,dx,Math.max(2,b.y-2*b.a-(p.y-9*a)+2));ctx.restore();
      side(p,b,q,10,10.7,'#1c2033',16);side(p,b,q,10.7,10.95,'#eae4d8',16);
      poly(ctx,'#3e4046',p.x+q*16*a,p.y-10*a,p.x+q*24*a,p.y-9*a,b.x+q*24*b.a,b.y-9*b.a,b.x+q*16*b.a,b.y-10*b.a);
      if(ix%5===0)rect(x,p.y-10*a,.2*a,10*a,'#313140');
     }else if(main){
      side(p,b,q,0,8.6,'#cac3bc',21);
      for(let j=0;j<3;j++){
       side(p,b,q,j*2.65+.45,j*2.65+2.35,j===0?'#242632':sky?'#fbd194':'#465168',21);
       rect(p.x+q*21*a,p.y-(j*2.65+2.35)*a,.14*a,2*a,'#e1ddda');
      }
      side(p,b,q,7.95,8.25,'#ff2a30',21);
      side(p,b,q,8.35,8.6,'#2e2a31',20.5);
     }else if(sky){
       const tw=9*a,th=(7+40*noise(ix))*a,tx=p.x+q*(26+17*noise(ix+1))*a;
       if(ix%4===0){
         rect(tx-tw/2,p.y-th,tw,th,'#363757');rect(tx,p.y-th,tw*.5,th,'#494870');rect(tx-tw*.35,p.y-th-.52*a,tw*.7,.52*a,'#413858');
         for(let j=1;j<18;j++)rect(tx-tw*.4,p.y-th*j*.055,tw*.8,th*.012,j%3?'#916c8a':'#edb07b');
       }
     }else{
       const tw=a*(5+noise(ix+3)*6),th=a*(6+noise(ix+2)*10);
       ctx.drawImage(this.trees[ix%3],p.x+q*(20+6*noise(ix))*a-tw/2,p.y-th,tw,th);
     }
     if(ix%21===0){
       const x=p.x+q*15.5*a;
       rect(x,p.y-10*a,.135*a,10*a,'#484548');rect(x-1.4*a,p.y-10.4*a,2.8*a,a*1.14,'#292735');
       for(let j=0;j<5;j++)rect(x-a*1.3+j*.55*a,p.y-10.3*a,.44*a,.87*a,'#fff7cf');
     }
     side(p,b,q,0,1.2,ix%16<8?'#ef2433':ix%16<12?'#12172b':'#eae9e6');
     side(p,b,q,1.2,1.33,'#f9f7f0');
     side(p,b,q,1.33,4,'#232b3838');
     if(p.z<100)for(let j=0;j<4;j++)side(p,b,q,1.56+j*.84,1.6+j*.84,'#202633aa');
     rect(edge,p.y-4.14*a,Math.max(1,.079*a),2.96*a,'#343641');
     if(ix%4===1&&a>8&&Math.abs(edge-b.x-q*15*b.a)>16){
      ctx.fillStyle=ix%16<12?'#fff':'#191a23';ctx.textAlign='center';ctx.font='italic 900 '+a*.55+'px Arial';
      const far=b.x+q*15*b.a, mid=(edge+far)/2;
      ctx.fillText('APEX GP',mid,(p.y+b.y)*.5-.39*a,Math.max(1,Math.abs(edge-far)*.89));
     }
    }
    if(ix===3||ix===Math.round(tr.N*.51)){
      const depth=proj((p.z+b.z)*.5),u=depth.a;
      for(let q of [-1,1]){
        const x=depth.x+q*14.53*u;
        rect(x-.4*u,depth.y-7*u,.8*u,7*u,'#242433');
        rect(x-.22*u,depth.y-7*u,.11*u,7*u,'#818490');
        for(let j=1;j<7;j++)rect(x-.345*u,depth.y-j*.74*u,.7*u,.074*u,'#60616b');
      }
      ctx.drawImage(this.sponsors[ix===3?0:1],depth.x-15*u,depth.y-8.71*u,u*30,u*3.75);
    }
    for(let item of cars){
     if(item.c.gone||item.d<p.z||item.d>=b.z||item.d<3||item.ghost&&Math.abs(item.d-dist)<3)continue;
     const o=item.c,pt=proj(item.d);
     if(item.guide){
       ctx.save();ctx.translate(pt.x+o.d*pt.a,pt.y);ctx.scale(pt.a,pt.a);
       rect(-1,-.58,2,.58,'#13181d');rect(-.96,-.93,1.92,.69,item.guide===2?'#adb7c2':'#e4edff');
       poly(ctx,'#203949',-.95,-.93,-.68,-1.34,.68,-1.34,.95,-.93);
       rect(-.53,-1.44,1.06,.1,'#222');rect(Math.sin(e*23)>0?-.51:0,-1.45,.51,.13,'#ff9900');
       for(const q of [-1,1])rect(q*.7-.2,-.8,.4,.12,'#f83326');
       rect(-.59,-.64,1.18,.23,'#16191e');ctx.fillStyle='white';ctx.textAlign='center';ctx.font='bold .16px Arial';ctx.fillText('SAFETY CAR',0,-.47,1.08);ctx.restore();continue;
     }
     drawCar(ctx,o,pt.x+o.d*pt.a*sign,pt.y,2.8*pt.a,false,item.ghost);
    }
  }
  const haze=ctx.createLinearGradient(0,horizon-h*.105,0,horizon+h*.11);
  haze.addColorStop(0,'#fff3db00');haze.addColorStop(.49,sky?'#e094a633':'#ffd6a744');haze.addColorStop(1,'#ffdfb100');ctx.fillStyle=haze;ctx.fillRect(0,horizon-h*.11,w,h*.23);
  if(chase){
    const size=Math.min(w*.48,h*.365);
    drawCar(ctx,car,w*.5,h*(w<h?.775:.895),size,true,false);
  }else if(!back&&car.cam===1)cockpit(ctx,car,w,h);
  if(motion&&(car.boost||car.v>75)){
   ctx.strokeStyle='#fff3';ctx.lineWidth=1.5;
   for(let i=0;i<36;i++){
    let a=tau*noise(i+9),u=mod(noise(i)+r.t*1.9,1)*.25+.35;
    ctx.beginPath();ctx.moveTo(w*.5+w*u*Math.sin(a),h*.5+h*u*Math.cos(a));ctx.lineTo(w*.5+w*(u+.11)*Math.sin(a),h*.5+h*(u+.11)*Math.cos(a));ctx.stroke();
   }
  }
 }
}
