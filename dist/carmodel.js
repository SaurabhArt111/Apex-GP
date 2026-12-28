// The detailed 3D car and steering wheel, loaded from compact files made for this game.
// Car: based on "2026 Cadillac MAC-26" by Dave Love SketchFab (sketchfab.com/Tyler_Dave), CC BY 4.0. Recoloured, badges removed, reduced from 260k to 57k triangles.
// Wheel: based on "Race Steering wheel - Lamborghini Essenza SCV12" by SDC PERFORMANCE (sketchfab.com/3Duae), CC BY 4.0. Badge and screen replaced, reduced from 328k to 15k triangles.
import * as T from './lib/three.js';
import {colours} from './simulation.js';
import {carPaint,carPart,carDecal,carLight} from './fx.js';

let car=null,wheel=null;
async function read(url){
 // The single-file edition carries the models as text.
 const packed=globalThis.APEX_FILES?.[url],b=packed?Uint8Array.from(atob(packed),c=>c.charCodeAt(0)).buffer:await (await fetch(url)).arrayBuffer(),n=new DataView(b).getUint32(0,true),h=JSON.parse(new TextDecoder().decode(new Uint8Array(b,4,n))),o=4+n,parts={};
 for(const p of h.parts){
  const P=new Int16Array(b,o+p.p,p.n*3),N=new Int8Array(b,o+p.q,p.n*3),C=new Uint8Array(b,o+p.c,p.n*3),pos=new Float32Array(p.n*3),col=new Float32Array(p.n*3);
  for(let i=0;i<pos.length;i++){pos[i]=P[i]/p.scale;col[i]=(C[i]/255)**2.2}
  const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(pos,3));g.setAttribute('normal',new T.BufferAttribute(new Int8Array(N),3,true));g.setAttribute('color',new T.BufferAttribute(col,3));
  g.setIndex(new T.BufferAttribute(p.wide?new Uint32Array(b,o+p.x,p.i):new Uint16Array(b,o+p.x,p.i),1));g.computeBoundingSphere();g.keep=true;parts[p.name]=g;
 }
 return {...h,parts};
}
// Resolves true when the models are ready. The game falls back to its built-in car if a file cannot be read.
let loading=null;
export const modelsReady=()=>loading||=typeof document==='undefined'||typeof fetch==='undefined'||typeof location==='undefined'?Promise.resolve(false):Promise.all([read('car.bin'),read('wheel.bin')]).then(([a,b])=>{car=a;wheel=b;return true}).catch(e=>{console.warn('Built-in car used',e);return false});
export const hasModel=()=>!!car;

const paper=(w,h,draw)=>{const c=document.createElement('canvas');c.width=w;c.height=h;draw(c.getContext('2d'),w,h);const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=8;return t};
const words=(text,ink,w=1024,h=160)=>carDecal(paper(w,h,(c)=>{c.translate(w/2,h/2);c.transform(1,0,-.2,1,0,0);c.font='italic 900 '+h*.86+'px Exo,Arial';c.textAlign='center';c.textBaseline='middle';c.fillStyle=ink;c.fillText(text,0,h*.05,w*.92)}));
const clampTurn=x=>Math.max(-1,Math.min(1,x||0));
let solidFar=null;
// One merged low-detail mesh per colour, used for shadows and for cars in the distance.
const farCache=new Map();
function farGeometry(colour){
 if(farCache.has(colour))return farCache.get(colour);
 const list=[['paint_lo',new T.Color(colours[colour])],['carbon_lo',new T.Color('#1b1d21')],['detail_lo',null]];
 car.wheels.forEach((w,i)=>list.push(['tyre'+i+'_lo',new T.Color('#141517'),w],['hub'+i+'_lo',null,w]));
 let n=0,k=0,at=0;for(const [name] of list){n+=car.parts[name].attributes.position.count;k+=car.parts[name].index.count}
 const pos=new Float32Array(n*3),nor=new Float32Array(n*3),col=new Float32Array(n*3),idx=new Uint32Array(k);let j=0;
 for(const [name,ink,w] of list){const g=car.parts[name],a=g.attributes,c=a.position.count;
  for(let i=0;i<c;i++){pos[(at+i)*3]=a.position.getX(i)+(w?.x||0);pos[(at+i)*3+1]=a.position.getY(i)+(w?.y||0);pos[(at+i)*3+2]=a.position.getZ(i)+(w?.z||0);nor[(at+i)*3]=a.normal.getX(i);nor[(at+i)*3+1]=a.normal.getY(i);nor[(at+i)*3+2]=a.normal.getZ(i);
   if(ink){const low=name==='paint_lo'&&a.position.getY(i)<.235;col[(at+i)*3]=low?.012:ink.r;col[(at+i)*3+1]=low?.013:ink.g;col[(at+i)*3+2]=low?.016:ink.b}else for(let q=0;q<3;q++)col[(at+i)*3+q]=a.color.array[i*3+q]}
  for(let i=0;i<g.index.count;i++)idx[j++]=g.index.getX(i)+at;at+=c}
 const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(pos,3));g.setAttribute('normal',new T.BufferAttribute(nor,3));g.setAttribute('color',new T.BufferAttribute(col,3));g.setIndex(new T.BufferAttribute(idx,1));g.keep=true;farCache.set(colour,g);return g;
}
export function realCar(info,{hero=true,ghost=false}={}){
 const G=new T.Group(),L=hero?'':'_lo',own=[],team=colours[info.color],pale=info.color===5,add=(g,m,parent=G)=>{const o=new T.Mesh(g,m);parent.add(o);return o};
 G.wheels=[];
 if(ghost){
  const see=new T.MeshBasicMaterial({color:'#78deff',transparent:true,opacity:.2,depthWrite:false});add(farGeometry(info.color),see);
  G.cockpit=G.far=()=>{};G.updateWheels=()=>{};G.stop={material:{color:new T.Color()}};G.spare=[];return G;
 }
 const paint=carPaint(team,pale?'#15171c':'#f4f4f2'),carbon=carPart({color:'#24272d',roughness:.42,metalness:.3},true),detail=carPart({color:'#fff',vertexColors:true,roughness:.5,metalness:.25});
 const near=new T.Group();G.add(near);
 add(car.parts['paint'+L],paint,near);add(car.parts['carbon'+L],carbon,near);add(car.parts['detail'+L],detail,near);
 const strut=add(car.parts.strut,carbon,near);
 G.stop=add(car.parts.lamp,carLight(0x5a0a10),near);
 const rubber=carPart({color:'#1a1b1e',roughness:.86,metalness:0}),hub=carPart({color:'#fff',vertexColors:true,roughness:.35,metalness:.55}),band=carLight('#e8202c');
 car.wheels.forEach((w,i)=>{
  const pivot=new T.Group(),spin=new T.Group(),q=Math.sign(w.x);pivot.position.set(w.x,w.y,w.z);pivot.add(spin);near.add(pivot);
  add(car.parts['tyre'+i+L],rubber,spin);add(car.parts['hub'+i+L],hub,spin);
  if(hero){const r=new T.TorusGeometry(.283,.0055,5,40);r.rotateY(Math.PI/2);r.scale(.35,1,1);const m=add(r,band,spin);m.position.x=q*(w.w/2-.012)}
  G.wheels.push({pivot,spin,steer:w.z<0});
 });
 // Lettering of this game's own teams
 const ink=pale?'#15171c':'#fff',plate=(m,w,h,x,y,z,rx,ry,rz=0)=>{const o=add(new T.PlaneGeometry(w,h),m,near);o.position.set(x,y,z);o.rotation.set(rx,ry,rz,'YXZ');return o};
 plate(words('APEX GP','#fff'),.82,.118,0,.845,2.562,-.12,0);
 const number=words(String(info.num),ink,256,256);
 plate(number,.2,.22,0,.578,-1.62,-Math.PI/2+.17,Math.PI,0);
 if(hero){for(const q of [-1,1])plate(number,.26,.26,q*.118,.86,.95,0,q*Math.PI/2)}
 // Driver
 const helmet=new T.Group(),ball=(rx,ry,rz,y,z,m)=>{const o=add(new T.SphereGeometry(1,hero?26:14,hero?18:9),m,helmet);o.scale.set(rx,ry,rz);o.position.set(0,y,z)};
 ball(.128,.135,.15,.845,-.02,paint);ball(.131,.062,.153,.858,-.024,carPart({color:'#1c1430',roughness:.05,metalness:1}));near.add(helmet);
 // Contact shade under the floor
 const under=add(new T.PlaneGeometry(2.7,6.5),new T.MeshBasicMaterial({map:paper(128,128,c=>{const g=c.createRadialGradient(64,64,8,64,64,63);g.addColorStop(0,'#000d');g.addColorStop(.6,'#0008');g.addColorStop(1,'#0000');c.fillStyle=g;c.fillRect(0,0,128,128)}),transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1}));
 under.rotation.x=-Math.PI/2;under.position.set(0,.012,-.1);
 // Steering wheel with a live screen, only built for cars that can have a cockpit view
 let rim=null,turn=0;
 if(hero&&wheel){
  const mount=new T.Group();mount.position.set(0,.66,-.545);mount.rotation.x=-.3;near.add(mount);rim=G.rim=new T.Group();mount.add(rim);
  add(wheel.parts.grip,carPart({color:'#25272c',roughness:.62,metalness:.1}),rim);add(wheel.parts.plate,carPart({color:'#17191d',roughness:.35,metalness:.35},true),rim);add(wheel.parts.knobs,carPart({color:'#fff',vertexColors:true,roughness:.35,metalness:.1}),rim);
  const c=document.createElement('canvas');c.width=384;c.height=288;const x=c.getContext('2d'),face=new T.CanvasTexture(c);face.colorSpace=T.SRGBColorSpace;face.generateMipmaps=false;face.minFilter=T.LinearFilter;
  const glass=(w,h,y,z,v0,v1)=>{const g=new T.PlaneGeometry(w,h),u=g.attributes.uv;for(let i=0;i<4;i++)u.setY(i,u.getY(i)?v1:v0);const m=add(g,screen,rim);m.position.set(0,y,z)},screen=carLight('#fff');screen.map=face;
  glass(.0866,.0562,.0202,.0045,0,.8);glass(.112,.0125,.0592,.0035,.84,1);
  let shown='';
  G.dash=(c,race)=>{
   const kmh=Math.round(c.v*3.6),rev=Math.round(Math.min(1,c.rev??.5)*12),lap=race?Math.max(0,race.t-c.lapStart):0,k=c.gear+'/'+kmh+'/'+rev+'/'+(lap*10|0);if(k===shown)return;shown=k;
   x.fillStyle='#05070b';x.fillRect(0,0,384,288);
   for(let i=0;i<12;i++){x.fillStyle=i<rev?(i<5?'#27e89f':i<9?'#ff3540':'#5fa8ff'):'#23262d';x.beginPath();x.arc(24+i*30.5,23,12,0,7);x.fill()}
   x.textAlign='center';x.textBaseline='alphabetic';x.fillStyle='#ffd84f';x.font='900 128px Lap,Arial';x.fillText(race?.count>0?'N':c.gear,192,190);
   x.fillStyle='#fff';x.font='700 66px Lap,Arial';x.fillText(kmh,72,140);x.font='700 22px Lap,Arial';x.fillStyle='#9fb0c4';x.fillText('KM/H',72,166);
   x.fillStyle='#fff';x.font='700 44px Lap,Arial';x.fillText('P'+c.rank,312,118);x.fillStyle='#9fb0c4';x.font='700 26px Lap,Arial';x.fillText('LAP '+(c.lap+1),312,152);
   x.fillStyle='#fff';x.font='700 40px Lap,Arial';x.fillText(Math.floor(lap/60)+':'+(lap%60).toFixed(1).padStart(4,'0'),192,238);
   x.fillStyle='#1d3a3a';x.fillRect(16,256,352,18);x.fillStyle='#5effed';x.fillRect(16,256,3.52*c.energy,18);face.needsUpdate=true;
  };
 }
 near.traverse(o=>{if(o.isMesh)o.receiveShadow=true});
 // Distant copy, which also throws the shadow
 const only=new T.MeshBasicMaterial({colorWrite:false,depthWrite:false,side:T.DoubleSide}),solid=carPart({color:'#fff',vertexColors:true,roughness:.38,metalness:.2}),far=add(farGeometry(info.color),only);
 far.castShadow=true;
 G.spare=[solid,only];G.far=on=>{if(G.isFar===on)return;G.isFar=on;far.material=on?solid:only;near.visible=!on};G.far(false);
 G.cockpit=(on,c,race)=>{helmet.visible=!on;if(rim){rim.visible=on;strut.visible=!on;if(on&&c)G.dash(c,race)}else strut.visible=true};G.cockpit(false);
 G.updateWheels=(angle,distance)=>{
  const a=clampTurn(angle);turn+=(a-turn)*.3;if(rim)rim.rotation.z=-turn*1.25;
  for(const {pivot,spin,steer} of G.wheels){if(steer)pivot.rotation.y=-a*.3;spin.rotation.x=-distance/.354}
 };
 return G;
}
