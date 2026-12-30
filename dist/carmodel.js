// The detailed 3D cars and steering wheel, loaded from compact files made for this game.
// V7 car assets below are CC BY 4.0. The adapted AMG GT by Ddiaz Design is CC BY-NC-SA 4.0 (see lib/AMG-LICENSE.txt).
//  "2026 Ferrari SF-26", "2026 Mercedes W17", "2026 Redbull RB22", "2026 Audi R26", "2026 Cadillac MAC-26" and "2010 Hispania F110" by Dave Love SketchFab (sketchfab.com/Tyler_Dave)
//  "2016 mclaren mp4-x" by amogusstrikesback2 (sketchfab.com/amogusstrikesback2)
//  "BMW M4csl" (safety car) by Mpgs Studios (sketchfab.com/mpgs.studio)
//  "Race Steering wheel - Lamborghini Essenza SCV12" by SDC PERFORMANCE (sketchfab.com/3Duae)
// `fleet.bin` holds a light version of every car for rivals. `car-<id>.bin` is the full version and is only fetched for the cars that need it.
import * as T from './lib/three.js';
import {colours} from './simulation.js';
import {CARS,meshId,teamInk} from './cars.js';
import {carPaint,carPart,carDecal,carLight} from './fx.js';

let fleet=null,wheel=null;const heroes=new Map(),waiting=new Map();
async function picture(bytes){
 const blob=new Blob([bytes],{type:'image/webp'});let img;
 try{img=await createImageBitmap(blob,{premultiplyAlpha:'none',colorSpaceConversion:'none'})}
 catch{const url=URL.createObjectURL(blob);img=await new Promise((ok,no)=>{const i=new Image();i.onload=()=>ok(i);i.onerror=no;i.src=url})}
 const t=new T.Texture(img);t.colorSpace=T.SRGBColorSpace;t.flipY=false;t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=8;t.keep=true;t.needsUpdate=true;return t;
}
async function bytesOf(url,step){
 // The single-file edition carries the models as text.
 const packed=globalThis.APEX_FILES?.[url];if(packed){step?.(1);return Uint8Array.from(atob(packed),c=>c.charCodeAt(0)).buffer}
 const r=await fetch(url);if(!r.ok)throw new Error(url+' '+r.status);
 const size=+r.headers.get('content-length')||0;if(!r.body||!size||!step)return r.arrayBuffer();
 const read=r.body.getReader(),list=[];let n=0;for(;;){const {done,value}=await read.read();if(done)break;list.push(value);n+=value.length;step(Math.min(1,n/size))}
 const all=new Uint8Array(n);let at=0;for(const c of list){all.set(c,at);at+=c.length}return all.buffer;
}
async function read(url,step){
 const b=await bytesOf(url,step),n=new DataView(b).getUint32(0,true),h=JSON.parse(new TextDecoder().decode(new Uint8Array(b,4,n))),o=4+n,parts={};
 for(const p of h.parts){
  if(p.image!==undefined){parts[p.name]=await picture(new Uint8Array(b,o+p.image,p.bytes));continue}
  const P=new Int16Array(b,o+p.p,p.n*3),pos=new Float32Array(p.n*3);for(let i=0;i<pos.length;i++)pos[i]=P[i]/p.scale;
  const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(pos,3));g.setAttribute('normal',new T.BufferAttribute(new Int8Array(b.slice(o+p.q,o+p.q+p.n*3)),3,true));
  if(p.c!==undefined){const C=new Uint8Array(b,o+p.c,p.n*3),col=new Float32Array(p.n*3);for(let i=0;i<col.length;i++)col[i]=(C[i]/255)**2.2;g.setAttribute('color',new T.BufferAttribute(col,3))}
  if(p.u!==undefined){const V=new Uint16Array(b,o+p.u,p.n*2),uv=new Float32Array(p.n*2);for(let i=0;i<uv.length;i++)uv[i]=p.uv[i%2]+V[i]/65535*p.uv[2+i%2];g.setAttribute('uv',new T.BufferAttribute(uv,2))}
  g.setIndex(new T.BufferAttribute(p.wide?new Uint32Array(b.slice(o+p.x,o+p.x+p.i*4)):new Uint16Array(b.slice(o+p.x,o+p.x+p.i*2)),1));g.computeBoundingSphere();g.keep=true;parts[p.name]=g;
 }
 return {...h,parts};
}
const possible=()=>typeof document!=='undefined'&&typeof fetch!=='undefined'&&typeof location!=='undefined';
const once=(key,make)=>{if(!waiting.has(key))waiting.set(key,make().catch(e=>{waiting.delete(key);throw e}));return waiting.get(key)};
// Loads what a race or the garage needs. `cars` are the indexes that should be shown in full detail. Resolves true when ready;
// the game falls back to its built-in car if a file cannot be read.
export async function modelsReady(cars=[],step=()=>{}){
 if(!possible())return false;
 const list=[...new Set(cars)].filter(i=>CARS[i]),done=[];const total=2+list.length,tell=(i,v)=>{done[i]=v;step(done.reduce((a,b)=>a+(b||0),0)/total)};
 try{
  await Promise.all([once('fleet',()=>read('fleet.bin',v=>tell(0,v)).then(x=>fleet=x)).then(()=>tell(0,1)),once('wheel',()=>read('wheel.bin').then(x=>wheel=x)).then(()=>tell(1,1)),
   ...list.map((i,k)=>once('car'+meshId(i),()=>read('car-'+meshId(i)+'.bin',v=>tell(2+k,v))).then(x=>heroes.set(i,x)).catch(e=>console.warn('Light car used',e)).then(()=>tell(2+k,1)))]);
  return true;
 }catch(e){console.warn('Built-in car used',e);return false}
}
const guides=new Map();
export const safetyReady=(which=1)=>which&&possible()?once('guide'+which,()=>read(which===2?'amg.bin':'safety.bin').then(x=>guides.set(which,x))).then(()=>true).catch(()=>false):Promise.resolve(false);
export const hasModel=()=>!!fleet;

const paper=(w,h,draw)=>{const c=document.createElement('canvas');c.width=w;c.height=h;draw(c.getContext('2d'),w,h);const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=8;return t};
const words=(text,ink,w=1024,h=160)=>carDecal(paper(w,h,(c)=>{c.translate(w/2,h/2);c.transform(1,0,-.2,1,0,0);c.font='italic 900 '+h*.86+'px Exo,Arial';c.textAlign='center';c.textBaseline='middle';c.lineWidth=h*.07;c.strokeStyle=ink==='#fff'?'#0009':'#fff9';c.lineJoin='round';if(w===h)c.strokeText(text,0,h*.05,w*.86);c.fillStyle=ink;c.fillText(text,0,h*.05,w*.86)}));
const clampTurn=x=>Math.max(-1,Math.min(1,x||0));
const modelOf=info=>CARS[info.car]?info.car:0,own=info=>info.paint===1;
// One merged low-detail mesh per car and colour, used for shadows and for cars in the distance.
const farCache=new Map();
function farGeometry(info){
 const i=modelOf(info),id=meshId(i),key=CARS[i].id+(own(info)?info.color:'');if(farCache.has(key))return farCache.get(key);
 const ink=teamInk(info)?new T.Color(teamInk(info)):own(info)?new T.Color(colours[info.color]):null,W=fleet.cars[id].wheels,list=[['.paint',ink],['.body']];
 for(const k of [0,1])for(const q of [1,-1])list.push(['.tyre'+k,new T.Color('#141517'),W[k],q],['.hub'+k,null,W[k],q]);
 let n=0,k=0,at=0,j=0;for(const [name] of list){const g=fleet.parts[id+name];n+=g.attributes.position.count;k+=g.index.count}
 const pos=new Float32Array(n*3),nor=new Float32Array(n*3),col=new Float32Array(n*3),idx=new Uint32Array(k);
 for(const [name,c,w,q=1] of list){const g=fleet.parts[id+name],a=g.attributes,m=a.position.count;
  for(let v=0;v<m;v++){const o=(at+v)*3;pos[o]=q*a.position.getX(v)+(w?q*w.x:0);pos[o+1]=a.position.getY(v)+(w?.y||0);pos[o+2]=q*a.position.getZ(v)+(w?.z||0);nor[o]=q*a.normal.getX(v);nor[o+1]=a.normal.getY(v);nor[o+2]=q*a.normal.getZ(v);
   const low=c&&!w&&a.position.getY(v)<.235;for(let z=0;z<3;z++)col[o+z]=low?.013:c?[c.r,c.g,c.b][z]:a.color.array[v*3+z]}
  for(let v=0;v<g.index.count;v++)idx[j++]=g.index.getX(v)+at;at+=m}
 const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(pos,3));g.setAttribute('normal',new T.BufferAttribute(nor,3));g.setAttribute('color',new T.BufferAttribute(col,3));g.setIndex(new T.BufferAttribute(idx,1));g.computeBoundingSphere();g.keep=true;farCache.set(key,g);return g;
}
// Where the number and the name go: found once per car by feeling for the bodywork.
const spots=new Map();
function findSpots(i){
 if(spots.has(i))return spots.get(i);
 const id=meshId(i),box=fleet.cars[id].box,mat=new T.MeshBasicMaterial({side:T.DoubleSide}),body=[new T.Mesh(fleet.parts[id+'.paint'],mat),new T.Mesh(fleet.parts[id+'.body'],mat)],ray=new T.Raycaster(),hit=(x,y,z,dx,dy,dz)=>{ray.set(new T.Vector3(x,y,z),new T.Vector3(dx,dy,dz));const h=ray.intersectObjects(body)[0];if(!h)return null;const n=h.face.normal.clone();if(n.dot(ray.ray.direction)>0)n.negate();return {p:h.point,n}};
 const out={};
 for(const z of [box[2]+1.28,box[2]+1.05,box[2]+1.5]){const h=hit(0,2,z,0,-1,0);if(h&&h.n.y>.7&&h.p.y>.25){out.nose=h;break}}
 for(const [y,z] of [[.86,.95],[.8,1.05],[.74,.9],[.68,1.1],[.6,.8]]){const h=hit(2,y,z,-1,0,0);if(h&&h.n.x>.75){out.side=h;break}}
 for(let y=box[4]-.14;y>.55;y-=.04){const h=hit(0,y,box[5]+1,0,0,-1);if(h&&h.n.z>.6&&h.p.z>box[5]-.5){out.back=h;break}}
 spots.set(i,out);return out;
}
export function realCar(info,{hero=true,ghost=false}={}){
 const i=modelOf(info),id=meshId(i),model=fleet.cars[id],full=hero?heroes.get(i):null,part=n=>full?full.parts[n]:fleet.parts[id+'.'+n];hero=!!full;
 const G=new T.Group(),team=teamInk(info)||colours[info.color],pale=info.color===5,add=(g,m,parent=G)=>{const o=new T.Mesh(g,m);parent.add(o);return o};
 G.wheels=[];G.size=model.box;G.tail=model.box[5]-.22;
 // Driver position, measured from the seat belts of each car.
 const seat=model.belt?{y:model.belt[4]+.172,z:model.belt[5]-.184}:{y:.7,z:-.38},eye=G.eye={y:seat.y+.055,z:seat.z-.11};
 if(id==='hispania'){seat.y=.86;seat.z=-.05;eye.y=.9;eye.z=-.14}if(id==='mclaren'){eye.y=1.04;eye.z=-.35}
 if(ghost){
  const see=new T.MeshBasicMaterial({color:'#78deff',transparent:true,opacity:.2,depthWrite:false});add(farGeometry(info),see);
  G.cockpit=G.far=()=>{};G.updateWheels=()=>{};G.stop={material:{color:new T.Color()}};G.spare=[];return G;
 }
 const paint=teamInk(info)?carPaint(team,CARS[i].accent):own(info)?carPaint(team,pale?'#15171c':'#f4f4f2'):carPaint('#fff',null,part('livery')),carbon=carPart({color:'#24272d',roughness:.42,metalness:.3},true),detail=carPart({color:'#fff',vertexColors:true,roughness:.5,metalness:.25});
 const near=new T.Group();G.add(near);add(part('paint'),paint,near);let strut=null,glass=null;
 if(full){
  if(part('carbon'))add(part('carbon'),carbon,near);if(part('detail'))add(part('detail'),detail,near);
  if(part('strut'))strut=add(part('strut'),carbon,near);
  if(part('glass'))glass=add(part('glass'),carPart({color:'#0c1218',roughness:.06,metalness:.9,transparent:true,opacity:.78}),near);
 }else add(part('body'),detail,near);
 const lamp=carLight(0x5a0a10);G.stop=part('lamp')?add(part('lamp'),lamp,near):add(new T.BoxGeometry(.09,.16,.03),lamp,near);if(!part('lamp'))G.stop.position.set(0,id==='mclaren'?.42:.34,model.box[5]-.12);
 const rubber=carPart({color:'#1a1b1e',roughness:.86,metalness:0}),hub=carPart({color:'#fff',vertexColors:true,roughness:.35,metalness:.55}),band=carLight('#e8202c');
 model.wheels.forEach((w,k)=>{for(const q of [1,-1]){
  const pivot=new T.Group(),turned=new T.Group(),spin=new T.Group();pivot.position.set(q*w.x,w.y,w.z);turned.rotation.y=q>0?0:Math.PI;pivot.add(turned);turned.add(spin);near.add(pivot);
  add(part('tyre'+k),rubber,spin);add(part('hub'+k),hub,spin);
  if(full&&id!=='mclaren'){const r=new T.TorusGeometry(w.r*.8,.0055,5,40);r.rotateY(Math.PI/2);r.scale(.35,1,1);add(r,band,spin).position.x=w.w/2-.012}
  G.wheels.push({pivot,spin,steer:k===0,dir:q,r:w.r});
 }});
 // The player's own number, and this game's name on the rear wing
 const spot=findSpots(i),place=(m,w,h,s,up)=>{if(!s)return;const o=add(new T.PlaneGeometry(w,h),m,near),z=s.n,y=up.clone().addScaledVector(z,-up.dot(z)).normalize(),x=new T.Vector3().crossVectors(y,z);o.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(x,y,z));o.position.copy(s.p).addScaledVector(z,.012);return o};
 const number=words(String(info.num),(own(info)&&pale||teamInk(info)&&['vf26','vcarb03'].includes(CARS[i].id))?'#15171c':'#fff',256,256);
 place(number,.2,.22,spot.nose,new T.Vector3(0,0,-1));
 if(full&&spot.side){place(number,.26,.26,spot.side,new T.Vector3(0,1,0));place(number,.26,.26,{p:new T.Vector3(-spot.side.p.x,spot.side.p.y,spot.side.p.z),n:new T.Vector3(-spot.side.n.x,spot.side.n.y,spot.side.n.z)},new T.Vector3(0,1,0))}
 place(words('APEX GP','#fff'),.62,.09,spot.back,new T.Vector3(0,1,0));
 // Driver
 const helmet=new T.Group(),ball=(rx,ry,rz,y,z,m)=>{const o=add(new T.SphereGeometry(1,full?26:14,full?18:9),m,helmet);o.scale.set(rx,ry,rz);o.position.set(0,y,z)},cap=carPaint(team);
 ball(.128,.135,.15,seat.y,seat.z,cap);ball(.131,.062,.153,seat.y+.013,seat.z-.004,carPart({color:'#1c1430',roughness:.05,metalness:1}));near.add(helmet);
 // Contact shade under the floor
 const under=add(new T.PlaneGeometry(2.7,6.5),new T.MeshBasicMaterial({map:paper(128,128,c=>{const g=c.createRadialGradient(64,64,8,64,64,63);g.addColorStop(0,'#000d');g.addColorStop(.6,'#0008');g.addColorStop(1,'#0000');c.fillStyle=g;c.fillRect(0,0,128,128)}),transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1}));
 under.rotation.x=-Math.PI/2;under.position.set(0,.012,-.1);
 // Steering wheel with a live screen, only built for cars that can have a cockpit view
 let rim=null,turn=0;
 if(full&&wheel&&id!=='mclaren'){
  const at=model.wheel?[model.wheel[1]-.001,model.wheel[2]+.027]:[.66,-.545];if(id==='hispania'){at[0]=.66;at[1]=-.58}
  const mount=new T.Group();mount.position.set(0,...at);mount.rotation.x=-.3;near.add(mount);rim=G.rim=new T.Group();mount.add(rim);
  add(wheel.parts.grip,carPart({color:'#25272c',roughness:.62,metalness:.1}),rim);add(wheel.parts.plate,carPart({color:'#17191d',roughness:.35,metalness:.35},true),rim);add(wheel.parts.knobs,carPart({color:'#fff',vertexColors:true,roughness:.35,metalness:.1}),rim);
  const c=document.createElement('canvas');c.width=384;c.height=288;const x=c.getContext('2d'),face=new T.CanvasTexture(c);face.colorSpace=T.SRGBColorSpace;face.generateMipmaps=false;face.minFilter=T.LinearFilter;
  const screen=carLight('#fff'),glassy=(w,h,y,z,v0,v1)=>{const g=new T.PlaneGeometry(w,h),u=g.attributes.uv;for(let i=0;i<4;i++)u.setY(i,u.getY(i)?v1:v0);const m=add(g,screen,rim);m.position.set(0,y,z)};screen.map=face;
  glassy(.0866,.0562,.0202,.0045,0,.8);glassy(.112,.0125,.0592,.0035,.84,1);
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
 const hidden=new T.MeshBasicMaterial({colorWrite:false,depthWrite:false,side:T.DoubleSide}),solid=carPart({color:'#fff',vertexColors:true,roughness:.38,metalness:.2}),far=add(farGeometry(info),hidden);
 far.castShadow=true;
 G.spare=[solid,hidden];G.far=on=>{if(G.isFar===on)return;G.isFar=on;far.material=on?solid:hidden;near.visible=!on};G.far(false);
 // During a tyre change the wheels are off the car. The ring shows the tyre: red soft, yellow medium, white hard.
 G.service=on=>{if(G.on!==on){G.on=on;for(const w of G.wheels)w.pivot.visible=!!on}};G.ring=k=>{if(G.kind!==k){G.kind=k;band.color.set(['#e8202c','#f3c22e','#f2f4f6'][k]||'#e8202c')}};
 G.cockpit=(on,c,race)=>{helmet.visible=!on;if(glass)glass.visible=!on;if(rim)rim.visible=on;if(strut)strut.visible=!on||!rim;if(on&&c&&G.dash)G.dash(c,race)};G.cockpit(false);
 G.updateWheels=(angle,distance)=>{
  const a=clampTurn(angle);turn+=(a-turn)*.3;if(rim)rim.rotation.z=-turn*1.25;
  for(const {pivot,spin,steer,dir,r} of G.wheels){if(steer)pivot.rotation.y=-a*.3;spin.rotation.x=-dir*distance/r}
 };
 return G;
}
// The safety car that leads the field away before the start.
export function safetyCar(which=1){
 const safety=guides.get(which);
 if(!safety)return null;
 const G=new T.Group(),add=(g,m)=>{const o=new T.Mesh(g,m);G.add(o);return o};
 const coat=carPaint('#fff');coat.vertexColors=true;add(safety.parts.paint,coat);add(safety.parts.rest,carPart({color:'#fff',vertexColors:true,roughness:.5,metalness:.3}));add(safety.parts.glass,carPart({color:'#07090c',roughness:.08,metalness:.9}));
 const bar=add(new T.BoxGeometry(1.02,.07,.2),carPart({color:'#15171b',roughness:.4}));const roof=which===2?1.34:1.47;bar.position.set(0,roof,.1);
 G.lights=[-1,1].map(q=>{const m=add(new T.BoxGeometry(.44,.085,.21),carLight('#ff8a00'));m.position.set(q*.27,roof+.005,.1);return m});
 const sign=add(new T.PlaneGeometry(.9,.13),words('SAFETY CAR','#fff'));sign.position.set(0,1.0,safety.box[5]-.02);sign.rotation.x=-.35;
 G.traverse(o=>{if(o.isMesh)o.castShadow=o.receiveShadow=true});return G;
}
