// Builds every circuit and car without a graphics device and checks the geometry itself.
import assert from 'node:assert/strict';
const noop=()=>{},gradient=()=>({addColorStop:noop});
const ctx=new Proxy({createRadialGradient:gradient,createLinearGradient:gradient,createImageData:(x,y)=>({data:new Uint8ClampedArray(x*y*4)})},{get:(o,k)=>o[k]||noop,set:()=>true});
const canvas=()=>({width:0,height:0,style:{},addEventListener:noop,getContext:type=>type==='2d'?ctx:null});
globalThis.document={createElement:canvas};
Object.assign(globalThis,{innerWidth:1370,innerHeight:910,devicePixelRatio:1});
const T=await import('../dist/lib/three.js');
const {tracks,Race,puddles}=await import('../dist/simulation.js');
const {buildCircuit,landscape}=await import('../dist/circuit.js');
const {vehicle,Renderer,raceRenderer}=await import('../dist/world.js');
for(const track of tracks){
 const {root,land}=buildCircuit(track);let tris=0,meshes=0;
 root.traverse(o=>{if(!o.isMesh)return;meshes++;const g=o.geometry;for(const a of Object.values(g.attributes))assert(a.array.every(Number.isFinite),'finite geometry');tris+=(g.index?g.index.count:g.attributes.position.count)/3*(o.isInstancedMesh?o.count:1)});
 // The land must never rise through the road or its verge.
 for(let s=0;s<track.L;s+=7)for(const d of [-16,-9,-4,0,4,9,16]){const p=track.sample(s,d);assert(land.height(p.x,p.z)<p.y-.35,'land under the road at '+s+','+d)}
 for(const [s,d,l,w] of puddles(track))assert(s>40&&s<track.L&&Math.abs(d)<8&&l>0&&w>0);
 console.log(track.name,Math.round(tris/1000)+'k triangles in',meshes,'chunks');
}
const car=vehicle({color:0,num:7,human:true});
assert.equal(car.wheels.length,4);car.updateWheels(1,55);
for(const {spin,pivot,steer} of car.wheels){assert.equal(spin.rotation.x,-55/.383);assert.equal(pivot.rotation.y,steer?-.31:0)}
car.cockpit(true,{gear:3,v:50,energy:80});car.cockpit(false);
let parts=0;car.traverse(o=>o.isMesh&&parts++);console.log('Car:',parts,'draw calls, four rolling and two steering wheels');
globalThis.Image=class{decode(){return Promise.resolve()}};
const noGPU=new Renderer();assert(noGPU.fallback);
const soft=await raceRenderer(noGPU);assert.notEqual(soft,noGPU);
const names=[{name:'a',num:7,color:0},{name:'b',num:21,color:1}],el={replaceChildren:noop,append:noop,clientWidth:550,clientHeight:380};
for(const mode of [2,0,2]){
 const race=new Race({track:mode,mode,skill:1,assist:1,ai:7,laps:1,quality:1,line:1},names);
 assert.equal(await raceRenderer(soft),soft);soft.prepare(el,race);soft.draw(.016);soft.tune(.016);soft.draw(.016);
}
console.log('Software race start and restart with one and two players passed.');
