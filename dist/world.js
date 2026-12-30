// Race and garage renderer. Scene building lives in circuit.js, effects in fx.js, particles.js, sky.js and post.js.
import * as T from './lib/three.js';
import {formula} from './formula.js';
import {realCar,hasModel,modelsReady,safetyReady,safetyCar} from './carmodel.js';
import {clamp,mix,mod,puddles,rpm,PIT} from './simulation.js';
import {buildCircuit} from './circuit.js';
import {OLD,carPart,U,on,LEVELS,SPLITS,makeTextures} from './fx.js';
import {Sky,skyReady} from './sky.js';
import {Crew} from './crew.js';
import {Particles,Ripples,Flame} from './particles.js';
import {Post} from './post.js';

const PI=Math.PI,still=typeof matchMedia!=='undefined'&&matchMedia('(prefers-reduced-motion: reduce)').matches;
function dispose(root){
 const objs=new Set();
 root.traverse(m=>{if(m.geometry&&!m.geometry.keep)objs.add(m.geometry);for(const x of [m.material].flat())if(x){objs.add(x);for(const v of Object.values(x))if(v?.isTexture&&!v.keep)objs.add(v)}if(m.isInstancedMesh)objs.add(m);m.shadow?.dispose?.()});
 objs.forEach(v=>v.dispose());
}
// Bake the small static parts of each car into a handful of draw calls.
function bake(parent){
 const buckets=new Map();
 for(const m of parent.children.slice()){if(!m.isMesh||m.userData.moving)continue;(buckets.get(m.material)||buckets.set(m.material,[]).get(m.material)).push(m)}
 for(const [mat,list] of buckets){
  if(list.length<2)continue;
  const parts=list.map(m=>{m.updateMatrix();const g=m.geometry.index?m.geometry.toNonIndexed():m.geometry.clone();g.applyMatrix4(m.matrix);parent.remove(m);m.geometry.dispose();return g});
  const n=parts.reduce((a,g)=>a+g.attributes.position.count,0),pos=new Float32Array(n*3),nor=new Float32Array(n*3),uv=new Float32Array(n*2);let i=0;
  for(const g of parts){pos.set(g.attributes.position.array,i*3);nor.set(g.attributes.normal.array,i*3);if(g.attributes.uv)uv.set(g.attributes.uv.array,i*2);i+=g.attributes.position.count;g.dispose()}
  const geo=new T.BufferGeometry();geo.setAttribute('position',new T.BufferAttribute(pos,3));geo.setAttribute('normal',new T.BufferAttribute(nor,3));geo.setAttribute('uv',new T.BufferAttribute(uv,2));parent.add(new T.Mesh(geo,mat));
 }
}
// One single mesh of a whole car: it is what casts the shadow, and what is drawn once a car is too far away to see its details.
function lite(car){
 const parts=[],ink=new T.Color();car.updateMatrixWorld(true);const inv=car.matrixWorld.clone().invert(),m4=new T.Matrix4();let n=0;
 car.traverse(o=>{if(!o.isMesh||!o.visible||o.material.map||o.material.transparent||o.userData.shade||o.parent===car.rim)return;o.castShadow=false;const g=o.geometry.index?o.geometry.toNonIndexed():o.geometry.clone();g.applyMatrix4(m4.multiplyMatrices(inv,o.matrixWorld));parts.push([g,o.material.color.clone()]);n+=g.attributes.position.count});
 const pos=new Float32Array(n*3),nor=new Float32Array(n*3),col=new Float32Array(n*3);let i=0;
 for(const [g,c] of parts){pos.set(g.attributes.position.array,i*3);nor.set(g.attributes.normal.array,i*3);const k=g.attributes.position.count;for(let j=i;j<i+k;j++){col[j*3]=c.r;col[j*3+1]=c.g;col[j*3+2]=c.b}i+=k;g.dispose()}
 const geo=new T.BufferGeometry();geo.setAttribute('position',new T.BufferAttribute(pos,3));geo.setAttribute('normal',new T.BufferAttribute(nor,3));geo.setAttribute('color',new T.BufferAttribute(col,3));
 const solid=carPart({color:'#fff',vertexColors:true,roughness:.4,metalness:.15}),only=new T.MeshBasicMaterial({colorWrite:false,depthWrite:false,side:T.DoubleSide}),mesh=new T.Mesh(geo,solid);
 mesh.castShadow=true;const near=car.children.slice();car.add(mesh);
 car.far=on=>{if(car.isFar===on)return;car.isFar=on;mesh.material=on?solid:only;for(const o of near)if(o!==car.stop&&!o.userData.shade)o.layers.mask=on?0:2,o.traverse(q=>q.layers.mask=on?0:2)};
 car.spare=[solid,only];return car;
}
export function vehicle(car,ghost=false){return hasModel()?realCar(car,{ghost,hero:car.human!==false}):formula(car,bake,ghost)}

// Swap in the plain canvas renderer once if this device has no usable GPU.
export async function raceRenderer(renderer,cars=[],step=()=>{},guide=1){
 // A phone can refuse the graphics chip for a moment while it is waking up, so ask a few more times first.
 for(let i=0;i<3&&renderer instanceof Renderer&&renderer.fallback;i++){await new Promise(r=>setTimeout(r,180*(i+1)));renderer=new Renderer()}
 if(renderer instanceof Renderer&&renderer.fallback){const {CanvasRenderer,assetsReady}=await import('./software.js');await assetsReady;return new CanvasRenderer()}
 await Promise.all([skyReady,modelsReady(cars,step),safetyReady(guide)]);return renderer;
}

const PIPE=[0,.5,2.32]; // where the exhaust ends, seen from the middle of the car
const AUTO=[[1,2],[.85,2],[.85,1],[.72,1],[.6,1],[.62,0],[.5,0],[1,-1]]; // [resolution, effect tier], best first
export class Renderer{
 constructor(){
  // Ask for the best context first, then for simpler ones. Some phones refuse the first request.
  let gl,canvas;this.report='WebGL 2 is not available in this browser';
  const phone=this.phone=typeof matchMedia!=='undefined'&&matchMedia('(pointer:coarse)').matches&&Math.min(screen.width,screen.height)<900;
  for(const opt of [{powerPreference:'high-performance',antialias:!phone},{antialias:false},{antialias:false,powerPreference:'low-power',failIfMajorPerformanceCaveat:false}]){
   canvas=document.createElement('canvas');try{gl=canvas.getContext('webgl2',{alpha:true,premultipliedAlpha:true,...opt})}catch{}if(gl)break;
  }
  // Older drivers and some in-app viewers only offer WebGL 1. It still shows the real 3D scene, without the after-effects.
  if(!gl){canvas=document.createElement('canvas');try{gl=canvas.getContext('webgl',{alpha:true,premultipliedAlpha:true,antialias:!phone});this.old=OLD.on=!!gl}catch{}}
  if(!gl){this.fallback=true;return}
  try{this.r=new T.WebGLRenderer({canvas,context:gl})}catch(e){this.fallback=true;this.report=String(e?.message||e);return}
  // Without floating-point targets the same 3D scene is drawn straight to the screen, minus the after-effects.
  this.hdr=!this.old&&!!(gl.getExtension('EXT_color_buffer_float')||gl.getExtension('EXT_color_buffer_half_float'));
  const info=gl.getExtension('WEBGL_debug_renderer_info');this.gpu=String(info?gl.getParameter(info.UNMASKED_RENDERER_WEBGL):'GPU').replace(/ANGLE \(|\)$/g,'').slice(0,60);this.report=this.old?'WebGL 1':'';
  this.r.debug.onShaderError=(g,p,v,f)=>{this.report='Shader: '+(g.getShaderInfoLog(f)||g.getShaderInfoLog(v)||g.getProgramInfoLog(p)||'').slice(0,160);console.error(this.report)};
  this.camera=new T.PerspectiveCamera(64,1,.3,2600);this.camera.layers.enable(1);this.camera.layers.enable(2);
  this.r.shadowMap.type=phone?T.PCFShadowMap:T.PCFSoftShadowMap;this.r.info.autoReset=true;this.gear=phone?2:0;this.views=[];
  canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();this.lost=true;this.onlost?.()});
  canvas.addEventListener('webglcontextrestored',()=>{this.lost=false;this.onrestored?.()});
 }
 // Is there really a picture on the screen? Reads a few points straight after drawing.
 blank(){
  const gl=this.r.getContext(),p=new Uint8Array(4);let sum=0;
  for(const [x,y] of [[.5,.9],[.2,.8],[.8,.7],[.5,.5],[.3,.2]]){gl.readPixels(this.width*x|0,this.height*y|0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,p);sum+=p[0]+p[1]+p[2]}
  return sum<8;
 }
 clean(){
  if(this.fallback)return;
  if(this.scene)dispose(this.scene);
  this.cars?.forEach(c=>c.spare.forEach(m=>m.dispose()));this.sky?.dispose();this.particles?.dispose();this.ripples?.dispose();this.studio?.dispose();
  this.sky=this.particles=this.ripples=this.studio=null;
  this.scene=new T.Scene();this.twin=null;this.cars=null;this.ghost=null;this.line=null;this.car=null;this.race=null;this.views=[];this.frame=0;
  this.r.setRenderTarget(null);this.r.setScissorTest(false);this.r.toneMapping=T.NoToneMapping;this.width=0;this.height=0;this.r.setPixelRatio(1);
  makeTextures();
  if(!this.cubes)this.cubes=[0,1].map(()=>new T.WebGLCubeRenderTarget(128,{type:this.hdr?T.HalfFloatType:T.UnsignedByteType,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter}));
  U.uLive.value=this.cubes[0].texture;this.face=0;
  if(!this.cubeCam){this.cubeCam=new T.CubeCamera(.6,900,this.cubes[1]);this.cubeCam.coordinateSystem=this.r.coordinateSystem;this.cubeCam.updateCoordinateSystem()}
 }
 size(width,height,cap){
  const f=Math.min(globalThis.devicePixelRatio||1,cap),w=Math.max(2,Math.round(width*f)),h=Math.max(2,Math.round(height*f));
  if(w===this.width&&h===this.height)return;this.width=w;this.height=h;this.r.setSize(w,h,false);
 }
 // ---- Garage: a small light studio that the paint can mirror
 garage(el,c,full=false){
  this.clean();this.el=el;el.append(this.r.domElement);this.r.domElement.style.cssText='width:100%;height:100%;display:block';
  const room=new T.Scene(),panel=(w,h,x,y,z,k,col='#fff')=>{const m=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({color:new T.Color(col).multiplyScalar(k),side:T.DoubleSide}));m.position.set(x,y,z);m.lookAt(0,.4,0);room.add(m)};
  const shell=new T.Mesh(new T.SphereGeometry(30,24,16),new T.MeshBasicMaterial({color:'#3a4250',side:T.BackSide}));room.add(shell);
  const floor=new T.Mesh(new T.PlaneGeometry(60,60),new T.MeshBasicMaterial({color:'#07080b'}));floor.rotation.x=-PI/2;floor.position.y=-.05;room.add(floor);
  panel(9,2,0,7,-2,10);panel(9,1.6,0,7,2.5,9);panel(3,7,-9,3,3,6,'#dbe8ff');panel(3,7,9,3,-3,6,'#ffe9d2');panel(12,.5,0,2.4,-11,5,'#ff5a4a');panel(12,1,0,3.4,11,2.2,'#a9c8ff');
  const pm=new T.PMREMGenerator(this.r);this.studio=this.hdr?pm.fromScene(room,.02):null;pm.dispose();
  this.cubeCam.position.set(0,.7,0);this.shootCube(room,6,this.cubes[1]);this.cubes.reverse();U.uLive.value=this.cubes[0].texture;dispose(room);
  U.uKeep.value=1;U.uMirror.value=on.mirror.value;this.scene.environment=this.studio?.texture||null;if(!this.studio)this.scene.add(new T.HemisphereLight('#fff','#556',3));
  const key=new T.DirectionalLight('#fff6ec',2.6);key.position.set(4,8,5);this.scene.add(key,new T.HemisphereLight('#dfeaff','#4a4038',.9));
  this.car=vehicle(c);this.scene.add(this.car);
  const disc=new T.Mesh(new T.CircleGeometry(4.4,64),new T.MeshStandardMaterial({color:'#0d0f14',roughness:.38,metalness:.3,transparent:true}));disc.rotation.x=-PI/2;disc.material.onBeforeCompile=s=>{s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nvarying vec2 vD;').replace('#include <begin_vertex>','#include <begin_vertex>\nvD=position.xy;');s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nvarying vec2 vD;').replace('#include <dithering_fragment>','float a=1.-smoothstep(2.,4.3,length(vD));gl_FragColor.a=a*.85;')};this.scene.add(disc);
  this.camera.fov=30;this.camera.near=.3;this.r.shadowMap.enabled=false;this.view=null;
  if(full){
   // Full view: a wide polished floor with the car mirrored in it
   this.scene.remove(disc);disc.geometry.dispose();disc.material.dispose();
   const twin=vehicle(c);twin.scale.y=-1;twin.position.y=-.004;twin.updateWheels(.14,0);this.scene.add(twin);this.twin=twin;twin.cockpit(false);
   const floor=new T.Mesh(new T.CircleGeometry(26,72),new T.MeshBasicMaterial({color:'#0a1417',transparent:true}));floor.rotation.x=-PI/2;floor.renderOrder=0;
   floor.material.onBeforeCompile=s=>{s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nvarying vec2 vD;').replace('#include <begin_vertex>','#include <begin_vertex>\nvD=position.xy;');s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nvarying vec2 vD;').replace('#include <dithering_fragment>','float r=length(vD);gl_FragColor.rgb+=vec3(.075,.1,.108)*exp(-r*r*.028);gl_FragColor.a=mix(.83,1.,smoothstep(2.6,5.,r));')};this.scene.add(floor);
   const back=new T.DirectionalLight('#dbe8ff',1.7),front=new T.DirectionalLight('#fff1e2',1.5);back.position.set(-5,4,8);front.position.set(3,3,-8);this.scene.add(back,front);
  }
 }
 // ---- Full 3D view: a camera on a sphere around the car, which always glides to where it should be
 aim(name,now=false){
  const m=this.car;if(!m)return;const box=m.size||[-1,0,-2.8,1,1,2.6],w=m.wheels[0]?.pivot.position||{x:.8,y:.33,z:-1.7},mid=(box[2]+box[5])/2;
  const V={car:[.62,.2,6.5,0,.42,mid],front:[0,.13,6.6,0,.4,mid],side:[PI/2,.07,7.2,0,.42,mid],rear:[PI,.17,6.4,0,.45,mid],top:[PI/2,1.45,8.6,0,.2,mid],wheel:[.95,.12,2.3,Math.abs(w.x),w.y,w.z],cockpit:[0,0,0,0,0,0]}[name]||[.6,.2,7.4,0,.4,0];
  const g={yaw:V[0],pitch:V[1],dist:V[2],x:V[3],y:V[4],z:V[5],inside:name==='cockpit'};
  if(this.view){g.yaw+=Math.round((this.view.goal.yaw-g.yaw)/(2*PI))*2*PI}
  const was=this.view?.goal.inside;this.view={goal:g,at:now||!this.view||was!==g.inside?{...g}:this.view.at};
  m.cockpit(g.inside,{v:0,gear:1,energy:100,rank:1,lap:0,lapStart:0,rev:.2},{t:0,count:1});
 }
 turn(dx,dy){const g=this.view?.goal;if(!g)return;g.yaw+=g.inside?-dx*.6:dx;g.pitch=g.inside?clamp(g.pitch+dy*.6,-.9,.6):clamp(g.pitch+dy,.015,1.5);if(g.inside)g.yaw=clamp(g.yaw,-2.2,2.2)}
 zoom(k){const g=this.view?.goal;if(!g)return;if(g.inside){g.fov=clamp((g.fov||66)*k,34,84);return}g.dist=clamp(g.dist*k,1.5,13)}
 show360(dt){
  const {el,camera:cam,r,view:V}=this;if(this.lost||!this.car||!V)return;
  this.size(el.clientWidth||2,el.clientHeight||2,2);const g=V.goal,a=V.at,k=still?1:1-Math.exp(-dt*7);for(const q of ['yaw','pitch','dist','x','y','z'])a[q]=mix(a[q],g[q],k);
  cam.aspect=this.width/this.height;cam.near=.05;
  if(g.inside){
   const e=this.car.eye||{y:.9,z:-.1};cam.fov=a.fov=mix(a.fov||66,g.fov||66,k);cam.updateProjectionMatrix();
   cam.position.set(0,e.y+.02,e.z+.05);cam.lookAt(Math.sin(a.yaw),e.y-.16-Math.sin(a.pitch),e.z-Math.cos(a.yaw)*1.0);
  }else{
   cam.fov=32;cam.updateProjectionMatrix();const far=a.dist*Math.max(1,1.62/cam.aspect),c=Math.cos(a.pitch);
   cam.position.set(a.x+Math.sin(a.yaw)*c*far,Math.max(.09,a.y+Math.sin(a.pitch)*far),a.z-Math.cos(a.yaw)*c*far);cam.lookAt(a.x,a.y,a.z);
  }
  if(this.twin)this.twin.visible=!g.inside;
  this.car.rotation.y=0;this.car.updateWheels(g.inside?0:.14,0);
  r.setRenderTarget(null);r.toneMapping=T.ACESFilmicToneMapping;r.toneMappingExposure=1.25;r.setViewport(0,0,this.width,this.height);r.setClearColor(0x061215,1);r.render(this.scene,cam);r.toneMapping=T.NoToneMapping;
 }
 spin(angle){
  const {el,camera:cam,r}=this;if(this.lost||!this.car)return;
  this.size(el.clientWidth||2,el.clientHeight||2,2);
  cam.aspect=this.width/this.height;cam.updateProjectionMatrix();cam.position.set(0,2.2,Math.max(6.4,10.6/cam.aspect));cam.lookAt(0,.46,0);
  this.car.rotation.y=angle;this.car.updateWheels(.14,0);
  r.setRenderTarget(null);r.toneMapping=T.ACESFilmicToneMapping;r.toneMappingExposure=1.2;r.setViewport(0,0,this.width,this.height);r.setClearColor(0,0);r.render(this.scene,cam);r.toneMapping=T.NoToneMapping;
 }
 // ---- Race
 prepare(el,race){
  this.clean();this.race=race;this.el=el;el.replaceChildren(this.r.domElement);this.r.domElement.style.cssText='';
  U.uKeep.value=0;U.uMirror.value=0;this.mirrored=false;const {scene}=this,K=race.track.look;
  this.sky=new Sky(this.r,K.sky,this.phone,this.hdr);const s=this.sky.info;U.uSunDir.value.copy(s.dir);U.uDamp.value=K.damp;
  scene.environment=this.sky.env?.texture||null;if(!this.sky.env)scene.add(new T.AmbientLight(s.mid,1.6));scene.fog=new T.FogExp2(s.fog,s.density);scene.add(this.sky.mesh);
  scene.add(new T.HemisphereLight(s.fill||s.zenith,K.ground,K.hemi));
  // The same sun three times: one light per shadow cascade. Only the first one is counted by the shaders.
  this.suns=[0,1,2].map(i=>{const l=new T.DirectionalLight(s.sun,s.power);l.castShadow=true;l.shadow.autoUpdate=false;l.shadow.bias=[-.0004,-.0007,-.0014][i];l.shadow.normalBias=[.03,.07,.22][i];l.shadow.radius=[1.35,1.1,1][i];scene.add(l,l.target);return l});
  this.r.shadowMap.enabled=true;this.r.shadowMap.autoUpdate=false;
  this.circuit=buildCircuit(race.track,this.phone);scene.add(this.circuit.root);
  this.reach=[];this.circuit.detail.traverse(o=>{if(o.userData.reach)this.reach.push(o)});
  this.pools=puddles(race.track);
  this.cars=race.cars.map(c=>{const v=vehicle(c),o=v.spare?v:lite(v);o.traverse(m=>m.layers.set(1));o.far(false);scene.add(o);return o});
  this.guide=race.trial?null:safetyCar(race.cfg.guide);if(this.guide){this.guide.traverse(m=>m.layers.set(1));scene.add(this.guide)}
  this.crew=new Crew(race,this.cars,this.phone);scene.add(this.crew.group);
  if(race.trial){this.ghost=vehicle({color:1,num:0,car:race.humans[0].car},true);this.ghost.traverse(m=>m.layers.set(1));scene.add(this.ghost)}
  const arrow=document.createElement('canvas');arrow.width=64;arrow.height=128;const c=arrow.getContext('2d');if(c){c.fillStyle='#fff';c.beginPath();c.moveTo(32,8);c.lineTo(60,62);c.lineTo(60,112);c.lineTo(32,60);c.lineTo(4,112);c.lineTo(4,62);c.closePath();c.fill()}
  const line=this.line=new T.InstancedMesh(new T.PlaneGeometry(1.05,1.9),new T.MeshBasicMaterial({map:new T.CanvasTexture(arrow),transparent:true,opacity:.62,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2}),34*race.players);
  line.frustumCulled=false;line.layers.set(1);line.renderOrder=2;for(let i=0;i<line.count;i++)line.setColorAt(i,new T.Color());scene.add(line);
  this.obj=new T.Object3D();this.tint=new T.Color();
  this.flame=new Flame();scene.add(this.flame.mesh);this.pop=0;this.particles=new Particles(s);this.ripples=new Ripples();if(this.hdr)this.post||=new Post(this.r);
  this.views=race.humans.map(()=>({fresh:true,prev:new T.Matrix4(),dist:7.25,yaw:0,lat:0,trauma:0,fov:62}));
  scene.traverse(o=>{if(!o.isDirectionalLight)o.updateMatrix()});scene.updateMatrixWorld(true);
  this.tags=null;
 }
 // Compile every shader and upload every texture before the lights, so the first lap has no stutter.
 async warm(step=()=>{}){
  const show=this.scene.children.concat(this.circuit.detail.children),was=show.map(o=>o.frustumCulled);
  this.scene.traverse(o=>{o.userData.fc=o.frustumCulled;o.frustumCulled=false});
  const c=this.race.humans[0],p=this.race.track.sample(c.s);
  for(let i=0;i<5;i++)this.particles.puff(p.x,p.y+1,p.z,0,0,0,{size:.6,dense:1,life:9,r:.5,g:.5,b:.5});
  this.draw(0);step(.6);await new Promise(r=>setTimeout(r,0));
  this.scene.traverse(o=>{o.frustumCulled=o.userData.fc});
  for(let i=0;i<8;i++)this.draw(1/60);
  if(this.hdr&&this.blank()){
   // The picture came out black: this device cannot really use the after-effects, so switch to the simple route for good.
   console.warn('Switching to direct drawing');this.report='After-effects are not supported here';this.hdr=false;this.cubes=null;this.post?.free();this.post=null;
   const {el,race}=this;this.prepare(el,race);for(let i=0;i<2;i++)this.draw(1/60);
  }
  this.particles.list=[];step(1);this.views.forEach(v=>v.fresh=true);await new Promise(r=>setTimeout(r,0));
 }
 place(obj,s,d,yaw,lean=0,dive=0){
  const p=this.race.track.sample(s,d);
  obj.position.set(p.x,p.y+.004,p.z);obj.rotation.set(Math.atan(p.dy)+dive,-p.angle-yaw,lean,'YXZ');
 }
 allowed(k){return on[k].value&&this.tier>=0&&!LEVELS[this.tier].off.includes(k)?1:0}
 // Lower the resolution (then effects) if the device cannot hold its frame rate, in calm steps rather than constant flicker.
 tune(dt){
  if(this.race?.cfg.quality!==1||dt<=0||dt>.2)return;
  this.sum=(this.sum||0)+dt;this.count=(this.count||0)+1;if(this.sum<2.5)return;
  const ms=this.sum/this.count*1000;this.sum=this.count=0;
  if(ms>21.5&&this.gear<AUTO.length-1){this.gear+=ms>34?2:1;this.gear=Math.min(this.gear,AUTO.length-1);this.good=0;this.fell=(this.fell||0)+1}
  else if(ms<17.6&&this.gear>0&&(this.good=(this.good||0)+1)>4+6*(this.fell||0)){this.gear--;this.good=0}
 }
 shootCube(scene,n,target){
  const r=this.r;
  for(let i=0;i<n;i++){
   target.texture.generateMipmaps=this.face===5;r.setRenderTarget(target,this.face);r.clear();r.render(scene,this.cubeCam.children[this.face]);
   this.face=(this.face+1)%6;
  }
  r.setRenderTarget(null);
 }
 mirror(own,pos,faces){
  if(!faces)return;
  const hidden=[own,this.line,this.ghost].filter(Boolean).map(o=>[o,o.visible]);hidden.forEach(([o])=>o.visible=false);
  // Other cars are on layer 1 and do appear in the reflection.
  this.cubeCam.children.forEach(c=>c.layers.enable(1));
  if(this.face===0){this.cubeCam.position.copy(pos);this.cubeCam.position.y+=.75;this.cubeCam.updateMatrixWorld(true);this.pending=this.cubeCam.position.clone()}
  this.sky.mesh.position.copy(this.cubeCam.position);this.sky.mesh.updateMatrixWorld();
  this.shootCube(this.scene,faces,this.cubes[1]);
  if(this.face===0){this.cubes.reverse();U.uLive.value=this.cubes[0].texture;U.uLivePos.value.copy(this.pending);this.mirrored=true}
  hidden.forEach(([o,v])=>o.visible=v);
 }
 // Fit each shadow map around its slice of the view, moved in whole texels so edges stay still.
 cascades(cam,size){
  const dir=U.uSunDir.value,fwd=new T.Vector3(0,0,-1).transformDirection(cam.matrixWorld),t=Math.tan(cam.fov*PI/360),diag=Math.hypot(t,t*cam.aspect),every=this.race.players>1?1:3;
  let near=cam.near;
  this.suns.forEach((l,i)=>{
   const far=SPLITS[i]*(i<2?1.02:1),a=near;near=SPLITS[i]*.8;
   if(!on.shadows.value)return;
   if(i===2&&this.frame%every&&!this.views[0].fresh)return;
   const k=1+diag*diag,mid=Math.min(far,(a+far)/2*k),rad=Math.max(Math.hypot(far-mid,far*diag),Math.hypot(mid-a,a*diag))*(i===2?1.08:1.01);
   const center=cam.position.clone().addScaledVector(fwd,mid),sc=l.shadow.camera;
   if(sc.right!==rad){sc.left=sc.bottom=-rad;sc.right=sc.top=rad;sc.near=1;sc.far=rad+430;sc.updateProjectionMatrix()}
   const px=i===2?Math.min(size,1536):size;if(l.shadow.mapSize.x!==px){l.shadow.mapSize.set(px,px);l.shadow.map?.dispose();l.shadow.map=null}
   const right=new T.Vector3().crossVectors(new T.Vector3(0,1,0),dir).normalize(),up=new T.Vector3().crossVectors(dir,right),texel=2*rad/px;
   const x=center.dot(right),y=center.dot(up);center.addScaledVector(right,Math.round(x/texel)*texel-x).addScaledVector(up,Math.round(y/texel)*texel-y);
   l.target.position.copy(center);l.position.copy(center).addScaledVector(dir,rad+400);l.updateMatrixWorld();l.target.updateMatrixWorld();l.shadow.needsUpdate=true;
  });
 }
 wheel(q,z,x){return this.race.track.sample(q.s+z,q.d+x)}
 // Smoke, dust, spray, sparks and ripples from what each car is really doing.
 emit(dt){
  const {race,particles:P,ripples:R}=this,Tk=race.track,K=Tk.look,lead=race.watch||race.humans[0];
  if(!P||dt<=0)return;
  const smoky=on.smoke.value,few=this.tier===0?.4:1,tick=(rate)=>Math.random()<rate*dt*few;
  const lp=Tk.sample(lead.s,lead.d);R.follow(lp.x,lp.z);
  for(const c of race.cars){
   if(c.gone||race.humans.every(h=>Math.abs(race.delta(c.s-h.s))>95))continue;
   const q=race.view(c),b=Tk.sample(q.s,q.d),v=c.v,off=Math.abs(q.d)>9.4&&!c.inpit&&!Tk.paved(q.s,q.d),near=Math.abs(race.delta(c.s-lead.s))<15,wet=[];
   const fly=(k,up=0)=>[b.tx*v*k+(Math.random()-.5)*1.6,up+Math.random()*.6,b.tz*v*k+(Math.random()-.5)*1.6];
   if(race.t<=0&&race.count>0)continue;
   for(const [z,x] of [[1.72,-.86],[1.72,.86],[-1.68,-.8],[-1.68,.8]]){
    const w=this.wheel(q,z,x),rear=z<0;
    const pool=this.pools.some(([s,d,rs,rd])=>((race.delta(q.s+z-s))/rs)**2+((q.d+x-d)/rd)**2<.72);
    if(pool){
     if(near&&v>1)R.drop(w.x,w.z,.34,Math.min(.5,.1+v*.007));
     if(smoky&&v>9&&tick(12+44*Math.min(1,v/55))){const k=Math.min(1,v/55),a=fly(.45,1.2+2.6*k);P.puff(w.x,w.y+.15,w.z,a[0]-b.tz*x*3,a[1],a[2]+b.tx*x*3,{size:.16,grow:.9+.9*k,dense:.2+.42*k,life:.55,r:.8,g:.85,b:.9,drag:1.3})}
    }else if(smoky){
     if(K.damp>.25&&rear&&v>30&&!off&&tick(v*.24)){const a=fly(.62,.5);P.puff(w.x,w.y+.2,w.z,...a,{size:.2,grow:1.2,dense:.17,life:.7,r:.8,g:.85,b:.9,drag:1.2})}
     if(off&&rear&&v>8&&tick(26)){const a=fly(.4,.9);P.puff(w.x,w.y+.1,w.z,...a,{size:.3,grow:1.9,dense:.75,life:1.3,r:K.dust[0],g:K.dust[1],b:K.dust[2]})}
     const lock=c.brake>.72&&v>24&&!rear&&!off?(c.brake-.6)*v*.35:0,slide=rear&&!off?(c.slip||0)*v*.9:0,launch=rear&&race.t<2.6&&c.s<60&&c.gas>.7&&v<24&&!off?34:0;
     if(tick(Math.min(42,lock+slide+launch))){const a=fly(.28,.5);P.puff(w.x,w.y+.12,w.z,...a,{size:.24,grow:launch?2.1:1.6,dense:launch?.85:.62,life:launch?1.9:1.3,r:.86,g:.86,b:.88})}
    }
   }
   if(smoky&&(c.scrape&&v>6&&tick(90)||Math.abs(q.d)>8.1&&!off&&v>52&&tick(26)||c.flash>.1&&tick(60))){
    const side=c.scrape?Math.sign(q.d)*1:(Math.random()-.5),w=this.wheel(q,c.scrape?(Math.random()-.5)*3:-2.2,side);
    P.puff(w.x,w.y+(c.scrape?.35:.08),w.z,b.tx*v*.72+(Math.random()-.5)*5+b.tz*side*2,1+Math.random()*3,b.tz*v*.72+(Math.random()-.5)*5-b.tx*side*2,{spark:1,floor:w.y+.03,life:.45+Math.random()*.4,drag:.5});
   }
  }
  P.update(dt);
  if(on.ripples.value&&this.hdr){this.r.setScissorTest(false);R.step(this.r,dt)}
 }
 look(c,V,w,h,dt){
  const {race,camera:cam}=this,Tk=race.track,q=race.view(c),v=c.v,mode=c.back?3:c.cam,chase=mode===0,wide=w/h;
  const motion=still?0:[0,.57,1][race.cfg.motion??1];
  const cut=V.fresh||V.mode!==mode||V.s===undefined||Math.abs(q.s-V.s)>v*dt*2+3;if(cut)V.fresh=true;V.mode=mode;V.s=q.s;
  // The tyre change has its own camera on the pit wall: it starts low beside the crew and rises slowly. Cockpit drivers stay in the car.
  const bz=c.inpit?Math.round((q.s-Tk.pit.box(c.id))/Tk.L)*Tk.L+Tk.pit.box(c.id):0,inBox=c.inpit?q.s-bz:99,film=race.cfg.pitcam??0,above=film<2&&mode!==1&&!c.back&&inBox>-.6&&inBox<3.4&&(c.hold>0||c.fresh||inBox>-.6);
  if(above!==!!V.above){V.above=above;V.fresh=true;V.s=undefined}
  if(above){
   const p=Tk.sample(q.s,q.d),b=Tk.sample(bz,PIT.box),rx=-b.tz,rz=b.tx,u=clamp((c.hold||0)/(c.need||2.4),0,1)*motion,k=u*u*(3-2*u),far=Math.max(1,1.5/wide);
   if(film===1){
    cam.position.set(b.x-rx*.55,b.y+(8.6-.45*u)*Math.max(1,1.55/wide),b.z-rz*.55);cam.up.set(rx,0,rz);cam.fov=46;cam.aspect=wide;cam.near=.35;cam.updateProjectionMatrix();cam.lookAt(b.x-rx*.1,b.y,b.z-rz*.1);cam.up.set(0,1,0);
   }else{
    const along=mix(5.6,3.2,k)*far,side=-mix(4.5,5.1,k)*far,high=mix(2.3,4.3,k)*far;
    cam.position.set(b.x+b.tx*along+rx*side,b.y+high,b.z+b.tz*along+rz*side);cam.fov=48;cam.aspect=wide;cam.near=.2;cam.updateProjectionMatrix();cam.lookAt(b.x+b.tx*.35,b.y+.45,b.z+b.tz*.35);
   }
   cam.updateMatrixWorld();V.s=q.s;V.mode=mode;
   return {q,p,mode:0,chase:false};
  }
  if(race.replay&&(mode===3||mode===4)){
   // Both views glide with the car and never cut. Everything comes from the replay clock, so scrubbing gives the same picture.
   const p=Tk.sample(q.s,q.d),t=race.t,edge=x=>clamp(x,-12.2,12.2);let target;
   // The heading is averaged over a stretch of road, which takes the twitch out of kerbs and quick direction changes.
   let hx=0,hz=0,hy=0;for(let k=-3;k<=3;k++){const n=Tk.sample(q.s+k*9);hx+=n.tx;hz+=n.tz;hy+=n.y/7}const l=Math.hypot(hx,hz)||1;hx/=l;hz/=l;
   if(mode===3){
    // Flyby: a slow drone. It drifts from behind the car to its side and back, always on the same side.
    const a=.62+.5*Math.sin(t*.16),far=(wide<1?13:9.6)+1.5*Math.sin(t*.11+1),along=-Math.cos(a)*far,side=Math.sin(a)*far;
    const want=q.d+side,over=Math.max(0,want-12.2),d=edge(want);
    const x=p.x-hz*(d-q.d)+hx*along,z=p.z+hx*(d-q.d)+hz*along;
    cam.position.set(x,hy+2.7+.9*Math.sin(t*.13+2)+over*.35,z);
    const road=Tk.sample(q.s+along,d);cam.position.y=Math.max(cam.position.y,road.y+1.5);
    target={x:p.x+hx*1.6,y:p.y*.5+hy*.5+.15,z:p.z+hz*1.6};cam.fov=clamp(46/Math.min(1,wide),46,82);
   }else{
    const d=edge(q.d*.4);cam.position.set(p.x-hz*(d-q.d)-hx*17,hy+16.5,p.z+hx*(d-q.d)-hz*17);
    target={x:p.x+hx*7,y:hy,z:p.z+hz*7};cam.fov=clamp(48/Math.min(1,wide),48,90);
   }
   cam.aspect=wide;cam.near=.24;cam.updateProjectionMatrix();
   cam.lookAt(target.x,target.y+.58,target.z);cam.updateMatrixWorld();
   return {q,p,mode,chase};
  }
  const ease=(a,b,r)=>cut?b:mix(a,b,1-Math.exp(-r*dt));
  const pull=clamp(((c.gas||0)*(1-v/110)-(c.brake||0)*1.1)*.75+(c.boost?.35:0),-1,1);
  V.pull=ease(V.pull||0,pull,3.2);V.yaw=ease(V.yaw,q.yaw,chase?6.5:30);V.lat=ease(V.lat,c.steer||0,4);
  if(c.flash>0&&!V.hit)V.trauma=Math.min(.6,V.trauma+.1+.22*(c.knock||.3));V.hit=c.flash>0;V.trauma=Math.max(0,V.trauma-dt*1.7);
  const rumble=motion*(c.inpit?v*.00015:Math.abs(q.d)>9.4?Math.min(v*.0011,.045):Math.abs(q.d)>8.05?Math.min(v*.0006,.026):v*v*2.2e-7),hit=motion*V.trauma**2*.13;
  // Onboard: the camera above the driver's head, looking over the helmet and the halo.
  const top=mode===5,eye=this.cars?.[c.id]?.eye;
  const field=top?58:chase?Math.max(48,60-6*(wide-1.6)):67;V.fov=ease(V.fov,clamp(field+3+motion*(v*.07-3+(c.boost?2.8:0)),41,88),4);
  cam.fov=V.fov;cam.aspect=wide;cam.near=chase||c.back?.35:.12;cam.updateProjectionMatrix();
  const distance=chase?(wide<1?9.6:6.9)+V.pull*.51*motion:top?(eye?.z??-.13)+.44:mode===1?(this.cars?.[c.id]?.eye?.z??-.13):mode===2?-2.37:2.65,height=chase?2.42:top?(eye?.y??.9)+.42:mode===1?(this.cars?.[c.id]?.eye?.y??.9):mode===2?.68:1.16;
  const p=Tk.sample(q.s,q.d),ang=p.angle+V.yaw*(chase?.31+.11*motion:1),t=race.t,jx=(Math.sin(t*61)+Math.sin(t*37.3))*.5,jy=(Math.sin(t*73.1)+Math.sin(t*47.7))*.5;
  cam.position.set(p.x-distance*Math.sin(ang),p.y+height-distance*p.dy+rumble*jy+hit*jy,p.z+distance*Math.cos(ang));
  if(chase){const back=Tk.sample(q.s-distance,q.d);cam.position.y=Math.max(cam.position.y,back.y+1.3);cam.position.x+=-p.tz*-V.lat*.18*motion;cam.position.z+=p.tx*-V.lat*.18*motion}
  cam.position.x+=-p.tz*hit*jx;cam.position.z+=p.tx*hit*jx;
  const ahead=Tk.sample(q.s+(c.back?-21:18),q.d),aim=chase?.3:.22,yaw=ang+(c.back?PI:0),g=c.back?-1:1;
  const dx=mix(Math.sin(yaw),ahead.tx*g,aim),dz=mix(-Math.cos(yaw),ahead.tz*g,aim),pitch=(c.back?-p.dy:p.dy)-(chase?.142:top?.3:mode===1?.12:.054);
  cam.lookAt(cam.position.x+dx,cam.position.y+pitch,cam.position.z+dz);
  V.roll=ease(V.roll||0,clamp(p.k*v*v*.0011,-.045,.045),6);cam.rotateZ(V.roll*motion*.8+hit*jx*.12);cam.updateMatrixWorld();
  return {q,p,mode,chase};
 }
 label(idx,c,q,cam){
  const {race}=this,Tk=race.track;
   if(idx===0){
   this.tags=[];if(race.players>1||race.replay||!race.owned&&race.cfg.tags===0||this.views[0].above)return;
   // Real players always have a tag. AI drivers only when they are close, so the view stays calm.
   for(const o of race.cars){if(o===c||o.gone||!o.human&&race.cfg.tags===0)continue;const g=race.delta(o.s-q.s);if(Math.abs(g)>(o.human?150:62)||c.back)continue;const a=race.view(o),e=Tk.sample(a.s,a.d),v=new T.Vector3(e.x,e.y+1.75,e.z),far=v.distanceTo(cam.position);v.project(cam);if(v.z<1&&Math.abs(v.x)<1&&Math.abs(v.y)<1)this.tags.push({id:o.id,x:v.x*.5+.5,y:.5-v.y*.5,far})}
  }
 }
 draw(dt=0){
  const {scene,race,camera:cam,r,cars}=this;if(this.lost||!race||!cars)return;
  const Tk=race.track,quality=race.cfg.quality,auto=AUTO[this.gear];
  this.tier=quality===0?0:quality===2?2:auto[1];if(!this.hdr)this.tier=-1;
  const direct=this.tier<0,phone=this.phone,base=LEVELS[Math.max(0,this.tier)],L=phone?{...base,samples:Math.min(base.samples,2),shadow:Math.min(base.shadow,1024),faces:this.tier===2?1:0,far:Math.min(base.far,320)}:base,scale=quality===1?auto[0]:L.scale;
  U.uKeep.value=direct?1:0;
  const el=r.domElement;this.size(el.clientWidth||innerWidth,el.clientHeight||innerHeight,quality===2?2:quality===0?phone?1.25:1:direct?1.25:1.5);
  const w=this.width,h=Math.floor(this.height/race.players);
  this.frame++;U.uTime.value+=dt;scene.fog.density=this.sky.info.density;
  this.suns.forEach((l,i)=>{l.castShadow=!!on.shadows.value;l.visible=i===0||!!on.shadows.value});
  this.circuit.detail.visible=!!on.modeling.value;
  race.cars.forEach((c,i)=>{
   const m=cars[i],q=race.view(c);
   m.lean=mix(m.lean||0,clamp(Tk.near(c.s).k*c.v*c.v*.0009,-.022,.022),race.replay?1:1-Math.exp(-6*dt));m.dive=mix(m.dive||0,clamp((c.brake||0)*-.011+(c.gas||0)*.004,-.012,.006),race.replay?1:1-Math.exp(-7*dt));
   this.place(m,q.s,q.d,q.yaw,m.lean,m.dive);m.updateWheels(c.steer,q.s);
   m.stop.material.color.set(c.brake>.1?0xff2a18:c.boost?(U.uTime.value*9%1<.5?0xff2a18:0x2a0508):0x5a0a10).multiplyScalar(c.brake>.1||c.boost?5:1);
  });
  this.crew?.update((o,...a)=>this.place(o,...a));race.cars.forEach((c,i)=>cars[i].ring?.(c.pits?c.comp:0));
  // The safety car pulls away in front of the grid while the lights count down.
  if(this.guide){const e=Math.max(0,3.4-Math.max(0,race.count))+(race.count>0?0:race.t),s=12+2.9*e*e,G=this.guide;G.visible=e<7&&!race.replay;if(G.visible){this.place(G,s,Tk.sample(s).line*.5,0);const f=U.uTime.value*3%1<.5;G.lights.forEach((l,i)=>l.material.color.set(f===!i?0xff9a10:0x3a1c00).multiplyScalar(f===!i?4:1))}}
  if(this.ghost){const p=race.ghostFrame();this.ghost.show=!!p&&Math.abs(race.delta(p[0]-race.humans[0].s))>3;if(p)this.place(this.ghost,...p)}
  this.emit(dt);
  const drawLine=race.cfg.line,per=34;
  for(let idx=0;idx<race.players;idx++){
   const c=!idx&&race.watch||race.humans[idx],V=this.views[idx],{q,p,mode,chase}=this.look(c,V,w,h,dt);
   const motion=still?0:[0,.57,1][race.cfg.motion??1];
   cars.forEach((m,i)=>{
    const o=race.cars[i],gap=race.delta(o.s-q.s),own=o===c;if(own)o.rev=rpm(o);m.cockpit(own&&mode===1,o,race);if(own&&mode===5&&m.rim){m.rim.visible=true;m.dash?.(o,race)}
    m.far(!own&&Math.abs(gap)>(this.tier===0?26:48));
    m.visible=!o.gone&&(own?mode===0||mode===1||mode===5||race.replay&&mode>=3:Math.abs(gap)<L.far)&&!(o.soft>0&&!own&&U.uTime.value*10%1<.4);
   });
   if(this.ghost)this.ghost.visible=this.ghost.show;
   this.line.visible=!!drawLine&&!c.back;
   if(this.line.visible){
    const o=this.obj,base=Math.floor(q.s/4.5)*4.5+9;
    for(let i=0;i<this.line.count;i++){
     const s=base+i*4.5,k=i<per?clamp((s-q.s-5)/6,0,1)*clamp((q.s+per*4.5-s)/50,0,1):0,n=Tk.sample(s),a=Tk.sample(s,n.line);
     o.position.set(a.x,a.y+.03,a.z);o.rotation.set(-PI/2+Math.atan(a.dy),-a.angle,0,'YXZ');o.scale.setScalar(Math.max(.001,k));o.updateMatrix();this.line.setMatrixAt(i,o.matrix);
     const over=c.v-n.limit;this.line.setColorAt(i,this.tint.set(over>2?0xff1a24:over>-7?0xffa814:0x18d987));
    }
    this.line.instanceMatrix.needsUpdate=this.line.instanceColor.needsUpdate=true;
   }
   for(const m of this.reach)m.visible=m.boundingSphere.center.distanceTo(cam.position)-m.boundingSphere.radius<m.userData.reach*(this.tier===0?.5:1);
   // The eight pools nearest to this view
   this.pools.map(a=>[Math.abs(race.delta(a[0]-q.s-25)),a]).sort((a,b)=>a[0]-b[0]).slice(0,8).forEach(([,a],i)=>U.uPuddle.value[i].set(...a));
   r.setScissorTest(false);r.shadowMap.needsUpdate=false;
   if(!V.fresh||this.frame>1){if(idx===0&&on.mirror.value)this.mirror(cars[c.id],cars[c.id].position,V.fresh?6-this.face:L.faces)}
   U.uMirror.value=on.mirror.value&&this.mirrored&&L.faces?1:0;
   {const F=this.flame,m=cars[c.id];if(this.gearWas>c.gear&&c.v>18&&c.brake>.2)this.pop=.17;this.gearWas=c.gear;this.pop=Math.max(0,this.pop-dt);
    const heat=c.boost?.62+.2*Math.sin(U.uTime.value*47):this.pop*6;F.power.value=mix(F.power.value,Math.min(1,heat),Math.min(1,dt*22));F.kind.value=c.boost?1:0;
    F.mesh.visible=!!on.smoke.value&&chase&&idx===0&&F.power.value>.03&&!c.gone;if(F.mesh.visible){F.mesh.position.set(0,PIPE[1],m.tail??PIPE[2]).applyMatrix4(m.matrixWorld);F.mesh.quaternion.copy(m.quaternion);F.mesh.updateMatrixWorld()}}
   this.sky.mesh.position.copy(cam.position);
   this.cascades(cam,L.shadow);r.shadowMap.needsUpdate=!!on.shadows.value;
   if(direct){
    // Simple route: the whole scene in one pass, tone mapped by three.js.
    r.toneMapping=T.ACESFilmicToneMapping;r.toneMappingExposure=this.sky.info.exposure*1.06;r.setRenderTarget(null);const y=idx===0?this.height-h:0;r.setViewport(0,y,w,h);r.setScissor(0,y,w,h);r.setScissorTest(race.players>1);r.setClearColor(0,1);r.render(scene,cam);r.setScissorTest(false);r.setViewport(0,0,w,this.height);r.toneMapping=T.NoToneMapping;
    V.fresh=false;this.label(idx,c,q,cam);continue;
   }
   const P=this.post,rw=Math.max(2,Math.round(w*scale)),rh=Math.max(2,Math.round(h*scale));P.size(rw,rh,L.samples);
   r.setRenderTarget(P.main);r.setClearColor(0,1);r.clear();r.render(scene,cam);
   P.r.autoClear=false;
   const vp=new T.Matrix4().multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse),inv=vp.clone().invert(),u=P.finalMat.uniforms;
   if(V.fresh)V.prev.copy(vp);
   const smoke=on.smoke.value&&this.particles&&this.particles.list.length;
   if(smoke){this.particles.fill(cam);const s=this.particles.uniforms;s.tDepth.value=P.main.depthTexture;s.uRes.value.set(P.smoke.width,P.smoke.height);r.setRenderTarget(P.smoke);r.setClearColor(0,0);r.clear();r.render(this.particles.scene,cam)}
   P.bloom();
   const sv=U.uSunDir.value.clone().multiplyScalar(1000).add(cam.position).project(cam),facing=U.uSunDir.value.dot(new T.Vector3(0,0,-1).transformDirection(cam.matrixWorld));
   const rays=this.allowed('rays')&&facing>.05?clamp((facing-.05)*2.2,0,1)*clamp(1.9-Math.max(Math.abs(sv.x),Math.abs(sv.y)),0,1):0;
   if(rays>0){const m=P.raysMat.uniforms;m.tScene.value=P.main.texture;m.tDepth.value=P.main.depthTexture;m.uSun.value.set(sv.x*.5+.5,sv.y*.5+.5);m.uAspect.value=w/h;m.uPower.value=rays;P.run(P.raysMat,P.rays)}
   P.haze.forEach(z=>z.z=0);
   const wave=[0,.9,1.2][race.cfg.motion??1];
   if(motion&&this.allowed('haze')){
    const list=race.cars.map(o=>[o,race.delta(o.s-q.s)]).filter(([o,g])=>!o.gone&&o.v>1&&g<42&&g>3.5&&o!==c).sort((a,b)=>a[1]-b[1]).slice(0,5);
    // The air behind your own exhaust shimmers too, most of all under ERS.
    if(chase&&c.v>6){const e=Tk.sample(q.s-3.1,q.d),v=new T.Vector3(e.x,e.y+.95,e.z),far=v.distanceTo(cam.position);v.project(cam);if(v.z<1)P.haze[5].set(v.x*.5+.5,v.y*.5+.5,clamp((c.boost?.95:.6)/(far*Math.tan(cam.fov*PI/360)),0,.3),1)}
    list.forEach(([o],i)=>{const a=race.view(o),e=Tk.sample(a.s-3,a.d),v=new T.Vector3(e.x,e.y+.62,e.z),far=v.distanceTo(cam.position);v.project(cam);if(v.z<1&&Math.abs(v.x)<1.3)P.haze[i].set(v.x*.5+.5,v.y*.5+.5,clamp(.62/(far*Math.tan(cam.fov*PI/360)),0,.2),far-1.2)});
   }
   u.tScene.value=P.main.texture;u.tDepth.value=P.main.depthTexture;u.tSmoke.value=P.smoke.texture;u.tRays.value=P.rays.texture;u.tB1.value=P.b1[0].texture;u.tB2.value=P.b2[0].texture;
   u.uInv.value.copy(inv);u.uPrev.value.copy(V.prev);u.uCam.value.copy(cam.position);u.uAspect.value=w/h;u.uSunC.value.set(this.sky.info.sun).multiplyScalar(1.0);
   u.uMotion.value=wave;u.uSmoke.value=smoke?1:0;u.uRays.value=rays>0?1:0;u.uBlur.value=this.allowed('blur')&&motion&&dt>0&&dt<.09&&!V.fresh?clamp(.006/dt,0,1)*Math.sqrt(motion)*(race.replay&&mode>=3?.4:1):0;u.uHot.value=motion&&this.allowed('haze')?(.35+Tk.look.heat)*1.1:0;u.uGround.value=p.y;u.uExp.value=this.sky.info.exposure;u.uPx.value.set(1/rw,1/rh);u.uSharp.value=scale<.99?.35:.16;
   P.quad.material=P.finalMat;r.setRenderTarget(null);r.setViewport(0,idx===0?this.height-h:0,w,h);r.setScissor(0,idx===0?this.height-h:0,w,h);r.setScissorTest(race.players>1);r.render(P.scene,P.cam);r.setScissorTest(false);r.setViewport(0,0,w,this.height);
   this.label(idx,c,q,cam);
   r.autoClear=true;V.prev.copy(vp);V.fresh=false;
  }
 }
}
