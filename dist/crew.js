// The pit crew: small jointed figures that change four wheels while the car is on its jacks.
import * as T from './lib/three.js';
import {carPart} from './fx.js';
import {CARS,teamInk} from './cars.js';
import {PIT,boxAt,clamp,mix,colours} from './simulation.js';

const PI=Math.PI,ease=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t)};
// Parts marked TEAM take the team colour, everything else keeps its own.
const TEAM='team',SUIT='#22252c',PANEL=TEAM,DARK='#101216',GLOVE='#d8402c',SKIN='#0a0b0d',STEEL='#8a9099';
function figure(joints,extra=()=>{}){
 const list=[],tinted=[],add=(g,col)=>{const c=new T.Color(col===TEAM?'#fff':col),n=(g=g.index?g.toNonIndexed():g).attributes.position.count,a=new Float32Array(n*3);for(let i=0;i<n;i++)a.set([c.r,c.g,c.b],i*3);g.setAttribute('color',new T.BufferAttribute(a,3));(col===TEAM?tinted:list).push(g)};
 const limb=(a,b,r,col,flat=1)=>{const A=new T.Vector3(...a),B=new T.Vector3(...b),d=B.clone().sub(A),g=new T.CapsuleGeometry(r,d.length(),3,9);g.scale(1,1,flat);g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),d.normalize()));g.translate((A.x+B.x)/2,(A.y+B.y)/2,(A.z+B.z)/2);add(g,col)};
 const {hip,chest,head,knee,foot,elbow,hand}=joints,at=(p,x,y=0,z=0)=>[p[0]+x,p[1]+y,p[2]+z];
 limb(hip,chest,.165,SUIT,.78);limb(at(chest,-.12,.08),at(chest,.12,.08),.125,PANEL);limb(at(hip,0,.12,.02),at(chest,0,-.1,.02),.168,PANEL,.8);limb(at(hip,0,.02),at(hip,0,.07),.172,DARK,.8);
 for(const i of [0,1]){
  const q=i?1:-1,s=at(chest,q*.215,.09);
  limb(at(hip,q*.095,-.04),knee[i],.088,SUIT);limb(knee[i],at(foot[i],0,.09),.066,SUIT);limb(at(foot[i],0,.045,-.05),at(foot[i],0,.045,.12),.05,DARK);
  limb(s,elbow[i],.066,PANEL);limb(elbow[i],hand[i],.05,SUIT);const g=new T.SphereGeometry(.062,8,6);g.translate(...hand[i]);add(g,GLOVE);
 }
 let g=new T.SphereGeometry(.152,16,12);g.scale(.94,1.04,1.08);g.translate(...head);add(g,TEAM);
 g=new T.SphereGeometry(.15,14,8,PI*.14,PI*.72,PI*.36,PI*.24);g.scale(1,1.06,1.12);g.translate(...at(head,0,0,.006));add(g,SKIN);
 extra(add,limb);
 return [weld(list),weld(tinted)];
}
function weld(list){
 const n=list.reduce((a,x)=>a+x.attributes.position.count,0),out=new T.BufferGeometry();
 for(const k of ['position','normal','color']){const a=new Float32Array(n*3);let o=0;for(const x of list){a.set(x.attributes[k].array,o);o+=x.attributes[k].array.length}out.setAttribute(k,new T.BufferAttribute(a,3))}
 list.forEach(x=>x.dispose());return out;
}
const POSES={
 // Everyone faces +z, towards the car.
 gun:()=>figure({hip:[0,.47,-.18],chest:[0,.86,.04],head:[0,1.15,.13],knee:[[-.17,.5,.22],[.17,.09,.06]],foot:[[-.17,0,.2],[.17,.02,-.36]],elbow:[[-.27,.68,.2],[.28,.7,.16]],hand:[[-.07,.52,.46],[.07,.55,.36]]},(add,limb)=>{limb([0,.5,.3],[0,.47,.56],.052,DARK);limb([0,.47,.56],[0,.47,.66],.036,STEEL);limb([0,.5,.32],[.02,.34,.27],.03,DARK)}),
 carry:()=>figure({hip:[0,.72,-.22],chest:[0,1.1,0],head:[0,1.4,.09],knee:[[-.2,.42,.06],[.2,.42,.06]],foot:[[-.21,0,-.1],[.21,0,-.06]],elbow:[[-.37,.86,.1],[.37,.86,.1]],hand:[[-.33,.55,.33],[.33,.55,.33]]}),
 jack:()=>figure({hip:[0,.8,-.3],chest:[0,1.12,0],head:[0,1.41,.12],knee:[[-.14,.46,-.02],[.15,.44,-.34]],foot:[[-.14,0,.02],[.15,0,-.6]],elbow:[[-.28,.88,.16],[.28,.88,.16]],hand:[[-.13,.72,.38],[.13,.72,.38]]},(add,limb)=>{limb([-.17,.72,.4],[.17,.72,.4],.022,STEEL);limb([0,.72,.4],[0,.14,.86],.026,STEEL);limb([-.2,.12,.86],[.2,.12,.86],.036,DARK);limb([0,.13,.86],[0,.17,1.12],.045,'#ffcf3a')}),
 stand:()=>figure({hip:[0,.88,0],chest:[0,1.3,.02],head:[0,1.62,.06],knee:[[-.12,.48,.03],[.12,.48,.03]],foot:[[-.14,0,0],[.14,0,.02]],elbow:[[-.3,1.12,.18],[.3,1.12,.18]],hand:[[-.16,1.0,.42],[.16,1.0,.42]]}),
};
export class Crew{
 constructor(race,cars,phone){
  this.race=race;this.cars=cars;this.group=new T.Group();this.max=phone?3:6;this.busy=race.cars.some(c=>c.boxLap);
  if(!this.busy)return;
  const m=carPart({color:'#fff',vertexColors:true,roughness:.72,metalness:0}),make=(g,n)=>{const o=new T.InstancedMesh(g,m,n);o.frustumCulled=false;o.castShadow=o.receiveShadow=true;o.count=0;for(let i=0;i<n;i++)o.setColorAt(i,new T.Color('#fff'));this.group.add(o);return o};
  this.sets={};for(const [k,n] of [['gun',4],['carry',8],['jack',2],['stand',2]]){const [plain,team]=POSES[k]();this.sets[k]=make(plain,n*this.max);this.sets[k].team=make(team,n*this.max)}
  const tyre=new T.LatheGeometry([[.2,-.16],[.3,-.17],[.335,-.13],[.34,0],[.335,.13],[.3,.17],[.2,.16],[.2,-.16]].map(v=>new T.Vector2(...v)),22).toNonIndexed(),rim=new T.CylinderGeometry(.2,.2,.24,16).toNonIndexed(),band=new T.TorusGeometry(.262,.011,4,26).rotateX(PI/2).translate(0,.168,0).toNonIndexed();
  this.sets.tyre=make(figureless([[tyre,'#141518'],[rim,'#2b2e34'],[band,'#f3c22e']]),8*this.max);
  this.o=new T.Object3D();this.m=new T.Matrix4();this.base=new T.Matrix4();this.ink=new T.Color();this.white=new T.Color('#fff');
  this.group.traverse(o=>o.layers.set(1));
 }
 // Runs once per frame, before the views are drawn.
 update(place){
  if(!this.busy)return;
  const {race,sets,o,m,base}=this,L=race.track.L,n={gun:0,carry:0,jack:0,stand:0,tyre:0};
  const put=(k,x,y,z,turn,ink,tip=0)=>{const g=sets[k],i=n[k]++;o.position.set(x,y,z);o.rotation.set(tip,turn,0,'YXZ');o.updateMatrix();g.setMatrixAt(i,m.multiplyMatrices(base,o.matrix));if(g.team){g.team.setMatrixAt(i,m);g.team.setColorAt(i,ink)}};
  const list=race.cars.map((c,i)=>[c,i,c.boxLap?c.s-(c.boxLap*L+boxAt(c.id)):1e9]).filter(([c,,z])=>c.boxLap&&!c.gone&&z>-340&&z<(c.human?90:45)).sort((a,b)=>(b[0].human?1:0)-(a[0].human?1:0)||Math.abs(a[2])-Math.abs(b[2])).slice(0,this.max);
  for(const c of race.cars){const w=this.cars[c.id];if(w.service)w.service(1)}
  for(const [c,i,z] of list){
   const car=this.cars[i],h=c.hold||0,done=!!c.fresh,wheels=car.wheels||[],box=car.size||[-1,0,-2.8,1,1,2.5];
   place(o,c.boxLap*L+boxAt(c.id),PIT.box,0);o.updateMatrix();base.copy(o.matrix);
   this.ink.set(c.paint===1?colours[c.color]:CARS[c.car]?.crew||teamInk(c)||colours[c.color]);
   const leave=done&&!h?1:done?ease(0,2.5,z):0,ready=ease(-5,-.4,z),out=h>0&&!done||done?1:0,back=leave*.55+(1-ready)*.35;
   const up=out&&!leave?ease(.12,.3,h)*(1-ease(2.02,2.2,h)):0;if(out||h)car.position.y+=up*.075;
   const off=ease(.42,.8,h),on=ease(.86,1.3,h),gone=done||h>1.3;
   if(car.service)car.service(h>.42&&!gone&&!done?0:1);
   for(const w of wheels){
    const p=w.pivot.position,q=Math.sign(p.x)||1,f=p.z<0?-1:1,turn=-q*PI/2,bob=Math.sin((race.t+i)*3+p.x+p.z)*.012;
    const reach=h>.05&&h<.42||h>1.32&&h<1.95?0:.24;
    put('gun',q*(Math.abs(p.x)+.93+reach*out+back),0,p.z,turn,this.ink);
    const X=q*(Math.abs(p.x)+1.08+back),zo=p.z+f*.86,zn=p.z-f*.86;
    put('carry',X,bob,zo,turn+q*f*.35*(1-ease(.6,1.1,h)),this.ink);put('carry',X,-bob,zn,turn-q*f*.35*(1-ease(1.2,1.6,h)),this.ink);
    const hx=X-q*.36,wy=p.y+up*.075;
    // Tyres travel from the hub to a pair of hands, and from hands to the hub.
    if(h>.42||done)put('tyre',mix(p.x,hx,off),mix(wy,.6,off)+Math.sin(off*PI)*.06,mix(p.z,zo-f*.04,off),0,this.white,0),this.lay(sets.tyre,n.tyre-1,base,q);
    if(!gone)put('tyre',mix(hx,p.x,on),mix(.6,wy,on)+Math.sin(on*PI)*.06,mix(zn+f*.04,p.z,on),0,this.white,0),this.lay(sets.tyre,n.tyre-1,base,q);
   }
   const slide=(1-ease(-1.2,0,z)+leave)*2.3;
   put('jack',slide,0,box[2]-1.02,0,this.ink);put('jack',done&&leave?slide:ready<1?(1-ready)*2.3:0,0,box[5]+1.0+(1-ready)*.4,PI,this.ink);
   put('stand',1.75+back,0,-.35,-PI/2,this.ink);put('stand',-1.75-back,0,-.35,PI/2,this.ink);
  }
  for(const k in sets)for(const g of [sets[k],sets[k].team])if(g){g.count=n[k];g.visible=n[k]>0;if(n[k])g.instanceMatrix.needsUpdate=g.instanceColor.needsUpdate=true}
 }
 // Turn the last tyre so that its face points sideways, away from the car.
 lay(g,i,base,q){const {o,m}=this;o.rotation.set(0,0,-q*PI/2);o.updateMatrix();g.setMatrixAt(i,m.multiplyMatrices(base,o.matrix))}
}
function figureless(parts){
 const n=parts.reduce((a,[g])=>a+g.attributes.position.count,0),out=new T.BufferGeometry(),P=new Float32Array(n*3),N=new Float32Array(n*3),C=new Float32Array(n*3);let o=0;
 for(const [g,col] of parts){const c=new T.Color(col);P.set(g.attributes.position.array,o);N.set(g.attributes.normal.array,o);for(let i=0;i<g.attributes.position.count;i++)C.set([c.r,c.g,c.b],o+i*3);o+=g.attributes.position.array.length}
 out.setAttribute('position',new T.BufferAttribute(P,3));out.setAttribute('normal',new T.BufferAttribute(N,3));out.setAttribute('color',new T.BufferAttribute(C,3));return out;
}
