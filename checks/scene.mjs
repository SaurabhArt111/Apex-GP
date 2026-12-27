// Exercise scene construction and camera transforms without a graphics device.
import {Renderer,raceRenderer} from '../dist/world.js';
import {Race,tracks} from '../dist/simulation.js';
import * as T from '../dist/lib/three.js';
import assert from 'node:assert/strict';
const noop=()=>{};
const gradient=()=>({addColorStop:noop});
const ctx=new Proxy({createRadialGradient:gradient,createLinearGradient:gradient,createImageData:(x,y)=>({data:new Uint8ClampedArray(x*y*4)})},{get:(o,k)=>o[k]||noop});
globalThis.document={createElement:()=>({getContext:()=>ctx})};
Object.assign(globalThis,{innerWidth:1370,innerHeight:910,devicePixelRatio:1});
T.TextureLoader.prototype.load=()=>new T.Texture();
const render=Object.create(Renderer.prototype);
let renders=0;
render.r=new Proxy({domElement:{style:{}},render:(scene,camera)=>{renders++;scene.updateMatrixWorld();camera.updateMatrixWorld();assert(camera.matrixWorld.elements.every(Number.isFinite))}},{get:(o,k)=>o[k]||noop});
render.camera=new T.PerspectiveCamera(64,1,.085,950);render.factor=1;
const names=[{name:"a",num:7,color:0},{name:"b",num:21,color:1}];
let el={replaceChildren:noop,append:noop,clientWidth:550,clientHeight:380};
render.garage(el,names[0]);render.spin(.4);
for(let track of tracks){
 const race=new Race({track:track.id,mode:track.id===1?1:2,skill:1,assist:1,ai:7,laps:1,quality:1,line:1},names);
 render.prepare(el,race);
 let triangles=0;
 render.scene.traverse(obj=>{
  if(!obj.isMesh)return;
  const g=obj.geometry;
  for(let a of Object.values(g.attributes))assert(a.array.every(Number.isFinite));
  triangles+=(g.index?.count||g.attributes.position.count)/3;
 });
 for(let cam=0;cam<4;cam++){
   race.humans.forEach(c=>{c.s=track.L*.28;c.cam=cam%3;c.back=cam===3});
   render.draw();
 }
 console.log(track.name,triangles.toFixed(0),'triangles before instancing');
}
assert.equal(renders,21);console.log('Garage, 3D mesh buffers and camera transforms passed.');
assert.equal(render.cars[0].wheels.length,4);
render.cars[0].updateWheels(1,55);
for(let {spin,pivot,steer} of render.cars[0].wheels){
  assert.equal(spin.rotation.x,-55/.383);
  assert.equal(pivot.rotation.y,steer?-.31:0);
}
console.log('Steering hubs and four tyre rotations passed');
globalThis.Image=class{decode(){return Promise.resolve()}};
document.createElement=()=>({getContext:type=>type==='2d'?ctx:null});
assert.equal(await raceRenderer(render),render);
const noGPU=new Renderer();
assert(noGPU.fallback);
const soft=await raceRenderer(noGPU);
assert.notEqual(soft,noGPU);
for(let mode of [2,0,2]){
 const race=new Race({track:mode,mode,skill:1,assist:1,ai:7,laps:1,quality:1,line:1},names);
 assert.equal(await raceRenderer(soft),soft);
 soft.prepare(el,race);
 soft.draw();soft.lastView='0:false';soft.draw();
}
console.log('Software race start and restart with one and two players passed.');
