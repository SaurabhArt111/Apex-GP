// The pit crew: small jointed figures that change four wheels while the car is on its jacks.
// Every figure is built in two poses with the same points, and the graphics chip blends between them, so arms and backs really move.
import * as T from './lib/three.js';
import {carPart} from './fx.js';
import {CARS,teamInk} from './cars.js';
import {PIT,clamp,mix,colours} from './simulation.js';

const PI=Math.PI,ease=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t)};
// Parts marked TEAM take the team colour, everything else keeps its own.
const TEAM='team',SUIT='#22252c',PANEL=TEAM,DARK='#101216',GLOVE='#d8402c',SKIN='#0a0b0d',STEEL='#8a9099';
function figure(joints,extra=()=>{}){
 const list=[],tinted=[],add=(g,col)=>{const c=new T.Color(col===TEAM?'#fff':col),n=(g=g.index?g.toNonIndexed():g).attributes.position.count,a=new Float32Array(n*3);for(let i=0;i<n;i++)a.set([c.r,c.g,c.b],i*3);g.setAttribute('color',new T.BufferAttribute(a,3));(col===TEAM?tinted:list).push(g)};
 const limb=(a,b,r,col,flat=1)=>{const A=new T.Vector3(...a),B=new T.Vector3(...b),d=B.clone().sub(A),g=new T.CapsuleGeometry(r,d.length(),3,9);g.scale(1,1,flat);g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),d.normalize()));g.translate((A.x+B.x)/2,(A.y+B.y)/2,(A.z+B.z)/2);add(g,col)};
 const {hip,chest,head,knee,foot,elbow,hand}=joints,at=(p,x,y=0,z=0)=>[p[0]+x,p[1]+y,p[2]+z];
 const way2=(a,b,t)=>a.map((v,k)=>mix(v,b[k],t)),way=t=>[0,1,2].map(k=>mix(hip[k],chest[k],t));
 limb(hip,way(.18),.152,SUIT,.84);limb(way(.4),chest,.166,TEAM,.8);limb(at(chest,-.11,.07),at(chest,.11,.07),.118,TEAM);limb(way(.22),way(.3),.17,'#e4e7ea',.82);
 for(const i of [0,1]){
  const q=i?1:-1,s=at(chest,q*.215,.09);
  limb(at(hip,q*.095,-.04),knee[i],.088,SUIT);limb(knee[i],at(foot[i],0,.09),.066,SUIT);limb(at(knee[i],0,-.03,.03),at(knee[i],0,.03,.03),.078,'#3a3f48');limb(at(foot[i],0,.045,-.05),at(foot[i],0,.045,.12),.05,DARK);
  limb(s,elbow[i],.066,PANEL);limb(elbow[i],hand[i],.05,SUIT);limb(way2(elbow[i],hand[i],.02),way2(elbow[i],hand[i],.12),.06,TEAM);const g=new T.SphereGeometry(.062,8,6);g.translate(...hand[i]);add(g,GLOVE);
 }
 let g=new T.SphereGeometry(.138,18,14);g.scale(.94,1.05,1.08);g.translate(...head);add(g,'#eceef0');
 g=new T.SphereGeometry(.142,14,12);g.scale(.42,1.05,1.08);g.translate(...head);add(g,TEAM);limb(at(head,0,-.15,-.01),at(head,0,-.1,0),.07,DARK);
 g=new T.SphereGeometry(.143,14,8,PI*.14,PI*.72,PI*.36,PI*.24);g.scale(1,1.06,1.1);g.translate(...at(head,0,0,.006));add(g,SKIN);
 extra(add,limb);
 return [weld(list),weld(tinted)];
}
function weld(list){
 const n=list.reduce((a,x)=>a+x.attributes.position.count,0),out=new T.BufferGeometry();
 for(const k of ['position','normal','color']){const a=new Float32Array(n*3);let o=0;for(const x of list){a.set(x.attributes[k].array,o);o+=x.attributes[k].array.length}out.setAttribute(k,new T.BufferAttribute(a,3))}
 list.forEach(x=>x.dispose());return out;
}
// Everyone faces +z, towards the car. First pose: waiting. Second pose: at work.
const gunBody=z=>(add,limb)=>{limb([0,.5+(z?-.03:.1),.3+z],[0,.47+(z?0:.1),.56+z],.052,DARK);limb([0,.47+(z?0:.1),.56+z],[0,.47+(z?0:.1),.68+z],.036,STEEL);limb([0,.5+(z?-.03:.1),.32+z],[.02,.34+(z?-.03:.1),.27+z],.03,DARK)};
const bar=(y,z,low)=>(add,limb)=>{limb([-.17,y,z],[.17,y,z],.022,STEEL);limb([0,y,z],[0,.14,.86],.026,STEEL);limb([-.2,.12,.86],[.2,.12,.86],.036,DARK);limb([0,.13+low,.86],[0,.17+low,1.12],.045,'#ffcf3a')};
const none=()=>{};
const POSES={
 gun:[[{hip:[0,.5,-.24],chest:[0,.93,-.1],head:[0,1.23,-.04],knee:[[-.17,.5,.18],[.17,.09,.02]],foot:[[-.17,0,.16],[.17,.02,-.4]],elbow:[[-.28,.74,.06],[.29,.76,.02]],hand:[[-.07,.63,.44],[.07,.66,.34]]},gunBody(0)],
      [{hip:[0,.45,-.1],chest:[0,.8,.2],head:[0,1.06,.33],knee:[[-.17,.5,.26],[.17,.09,.1]],foot:[[-.17,0,.22],[.17,.02,-.34]],elbow:[[-.25,.6,.38],[.27,.63,.34]],hand:[[-.07,.5,.66],[.07,.53,.56]]},gunBody(.2)]],
 carry:[[{hip:[0,.8,-.24],chest:[0,1.2,-.1],head:[0,1.51,-.02],knee:[[-.18,.44,.02],[.18,.44,.02]],foot:[[-.19,0,-.12],[.19,0,-.08]],elbow:[[-.38,.96,.04],[.38,.96,.04]],hand:[[-.33,.68,.27],[.33,.68,.27]]},none],
      [{hip:[0,.6,-.2],chest:[0,.9,.14],head:[0,1.16,.3],knee:[[-.22,.4,.14],[.22,.34,.1]],foot:[[-.23,0,-.04],[.23,0,-.22]],elbow:[[-.37,.66,.34],[.37,.66,.34]],hand:[[-.32,.44,.62],[.32,.44,.62]]},none]],
 jack:[[{hip:[0,.9,-.36],chest:[0,1.3,-.2],head:[0,1.61,-.1],knee:[[-.14,.48,-.14],[.15,.46,-.5]],foot:[[-.14,0,-.12],[.15,0,-.74]],elbow:[[-.28,1.12,.04],[.28,1.12,.04]],hand:[[-.13,1.12,.32],[.13,1.12,.32]]},bar(1.12,.32,-.06)],
      [{hip:[0,.72,-.42],chest:[0,.96,-.04],head:[0,1.2,.12],knee:[[-.14,.46,-.02],[.15,.4,-.44]],foot:[[-.14,0,.02],[.15,0,-.76]],elbow:[[-.28,.7,.1],[.28,.7,.1]],hand:[[-.13,.5,.24],[.13,.5,.24]]},bar(.5,.24,.02)]],
 stand:[[{hip:[0,.92,-.1],chest:[0,1.34,-.08],head:[0,1.66,-.04],knee:[[-.12,.5,-.06],[.12,.5,-.06]],foot:[[-.14,0,-.1],[.14,0,-.08]],elbow:[[-.33,1.12,-.04],[.33,1.12,-.04]],hand:[[-.26,.96,.18],[.26,.96,.18]]},none],
      [{hip:[0,.84,-.14],chest:[0,1.18,.12],head:[0,1.46,.25],knee:[[-.14,.46,.02],[.14,.46,-.1]],foot:[[-.16,0,.02],[.16,0,-.26]],elbow:[[-.3,.98,.36],[.3,.98,.36]],hand:[[-.17,.84,.62],[.17,.84,.62]]},none]],
};
// Joins both poses into one geometry: position and normal of the first, p2 and n2 of the second.
function pair(key){
 const [a,b]=POSES[key].map(([j,extra])=>figure(j,extra));
 return a.map((g,i)=>{g.setAttribute('p2',b[i].attributes.position);g.setAttribute('n2',b[i].attributes.normal);return g});
}
const blend=m=>{const own=m.onBeforeCompile,key=m.customProgramCacheKey?.bind(m);m.onBeforeCompile=(s,r)=>{own?.call(m,s,r);s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nattribute vec3 p2,n2;attribute float aMix;').replace('#include <beginnormal_vertex>','#include <beginnormal_vertex>\nobjectNormal=normalize(mix(objectNormal,n2,aMix));').replace('#include <begin_vertex>','#include <begin_vertex>\ntransformed=mix(transformed,p2,aMix);')};m.customProgramCacheKey=()=>(key?key():'')+'crew';return m};
export class Crew{
 constructor(race,cars,phone){
  this.race=race;this.cars=cars;this.group=new T.Group();this.max=phone?3:5;this.busy=race.cars.some(c=>c.pits);
  if(!this.busy)return;
  const body=blend(carPart({color:'#fff',vertexColors:true,roughness:.72,metalness:0})),hard=carPart({color:'#fff',vertexColors:true,roughness:.72,metalness:0}),shade=blend(new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking})),glow=new T.MeshBasicMaterial({color:'#fff',toneMapped:false});
  const make=(g,n,m=hard,mixed=false)=>{const o=new T.InstancedMesh(g,m,n);o.frustumCulled=false;o.castShadow=m!==glow;o.receiveShadow=m!==glow;o.count=0;for(let i=0;i<n;i++)o.setColorAt(i,new T.Color('#fff'));if(mixed){o.mixes=new T.InstancedBufferAttribute(new Float32Array(n),1);o.mixes.setUsage(T.DynamicDrawUsage);g.setAttribute('aMix',o.mixes);o.customDepthMaterial=shade}this.group.add(o);return o};
  this.sets={};for(const [k,n] of [['gun',4],['carry',8],['jack',2],['stand',3]]){const [plain,team]=pair(k);this.sets[k]=make(plain,n*this.max,body,true);this.sets[k].team=make(team,n*this.max,body,true)}
  const tyre=new T.LatheGeometry([[.2,-.16],[.3,-.17],[.335,-.13],[.34,0],[.335,.13],[.3,.17],[.2,.16],[.2,-.16]].map(v=>new T.Vector2(...v)),22).toNonIndexed(),rim=new T.CylinderGeometry(.2,.2,.24,16).toNonIndexed(),band=new T.TorusGeometry(.262,.013,4,26).rotateX(PI/2).translate(0,.168,0).toNonIndexed();
  this.sets.tyre=make(figureless([[tyre,'#141518'],[rim,'#2b2e34']]),8*this.max);
  this.sets.band=make(figureless([[band,'#ffffff']]),8*this.max);
  this.sets.spark=make(new T.BoxGeometry(.012,.012,.09),48*this.max,glow);
  this.sets.light=make(new T.BoxGeometry(.34,.2,.12),this.max,glow);
  this.o=new T.Object3D();this.m=new T.Matrix4();this.base=new T.Matrix4();this.ink=new T.Color();this.white=new T.Color('#fff');this.hot=new T.Color(5,2.1,.5);this.red=new T.Color(3.2,.12,.1);this.green=new T.Color(.15,2.9,.5);this.rings=['#e8202c','#f3c22e','#f2f4f6'].map(c=>new T.Color(c));
  this.group.traverse(o=>o.layers.set(1));
 }
 // Runs once per frame, before the views are drawn. Everything follows from the race state, so replays show the same stop.
 update(place){
  if(!this.busy)return;
  const {race,sets,o,m,base}=this,T0=race.track,L=T0.L,n={};for(const k in sets)n[k]=0;
  const put=(k,x,y,z,turn,ink,act=0,tip=0)=>{const g=sets[k];if(n[k]>=g.instanceMatrix.count)return;const i=n[k]++;o.position.set(x,y,z);o.rotation.set(tip,turn,0,'YXZ');o.updateMatrix();g.setMatrixAt(i,m.multiplyMatrices(base,o.matrix));g.setColorAt(i,g.team?this.white:ink);if(g.mixes)g.mixes.array[i]=act;if(g.team){g.team.setMatrixAt(i,m);g.team.setColorAt(i,ink);g.team.mixes.array[i]=act}};
  const wheel=(x,y,z,q,ring)=>{for(const [k,c] of [['tyre',this.white],['band',ring]]){put(k,x,y,z,0,c);this.lay(sets[k],n[k]-1,base,q)}};
  const spot=c=>{const b=T0.pit.box(c.id);return Math.round((c.s-b)/L)*L+b};
  const list=race.cars.map((c,i)=>[c,i,c.pits?c.s-spot(c):1e9]).filter(([c,,z])=>c.pits&&!c.gone&&(c.call||c.inpit)&&z>-300&&z<75).sort((a,b)=>(b[0].human?1:0)-(a[0].human?1:0)||Math.abs(a[2])-Math.abs(b[2])).slice(0,this.max);
  for(const c of race.cars){const w=this.cars[c.id];if(w.service)w.service(1)}
  for(const [c,i,z] of list){
   const car=this.cars[i],need=c.need||2.4,h=(c.hold||0)/need*2.2,done=!!c.fresh,wheels=car.wheels||[],box=car.size||[-1,0,-2.8,1,1,2.5],old=this.rings[c.comp??1],next=this.rings[c.call?c.call-1:c.comp??1];
   place(o,spot(c),PIT.box,0);o.updateMatrix();base.copy(o.matrix);
   this.ink.set(c.paint===1?colours[c.color]:CARS[c.car]?.crew||teamInk(c)||colours[c.color]);
   const leave=done?ease(.3,3.2,z):0,near=ease(-14,-3,z),ready=ease(-4,-.4,z),work=h>0||done,back=leave*.6+(1-near)*.25;
   const up=work&&!leave?ease(.1,.3,h)*(1-ease(1.86,2.04,h)):0;car.position.y+=up*.085;car.rotation.x+=up*.004*Math.sin(h*31);
   const off=ease(.44,.84,h),on=ease(.86,1.3,h),gone=done||h>1.3;
   if(car.service)car.service(h>.44&&!gone&&!done?0:1);
   const idle=Math.sin(race.t*2.1+i),gun=h>.04&&h<.44||h>1.32&&h<1.8?1:0,lean=Math.max(ease(.02,.12,h)*(1-ease(.44,.6,h)),ease(1.2,1.34,h)*(1-ease(1.8,1.96,h)));
   wheels.forEach((w,wi)=>{
    const p=w.pivot.position,q=Math.sign(p.x)||1,f=p.z<0?-1:1,turn=-q*PI/2,shake=gun?Math.sin(race.t*95+wi)*.012:0,late=wi*.035,X=q*(Math.abs(p.x)+1.06+back),G=q*(Math.abs(p.x)+1.0+back+(1-lean)*.14);
    put('gun',G+q*shake,0,p.z,turn,this.ink,lean*(1-leave));
    if(gun)for(let k=0;k<6;k++){const a=k*1.05+race.t*41+wi*2,e=(race.t*7+k*.37)%1;put('spark',q*(Math.abs(p.x)+.24+e*.35),p.y+Math.sin(a)*e*.42-e*e*.2,p.z+Math.cos(a)*e*.42,a,this.hot,0,a*1.7)}
    const zo=p.z+f*.84,zn=p.z-f*.84,reach=ease(.3,.5,h)*(1-ease(.6,.95,h)),give=ease(.8,1,h)*(1-ease(1.3,1.55,h));
    put('carry',X,0,zo,turn+q*f*.42*(1-ease(.75,1.1,h)),this.ink,done?0:Math.max(reach,.16+.05*idle*(1-near)));
    put('carry',X,0,zn,turn-q*f*.42*(1-ease(1.3,1.7,h)),this.ink,done?0:Math.max(give,.12+.05*idle));
    const hx=X-q*.3,wy=p.y+up*.085,o2=ease(.44+late,.84+late,h),n2=ease(.86+late,1.26+late,h);
    // Tyres travel from the hub to a pair of hands, and from hands to the hub.
    if(h>.44||done)wheel(mix(p.x,hx,o2),mix(wy,.68,o2)+Math.sin(o2*PI)*.07,mix(p.z,zo-f*.04,o2),q,done?this.rings[1]:old);
    if(!gone)wheel(mix(hx,p.x,n2),mix(.68,wy,n2)+Math.sin(n2*PI)*.07,mix(zn+f*.04,p.z,n2),q,next);
   });
   // Jacks in front and behind, one mechanic steadying each side, and one more who watches the lane and gives the signal.
   const slide=(1-ease(-1.4,-.1,z)+ease(1.88,2.15,h)+leave)*1.9,lift=ease(.06,.26,h)*(1-ease(1.86,2.02,h));
   put('jack',Math.min(slide,2.6),0,box[2]-1.04,0,this.ink,done?0:lift);put('jack',done&&leave?leave*1.9:(1-ready)*1.9,0,box[5]+1.0+(1-ready)*.3,PI,this.ink,done?0:lift);
   put('stand',1.62+back,0,-.35,-PI/2,this.ink,done?0:lift);put('stand',-1.62-back,0,-.35,PI/2,this.ink,done?0:lift);
   put('stand',2.1+back*.5,0,box[2]-.75,-PI*.85,this.ink,h>1.9||done?.9:.05);
   put('light',0,2.66,box[2]+.1,0,done||h>2.12?this.green:this.red);
  }
  for(const k in sets)for(const g of [sets[k],sets[k].team])if(g){g.count=n[k];g.visible=n[k]>0;if(n[k]){g.instanceMatrix.needsUpdate=g.instanceColor.needsUpdate=true;if(g.mixes)g.mixes.needsUpdate=true}}
 }
 // Turn the last tyre so that its face points sideways, away from the car.
 lay(g,i,base,q){const {o,m}=this;o.rotation.set(0,0,-q*PI/2);o.updateMatrix();g.setMatrixAt(i,m.multiplyMatrices(base,o.matrix))}
}
function figureless(parts){
 const n=parts.reduce((a,[g])=>a+g.attributes.position.count,0),out=new T.BufferGeometry(),P=new Float32Array(n*3),N=new Float32Array(n*3),C=new Float32Array(n*3);let o=0;
 for(const [g,col] of parts){const c=new T.Color(col);P.set(g.attributes.position.array,o);N.set(g.attributes.normal.array,o);for(let i=0;i<g.attributes.position.count;i++)C.set([c.r,c.g,c.b],o+i*3);o+=g.attributes.position.array.length}
 out.setAttribute('position',new T.BufferAttribute(P,3));out.setAttribute('normal',new T.BufferAttribute(N,3));out.setAttribute('color',new T.BufferAttribute(C,3));return out;
}
