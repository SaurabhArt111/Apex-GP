// Builds each circuit from numbers: terrain, road, kerbs, barriers, stands, buildings, trees and grass.
import * as T from './lib/three.js';
import {circuitBoard} from './gantry.js';
import {clamp,mix,corners,PIT} from './simulation.js';
import {roadMaterial,groundMaterial,leafMaterial,waterMaterial,patch} from './fx.js';

const PI=Math.PI,TAU=PI*2;
let seed=1;
const rand=()=>{seed=(seed*16807)%2147483647;return seed/2147483647};
const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t)};
export function texture(w,h,paint,wrap=true){
 const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;paint(canvas.getContext('2d'),w,h);
 const t=new T.CanvasTexture(canvas);t.colorSpace=T.SRGBColorSpace;if(wrap)t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=8;return t;
}
const std=(props={})=>new T.MeshStandardMaterial({side:T.DoubleSide,roughness:.75,metalness:0,...props});

// Smooth value noise for hills.
function hash(x,y){const n=Math.sin(x*127.1+y*311.7)*43758.5453;return n-Math.floor(n)}
function noise(x,y){const i=Math.floor(x),j=Math.floor(y),f=x-i,g=y-j,a=f*f*(3-2*f),b=g*g*(3-2*g);return mix(mix(hash(i,j),hash(i+1,j),a),mix(hash(i,j+1),hash(i+1,j+1),a),b)}
const fbm=(x,y)=>noise(x,y)*.5+noise(x*2.1+5,y*2.1)*.27+noise(x*4.3,y*4.3+9)*.15+noise(x*8.7,y*8.7)*.08;

// Height of the land anywhere. Near the road it follows the road; further away it becomes hills, shore or water.
export function landscape(track){
 const pts=track.samples.filter((_,i)=>i%4===0),xs=track.samples.map(p=>p.x),zs=track.samples.map(p=>p.z);
 const box={x0:Math.min(...xs),x1:Math.max(...xs),z0:Math.min(...zs),z1:Math.max(...zs)};
 const id=track.id,low=Math.min(...track.samples.map(p=>p.y)),K=track.look,amp=K.amp,sea=K.water==='sea',level=sea?low-K.drop:-1e4;
 let pond=null;
 const probe=(x,z)=>{
  let best=1e9,sum=0,wt=0;
  for(const p of pts){const q=(p.x-x)**2+(p.z-z)**2;if(q<best)best=q;const w=1/(q*q+400);sum+=p.y*w;wt+=w}
  return [Math.sqrt(best),sum/wt];
 };
 if(K.water==='pond'){
  let best=0;
  for(let x=box.x0+60;x<box.x1-60;x+=14)for(let z=box.z0+60;z<box.z1-60;z+=14){const [d,y]=probe(x,z);if(d>best){best=d;pond={x,z,r:Math.min(95,d-34),level:y-3.4}}}
 }
 const height=(x,z,info)=>{
  const [dist,y]=info||probe(x,z);
  let h=y;
  const hill=(fbm(x*.0052+3,z*.0052+id*7)-.32)*amp*(1+smooth(120,520,dist)*1.4);
  h=mix(h,y*.55+hill,smooth(30,170,dist));
  if(sea){const out=box.x0-46-x+26*(noise(z*.012,2)-.5);h=mix(h,level-9,smooth(0,95,out))}
  if(K.flat)h=mix(h,Math.min(h,y+1.5),.8);
  if(pond){const q=Math.hypot(x-pond.x,z-pond.z)+14*(noise(x*.03,z*.03)-.5);h=mix(h,pond.level-4,1-smooth(pond.r*.72,pond.r+16,q))}
  // Tuck the land under the verge so the two never fight for the same depth.
  return h-mix(1.5,.12,smooth(17.5,27,dist));
 };
 return {box,probe,height,pond,level:pond?pond.level:level};
}

// Quads grouped by material and by stretch of track, so only what is in view is drawn.
class Batch{
 constructor(mat,opts={}){this.mat=mat;this.opts=opts;this.parts=new Map();this.at=0}
 part(){let p=this.parts.get(this.at);if(!p)this.parts.set(this.at,p={p:[],n:[],u:[],c:[]});return p}
 quad(a,b,c,d,col='#fff',u0=0,v0=0,u1=1,v1=1){
  const o=this.part(),ink=Batch.ink(col);
  const e=[b.x-a.x,b.y-a.y,b.z-a.z],f=[d.x-a.x,d.y-a.y,d.z-a.z];
  let nx=e[1]*f[2]-e[2]*f[1],ny=e[2]*f[0]-e[0]*f[2],nz=e[0]*f[1]-e[1]*f[0];const l=Math.hypot(nx,ny,nz)||1;nx/=l;ny/=l;nz/=l;
  for(const p of [a,b,c,a,c,d]){o.p.push(p.x,p.y,p.z);o.n.push(nx,ny,nz);o.c.push(ink.r,ink.g,ink.b)}
  o.u.push(u0,v0,u1,v0,u1,v1,u0,v0,u1,v1,u0,v1);
 }
 box(o,ax,ay,az,w,h,d,col){ // centre of the base, two horizontal axes, sizes
  const P=(i,j,k)=>({x:o.x+ax.x*w*i+az.x*d*k,y:o.y+ay*0+h*j,z:o.z+ax.z*w*i+az.z*d*k}),H=.5;
  this.quad(P(-H,0,H),P(H,0,H),P(H,1,H),P(-H,1,H),col);this.quad(P(H,0,-H),P(-H,0,-H),P(-H,1,-H),P(H,1,-H),col);
  this.quad(P(H,0,H),P(H,0,-H),P(H,1,-H),P(H,1,H),col);this.quad(P(-H,0,-H),P(-H,0,H),P(-H,1,H),P(-H,1,-H),col);
  this.quad(P(-H,1,H),P(H,1,H),P(H,1,-H),P(-H,1,-H),col);
 }
 finish(parent){
  this.mat.vertexColors=true;const {cast=false,receive=true,order=0}=this.opts;
  for(const o of this.parts.values()){
   const g=new T.BufferGeometry();
   for(const [k,a,n] of [['position',o.p,3],['normal',o.n,3],['uv',o.u,2],['color',o.c,3]])g.setAttribute(k,new T.Float32BufferAttribute(a,n));
   g.computeBoundingSphere();const m=new T.Mesh(g,this.mat);m.castShadow=cast;m.receiveShadow=receive;m.renderOrder=order;m.matrixAutoUpdate=false;parent.add(m);
  }
 }
}
const inks=new Map();Batch.ink=c=>inks.get(c)||inks.set(c,new T.Color(c)).get(c);

// ---- Plants
function leafTexture(kind){
 return texture(256,256,(c,w,h)=>{
  c.clearRect(0,0,w,h);seed=91+kind;
  const cols=[['#4c6b25','#6d8f35','#3a5520','#83a544'],['#e7a9bd','#f4cbd7','#d98aa6','#fbe3ea'],['#2d4a2b','#3b5f35','#234024','#4b7040'],['#55702c','#7a9440','#48602a','#8fa650']][kind];
  if(kind===2){ // needles
   for(let i=0;i<34;i++){const y=14+i*7;c.strokeStyle='#4a3a28';c.lineWidth=3;
    for(const q of [-1,1])for(let k=0;k<5;k++){c.strokeStyle=cols[rand()*4|0];c.lineWidth=2+rand()*2.4;c.beginPath();c.moveTo(128,y);const l=(34+rand()*70)*(1-.45*i/34+.2);c.quadraticCurveTo(128+q*l*.5,y-6+rand()*8,128+q*l,y+8+rand()*16);c.stroke()}}
   return;
  }
  if(kind===3){ // palm frond
   c.strokeStyle='#6d7a3a';c.lineWidth=5;c.beginPath();c.moveTo(4,128);c.lineTo(252,128);c.stroke();
   for(let i=0;i<60;i++){const x=10+i*4;for(const q of [-1,1]){c.strokeStyle=cols[rand()*4|0];c.lineWidth=3.6;c.beginPath();c.moveTo(x,128);const l=Math.sin(PI*(i+7)/70)*104;c.quadraticCurveTo(x+18,128+q*l*.6,x+36+rand()*8,128+q*l);c.stroke()}}
   return;
  }
  for(let i=0;i<9;i++){c.strokeStyle='#4f4029';c.lineWidth=2.5;c.beginPath();c.moveTo(128,128);c.lineTo(128+Math.cos(i*.7)*100,128+Math.sin(i*.7)*100);c.stroke()}
  for(let i=0;i<(kind===1?430:330);i++){
   const a=rand()*TAU,r=Math.sqrt(rand())*112,x=128+Math.cos(a)*r,y=128+Math.sin(a)*r;
   c.save();c.translate(x,y);c.rotate(rand()*TAU);c.fillStyle=cols[rand()*4|0];c.beginPath();
   if(kind===1){for(let k=0;k<5;k++){c.ellipse(Math.cos(k*1.257)*4.4,Math.sin(k*1.257)*4.4,4.4,3.3,k*1.257,0,TAU)}}else c.ellipse(0,0,11+rand()*4,4.6+rand()*2,0,0,TAU);
   c.fill();c.strokeStyle='#ffffff20';c.lineWidth=1;if(!kind){c.beginPath();c.moveTo(-10,0);c.lineTo(10,0);c.stroke()}c.restore();
  }
 },false);
}
function cards(list){ // [centre, right, up, normal, uv scale]
 const p=[],n=[],u=[],idx=[];
 list.forEach(([c,r,t,q],i)=>{
  for(const [a,b] of [[-1,-1],[1,-1],[1,1],[-1,1]]){
   p.push(c[0]+r[0]*a+t[0]*b,c[1]+r[1]*a+t[1]*b,c[2]+r[2]*a+t[2]*b);
   const nx=q[0]+(r[0]*a+t[0]*b)*.25,ny=q[1]+(r[1]*a+t[1]*b)*.25,nz=q[2]+(r[2]*a+t[2]*b)*.25,l=Math.hypot(nx,ny,nz)||1;n.push(nx/l,ny/l,nz/l);u.push(a*.5+.5,b*.5+.5);
  }
  const k=i*4;idx.push(k,k+1,k+2,k,k+2,k+3);
 });
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('normal',new T.Float32BufferAttribute(n,3));g.setAttribute('uv',new T.Float32BufferAttribute(u,2));g.setIndex(idx);return g;
}
function join(geos){
 const p=[],n=[],u=[];
 for(let g of geos){g=g.index?g.toNonIndexed():g;p.push(...g.attributes.position.array);n.push(...g.attributes.normal.array);u.push(...g.attributes.uv.array)}
 const o=new T.BufferGeometry();o.setAttribute('position',new T.Float32BufferAttribute(p,3));o.setAttribute('normal',new T.Float32BufferAttribute(n,3));o.setAttribute('uv',new T.Float32BufferAttribute(u,2));return o;
}
function limb(a,b,r0,r1,sides=6){
 const A=new T.Vector3(...a),B=new T.Vector3(...b),d=B.clone().sub(A),g=new T.CylinderGeometry(r1,r0,d.length(),sides,1,true);
 g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),d.clone().normalize()));g.translate((A.x+B.x)/2,(A.y+B.y)/2,(A.z+B.z)/2);return g;
}
const unit=v=>{const l=Math.hypot(...v)||1;return v.map(x=>x/l)},cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
// Grows one tree, about one unit of scale per metre. Returns wood and leaf geometry.
function grow(kind,s){
 seed=s;const wood=[],leaf=[];
 const tuft=(c,size,out)=>{const n=unit(out),a=unit([rand()-.5,rand()-.5,rand()-.5]),r=unit(cross(n,a)),t=cross(n,r),k=size*(.8+rand()*.5);leaf.push([c,r.map(x=>x*k),t.map(x=>x*k),n])};
 if(kind==='round'||kind==='blossom'){
  const H=kind==='round'?3.1:1.9,R=kind==='round'?2.5:2.7,top=[.25*(rand()-.5),H,.25*(rand()-.5)];
  wood.push(limb([0,-.6,0],top,.24,.15,7));
  const blobs=[];
  for(let i=0;i<8;i++){const a=i/8*TAU+rand()*.7,l=1.1+rand()*.9,e=[top[0]+Math.cos(a)*l*1.1,H+.1+rand()*2.3,top[2]+Math.sin(a)*l*1.1];wood.push(limb(top,e,.12,.04,5));blobs.push([e,1.15+rand()*.65])}
  blobs.push([[top[0],H+2.5,top[2]],1.5]);
  const mid=[0,H+1.5,0];
  for(const [c,r] of blobs)for(let i=0;i<15;i++){
   const v=unit([rand()-.5,rand()-.42,rand()-.5]),p=c.map((x,j)=>x+v[j]*r*(.55+.45*rand())*(j===1?.95:1)*R/2.6);
   tuft(p,.62+rand()*.22,p.map((x,j)=>(x-mid[j])*.7+v[j]*.8+(j===1?.35:0)));
  }
 }else if(kind==='pine'){
  wood.push(limb([0,-.6,0],[0,8.6,0],.2,.03,6));
  for(let k=0;k<11;k++){const y=1.5+k*.68,l=2.25*(1-k/11.6),m=7-(k>6?2:0);
   for(let i=0;i<m;i++){const a=i/m*TAU+k*.9,d=[Math.cos(a),0,Math.sin(a)],side=[-d[2],0,d[0]];leaf.push([[d[0]*l*.55,y-.18*l,d[2]*l*.55],side.map(x=>x*l*.46),[d[0]*l*.56,-.3*l,d[2]*l*.56].map(x=>-x),unit([d[0]*.8,.75,d[2]*.8])])}}
 }else if(kind==='cypress'){
  wood.push(limb([0,-.6,0],[0,2,0],.14,.09,5));
  for(let i=0;i<74;i++){const t=(i+.5)/74,y=.5+t*8,r=.72*Math.sin(PI*Math.min(1,t*1.02+.09))**.7,a=i*2.4,d=[Math.cos(a),.25,Math.sin(a)];tuft([d[0]*r,y,d[2]*r],.5,d)}
 }else if(kind==='palm'){
  let p=[0,-.6,0];const bend=rand()*TAU;
  for(let i=1;i<=7;i++){const q=[Math.cos(bend)*i*i*.022,i*1.02,Math.sin(bend)*i*i*.022];wood.push(limb(p,q,.2-i*.008,.17-i*.008,7));p=q}
  for(let i=0;i<15;i++){const a=i/15*TAU+rand()*.3,l=2.6+rand()*.5,lift=.75-(i%3)*.55,d=[Math.cos(a),0,Math.sin(a)],side=[-d[2]*.62,0,d[0]*.62];
   let q=p,v=lift;for(let k=0;k<3;k++){const dir=unit([d[0],v,d[2]]),e=q.map((x,j)=>x+dir[j]*l/3),c=q.map((x,j)=>(x+e[j])/2);leaf.push([c,dir.map(x=>x*l/6),side.map(x=>x*(k===1?1:.85)),unit([d[0]*.4,1,d[2]*.4]),k]);q=e;v-=.62}}
 }
 const g=cards(leaf);
 if(kind==='palm'){const u=g.attributes.uv;leaf.forEach((q,i)=>{for(let j=0;j<4;j++)u.setX(i*4+j,(u.getX(i*4+j)+q[4])/3)})}
 return {wood:join(wood),leaf:g};
}
function scatter(parent,geo,mat,places,cell,opts={}){
 const bins=new Map();
 for(const p of places){const k=Math.floor(p.x/cell)+','+Math.floor(p.z/cell);(bins.get(k)||bins.set(k,[]).get(k)).push(p)}
 const o=new T.Object3D(),c=new T.Color(),made=[];
 for(const list of bins.values()){
  const m=new T.InstancedMesh(geo,mat,list.length);
  list.forEach((p,i)=>{o.position.set(p.x,p.y,p.z);o.rotation.set(0,p.r||0,0);if(p.w)o.scale.set(p.s*p.w,p.s,p.s*p.w);else o.scale.setScalar(p.s||1);o.updateMatrix();m.setMatrixAt(i,o.matrix);if(p.c)m.setColorAt(i,c.set(p.c))});
  m.castShadow=!!opts.cast;m.receiveShadow=opts.receive!==false;m.computeBoundingSphere();m.userData.reach=opts.reach||0;if(opts.small)m.layers.set(2);parent.add(m);made.push(m);
 }
 return made;
}

function label(str,bg,fg){
 return texture(1024,192,(c,w,h)=>{c.fillStyle=bg;c.fillRect(0,0,w,h);c.fillStyle='#ffffff22';c.fillRect(0,0,w,6);c.translate(w/2,h/2);c.transform(1.1,0,-.16,1,0,0);c.textAlign='center';c.textBaseline='middle';c.font='italic 900 '+Math.min(140,1250/str.length)+'px Exo,Arial';c.fillStyle=fg;c.fillText(str,0,6,840)});
}
function crowdTexture(){
 return texture(2048,128,(c,w,h)=>{
  c.clearRect(0,0,w,h);seed=5;const shirts=['#d8dadd','#c4362f','#3d5a8a','#b3272c','#20242c','#1b6fb4','#e2b04f','#7d8086','#f3f3f0','#2e7d5b'],skin=['#c99a7d','#8e5f46','#e2b598','#5d4030'];
  for(let x=4;x<w-20;x+=21+rand()*5){
   if(rand()<.1)continue;const y=30+rand()*16,s=shirts[rand()*shirts.length|0];
   c.fillStyle=s;c.beginPath();c.roundRect(x,y+20,19,80,7);c.fill();
   if(rand()<.22){c.save();c.lineWidth=6;c.lineCap='round';c.strokeStyle=skin[rand()*4|0];c.beginPath();c.moveTo(x+3,y+28);c.lineTo(x-3,y-6);c.moveTo(x+16,y+28);c.lineTo(x+22,y-8);c.stroke();c.restore()}
   c.fillStyle=skin[rand()*4|0];c.beginPath();c.arc(x+9.5,y+11,7.6,0,TAU);c.fill();
   c.fillStyle=rand()<.4?shirts[rand()*shirts.length|0]:'#2c211b';c.beginPath();c.arc(x+9.5,y+8,8,PI,TAU);c.fill();
  }
 });
}

export function buildCircuit(track,light=false){
 const {id,N,at,ds,sample,L}=track,land=landscape(track),root=new T.Group(),detail=new T.Group();root.add(detail);
 seed=468+id;
 const CH=Math.round(N/26);
 // --- Land
 const axis=(a,b)=>{const v=[];let step=13;for(let x=a-170;x<=b+170;x+=step)v.push(x);for(let k=0,s=step,x=v[0];k<11;k++){s*=1.42;x-=s;v.unshift(x)}for(let k=0,s=step,x=v.at(-1);k<11;k++){s*=1.42;x+=s;v.push(x)}return v};
 const X=axis(land.box.x0,land.box.x1),Z=axis(land.box.z0,land.box.z1),W=X.length,D=Z.length,hs=new Float32Array(W*D);
 for(let j=0;j<D;j++)for(let i=0;i<W;i++)hs[j*W+i]=land.height(X[i],Z[j]);
 const K=track.look,dry=K.dry,towers=K.homes==='tower',tones=K.tones,earth=groundMaterial(tones);
 const TILE=14;
 for(let a=0;a<W-1;a+=TILE)for(let b=0;b<D-1;b+=TILE){
  const w=Math.min(TILE,W-1-a),d=Math.min(TILE,D-1-b),p=[],n=[],idx=[];
  for(let j=0;j<=d;j++)for(let i=0;i<=w;i++){
   const I=a+i,J=b+j,h=(q,r)=>hs[clamp(r,0,D-1)*W+clamp(q,0,W-1)];
   p.push(X[I],h(I,J),Z[J]);
   const nx=(h(I-1,J)-h(I+1,J))/(X[Math.min(W-1,I+1)]-X[Math.max(0,I-1)]),nz=(h(I,J-1)-h(I,J+1))/(Z[Math.min(D-1,J+1)]-Z[Math.max(0,J-1)]),l=Math.hypot(nx,1,nz);n.push(nx/l,1/l,nz/l);
   if(i<w&&j<d){const k=j*(w+1)+i;idx.push(k,k+w+1,k+1,k+1,k+w+1,k+w+2)}
  }
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('normal',new T.Float32BufferAttribute(n,3));g.setIndex(idx);
  const m=new T.Mesh(g,earth);m.receiveShadow=true;root.add(m);
 }
 if(land.level>-9e3){
  const g=land.pond?new T.CircleGeometry(land.pond.r+40,40):new T.PlaneGeometry(4200,4200),m=new T.Mesh(g,waterMaterial(K.deep));
  m.rotation.x=-PI/2;m.position.set(land.pond?land.pond.x:land.box.x0-2140,land.level,land.pond?land.pond.z:0);m.receiveShadow=false;root.add(m);
 }
 // --- Road: one ribbon with its markings in the shader
 {
  const rm=roadMaterial(track),cuts=[-8.04,-5.2,-2.6,0,2.6,5.2,8.04];
  for(let c=0;c<N;c+=CH){
   const p=[],n=[],u=[],f=[],ln=[],idx=[],end=Math.min(N,c+CH);
   for(let i=c;i<=end;i++){
    const q=at(i),len=Math.hypot(1,q.dy);
    for(const d of cuts){p.push(q.x-q.tz*d,q.y,q.z+q.tx*d);n.push(-q.tx*q.dy/len,1/len,-q.tz*q.dy/len);u.push(d,i*ds);f.push(q.tx/len,q.dy/len,q.tz/len);ln.push(q.line)}
    if(i<end)for(let k=0;k<cuts.length-1;k++){const a=(i-c)*cuts.length+k;idx.push(a,a+1,a+cuts.length,a+1,a+cuts.length+1,a+cuts.length)}
   }
   const g=new T.BufferGeometry();for(const [k,a,m] of [['position',p,3],['normal',n,3],['uv',u,2],['aFwd',f,3],['aLine',ln,1]])g.setAttribute(k,new T.Float32BufferAttribute(a,m));g.setIndex(idx);
   const m=new T.Mesh(g,rm);m.receiveShadow=true;root.add(m);
  }
 }
 // Structures need free land: skip any stretch where another part of the circuit runs behind them.
 const open=new Map(),room=(s,q)=>{const k=Math.round(s/ds)*q+(q>0?.5:0);if(!open.has(k)){const v=sample(s,q*30);open.set(k,land.probe(v.x,v.z)[0]>27)}return open.get(k)};
 // --- Batches
 const rough=patch(std({roughness:.72}),'solid',s=>{
  s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vWp;').replace('#include <begin_vertex>','#include <begin_vertex>\nvWp=position;');
  s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 vWp;uniform sampler2D uNoise;').replace('#include <color_fragment>','#include <color_fragment>\n{float g=texture2D(uNoise,vWp.xz*.19+vWp.y*.31).r,h=texture2D(uNoise,vWp.zx*.9+vWp.y*1.7).g;diffuseColor.rgb*=.74+.28*g+.12*h;}');
 });
 const solid=new Batch(rough,{cast:true}),flat=new Batch(rough),verge=new Batch(groundMaterial(tones));
 const glass=new Batch(std({color:'#fff',roughness:.08,metalness:.65}),{cast:false});
 const lamp=new Batch(new T.MeshBasicMaterial({side:T.DoubleSide,color:new T.Color(2.6,2.3,1.8)}),{receive:false});
 const fence=new Batch(std({transparent:true,depthWrite:false,roughness:.5,metalness:.4,map:texture(256,256,(c,w,h)=>{
  c.clearRect(0,0,w,h);c.strokeStyle='#a3abb59c';c.lineWidth=2.2;for(let j=-256;j<512;j+=16){c.beginPath();c.moveTo(j,0);c.lineTo(j+256,256);c.moveTo(j+256,0);c.lineTo(j,256);c.stroke()}c.fillStyle='#9da5af';c.fillRect(0,0,w,5);c.fillRect(0,124,w,4)})}),{order:3});
 const ads=[['APEX  GP','#c4141f','#fff'],['VELOCITY','#0f1626','#fff'],['NOVA','#0f3f8c','#fff'],['ORBIT','#f0efe9','#14161c'],['APEX  GP','#101218','#ff3a40'],['LUMEN','#f2b01c','#14161c']].map(a=>new Batch(std({roughness:.55,map:label(...a)}),{cast:true}));
 const crowd=new Batch(std({map:crowdTexture(),alphaTest:.4,roughness:.9}),{});
 const tarmac=new Batch(rough),lines=new Batch(std({roughness:.6,polygonOffset:true,polygonOffsetFactor:-3,polygonOffsetUnits:-3}));
 // Distance from the line, and whether this bit of the right-hand side belongs to the pit lane.
 const fromLine=i=>{const s=(((i%N)+N)%N)*ds;return s>L/2?s-L:s},P=track.pit,inPit=(i,q)=>{const z=fromLine(i);return q>0&&z>=P.from-1&&z<P.out+14};
 const everything=[tarmac,lines,solid,flat,verge,glass,lamp,fence,crowd,...ads];
 const p=(s,d,h=0)=>{const v=sample(s,d);v.y+=h;return v};
 const span=(b,s0,s1,d,e,h,k,col,us=1,vs=1,v0=0)=>b.quad(p(s0,d,h),p(s0,e,k),p(s1,e,k),p(s1,d,h),col,0,v0,us,vs+v0);
 const wall=(b,s0,s1,d,h,k,col,rep=1,off=0)=>b.quad(p(s0,d,h),p(s1,d,h),p(s1,d,k),p(s0,d,k),col,off,0,off+rep,1);
 const board=(b,s,d,e,h,k,col)=>b.quad(p(s,d,h),p(s,e,h),p(s,e,k),p(s,d,k),col);
 // Bends tighter than the verge is wide would fold it over itself, so the inside edge is pulled in.
 const reach=Array.from({length:N},(_,i)=>{let l=30,r=30;for(let j=-9;j<=9;j++){const k=at(i+j).k;if(k>.001)r=Math.min(r,.86/k);if(k<-.001)l=Math.min(l,-.86/k)}return [l,r]});
 const curved=Array.from({length:N},(_,i)=>{for(let j=-5;j<=5;j++)if(Math.abs(at(i+j).k)>.0035)return true;return false});
 const sideTone=K.side;
 for(let i=0;i<N;i++){
  const a=i*ds,b=a+ds;for(const o of everything)o.at=Math.floor(i/CH);
  for(const q of [-1,1]){
   const kerb=curved[i],col=kerb?(i%2?'#b3141c':'#dcdcd6'):q<0?sideTone[0]:sideTone[1];
   if(kerb){span(flat,a,b,q*8.04,q*8.3,0,.05,col);span(flat,a,b,q*8.3,q*9.15,.05,.075,col);span(flat,a,b,q*9.15,q*9.4,.075,-.05,col)}
   else{span(flat,a,b,q*8.04,q*9.24,0,0,col);span(flat,a,b,q*9.24,q*9.4,0,-.01,'#d8d7d0')}
   const r0=reach[i][q<0?0:1],r1=reach[(i+1)%N][q<0?0:1],out=(d,r)=>q*Math.min(d,Math.max(16,r));
   const strip=(d0,d1,h0,h1)=>verge.quad(p(a,out(d0,r0),h0),p(a,out(d1,r0),h1),p(b,out(d1,r1),h1),p(b,out(d0,r1),h0));
   verge.quad(p(a,q*9.4,-.02),p(a,q*15,-.03),p(b,q*15,-.03),p(b,q*9.4,-.02));strip(15,20,-.03,-.1);strip(20,28,-.1,-2.1);
   // Barrier: concrete with sponsor boards, a rail on top, then the catch fence
   if(inPit(i,q)){
    // The pit complex: entry road, pit wall, fast lane, boxes, exit road
    const z=fromLine(i),y=z+ds,o0=P.outer(z),o1=P.outer(y),ramp=(m,n,x)=>{const t=clamp((x-m)/(n-m),0,1);return t*t*(3-2*t)};
    const boxes=z>P.first-8&&y<P.last+8,line=(d0,d1,w=.18,col='#ecece6')=>lines.quad(p(a,d0,-.006),p(a,d0+w,-.006),p(b,d1+w,-.006),p(b,d1,-.006),col);
    const lip=(x,o)=>10+(o+.05-10)*ramp(P.from-1,P.from+44,x);tarmac.quad(p(a,9.4,-.012),p(a,boxes?14.6:lip(z,o0),-.012),p(b,boxes?14.6:lip(y,o1),-.012),p(b,9.4,-.012),'#46494e');
    if(boxes)tarmac.quad(p(a,14.6,-.012),p(a,21.1,-.012),p(b,21.1,-.012),p(b,14.6,-.012),'#6a6d70');
    // Edge lines of the lane, joined to the edge of the track at both ends
    const inner=x=>x<P.wallFrom?9.7+1.55*ramp(P.from+26,P.wallFrom-4,x):x>P.wallTo?9.7+1.55*(1-ramp(P.wallTo+4,P.out-8,x)):11.25,side=x=>x<P.wallFrom?Math.min(14.45,P.outer(x)-.5):x>P.wallTo?Math.min(14.45,P.outer(x)-.5):14.45;
    if(z>P.from+22&&z<P.out-6)line(inner(z),inner(y));
    if(z>P.from+6&&z<P.out)line(side(z),side(y),.14,boxes?'#e8b92e':'#ecece6');
    // Hatching in front of the wall, so nobody mistakes it for road
    if(z>P.wallFrom-34&&z<P.wallFrom-3&&i%2===0){const e=inner(z)-.2;if(e>9.9)lines.quad(p(a,9.75,-.006),p(a+.7,9.75,-.006),p(b+.7,e,-.006),p(b,e,-.006),'#ecece6')}
    // Wall between track and pit lane
    if(z>=P.wallFrom&&y<=P.wallTo+ds){
     const k=Math.floor(i/5);wall(ads[((k%6)+6)%6],a,b,10.4,0,.98,'#fff',-.2,-i*.2);span(solid,a,b,10.4,10.9,.98,.98,'#d7d9da');wall(solid,a,b,10.9,-.05,.98,i%2?'#b3141c':'#e3e3de');
     if(fromLine(i-1)<P.wallFrom){board(solid,a,10.4,10.9,-.05,.98,'#e3e3de');const f=sample(a),ax={x:f.tx,z:f.tz},az={x:-f.tz,z:f.tx};for(let h=0;h<3;h++)solid.box(p(a-.9,10.65,.18+h*.33),ax,0,az,1.5,.3,.95,h%2?'#16181c':'#f3b51c')}
     if(y>P.wallTo)board(solid,b,10.4,10.9,-.05,.98,'#e3e3de');
    }
    // Outer wall wherever there is no garage behind it
    if(y<=P.first-PIT.gap*1.5+ds||z>=P.last+PIT.gap*1.5-ds){solid.quad(p(a,o0,-.1),p(b,o1,-.1),p(b,o1,1.05),p(a,o0,1.05),i%2?'#b3141c':'#dcdcd6');solid.quad(p(a,o0,1.05),p(b,o1,1.05),p(b,o1+.5,1.05),p(a,o0+.5,1.05),'#b9bcbe');solid.quad(p(b,o1+.5,-1),p(a,o0+.5,-1),p(a,o0+.5,1.05),p(b,o1+.5,1.05),'#8d9093');
     fence.quad(p(a,o0+.26,1.05),p(b,o1+.26,1.05),p(b,o1+.26,3.6),p(a,o0+.26,3.6),'#fff',i,0,i+1,1)}
    continue;
   }
   const ad=Math.floor((i+(q<0?0:23))/46),has=(i+(q<0?0:23))%46<34;
   if(has)wall(ads[(ad*5+(q<0?0:2))%ads.length],a,b,q*14.98,0,1.05,'#fff',-q*.5,-i*.5*q);
   else wall(solid,a,b,q*14.98,-.1,1.05,i%8<4?'#dad9d3':K.wall);
   span(solid,a,b,q*14.98,q*15.5,1.05,1.05,'#b9bcbe');wall(solid,a,b,q*15.5,-.4,1.05,'#8d9093');
   if(i<150||i>N-100||i%130<82||K.fences){
    fence.quad(p(a,q*15.24,1.05),p(b,q*15.24,1.05),p(b,q*15.24,4.1),p(a,q*15.24,4.1),'#fff',i,0,i+1,1);
    if(i%3===0){const o=p(a,q*15.24,1),t=sample(a);solid.box(o,{x:t.tx,z:t.tz},0,{x:-t.tz,z:t.tx},.09,3.2,.09,'#6c727a')}
   }
   if(i%50===25&&room(a,q)){
    const t=sample(a),ax={x:t.tx,z:t.tz},az={x:-t.tz,z:t.tx};solid.box(p(a,q*19.5,-1),ax,0,az,.34,14,.34,'#7c828a');
    board(solid,a+.2,q*17.6,q*21.2,12.4,14.2,'#2a2f38');for(let l=0;l<5;l++)for(let k=0;k<2;k++)board(lamp,a-.02,q*(17.75+l*.7),q*(18.3+l*.7),12.5+k*.85,13.2+k*.85,'#fff');
   }
  }
 }
 // --- Gantries
 for(const start of [true,false]){
  const s=start?10:L*.51,t=new T.CanvasTexture(circuitBoard(track,start));t.colorSpace=T.SRGBColorSpace;t.anisotropy=8;
  const sp=new Batch(std({map:t,alphaTest:.4,roughness:.5}),{cast:true});sp.at=0;for(const o of everything)o.at=Math.floor(s/ds/CH);
  board(sp,s,-15,15,4.96,8.71,'#fff');sp.finish(root);
  board(solid,s+1.3,-15,15,5.58,8.72,'#20242d');span(solid,s,s+1.3,-15,15,5.56,5.56,'#15181e');span(solid,s,s+1.3,-15,15,8.7,8.7,'#59606c');
  const f=sample(s),ax={x:f.tx,z:f.tz},az={x:-f.tz,z:f.tx};
  const onWall=start&&s>P.wallFrom+2&&s<P.wallTo-3;
  for(const q of [-1,1])for(const [u,v] of q>0&&onWall?[[0,10.52],[1.2,10.52],[0,10.78],[1.2,10.78]]:[[0,14.1],[1.2,14.1],[0,14.8],[1.2,14.8]]){const o=p(s+u,q*v,0);solid.box(o,ax,0,az,.12,5.7,.12,'#aab0b7');}
  for(const q of onWall?[-1]:[-1,1])for(let j=0;j<6;j++){board(solid,s,q*14.1,q*14.8,j*.95+.3,j*.95+.38,'#aab0b7')}
 }
 // --- Grandstands: real steps, rows of people, roof on steel
 const stands=[[-45,-1,97],[Math.round(N*.27),1,38],[Math.round(N*.58),-1,49],[Math.round(N*.8),1,34]];
 for(const [ix,q,count] of stands)for(let i=ix;i<ix+count;i++){
  const a=i*ds,b=a+ds;if(!room(a,q))continue;for(const o of everything)o.at=Math.floor(((i%N)+N)%N/CH);
  wall(solid,a,b,q*18,-2,2.4,'#5b6069');
  for(let r=0;r<12;r++){
   const d=18+r*.86,h=2.4+r*.62;span(solid,a,b,q*d,q*(d+.86),h,h,'#868a90');wall(solid,a,b,q*(d+.86),h,h+.62,r%4===3?K.seat:'#6d7178');
   const w=((i*7+r*31)%13)/13;crowd.quad(p(a,q*(d+.36),h),p(b,q*(d+.36),h),p(b,q*(d+.36),h+1.18),p(a,q*(d+.36),h+1.18),'#fff',w,0,w+.075,1);
  }
  span(solid,a,b,q*16.9,q*29.4,12.9,14.2,'#c9ccd0');span(solid,a,b,q*16.9,q*29.4,12.75,14.05,'#585d66');wall(solid,a,b,q*16.9,12.7,13.3,K.roof);
  wall(solid,a,b,q*28.4,-3,14,'#4c515a');
  if(((i%6)+6)%6===0){const f=sample(a),ax={x:f.tx,z:f.tz},az={x:-f.tz,z:f.tx};solid.box(p(a,q*27.6,0),ax,0,az,.3,14,.3,'#d2d5d8');for(let k=0;k<10;k++)solid.box(p(a,q*(17.4+k*1.1),12.35+k*.11),ax,0,az,.1,.22,1.1,'#d2d5d8')}
  if(i===ix||i===ix+count-1||!room(a-ds,q)||!room(b,q)){const s=i===ix||!room(a-ds,q)?a:b;solid.quad(p(s,q*18,-2),p(s,q*28.4,-2),p(s,q*28.4,9.9),p(s,q*18,2.4),'#5b6069')}
 }
 // --- Garages: one bay per box, offices above, cabinets and tyre sets inside
 const stacks=[];
 for(let n=-1;n<=PIT.slots;n++)for(let k=0;k<3;k++){
  const g=PIT.gap,mid=P.first+n*g,a=mid-g/2+k*g/3,b=a+g/3,end=n<0||n===PIT.slots;if(!room(a,1))continue;for(const o of everything)o.at=Math.floor(((a/ds+N)%N)/CH);
  wall(solid,a,b,21,-2,.04,'#c4c5c4');wall(solid,a,b,21,3.5,4.4,'#e2e2de');wall(ads[4],a,b,20.95,3.55,4.35,'#fff',-.33,-(n*3+k)*.33);
  if(end)wall(solid,a,b,21,.04,3.5,'#e2e2de');
  else{
   wall(solid,a,b,25,.04,3.5,'#2c3038');span(solid,a,b,21,25,.04,.04,'#8b8f94');span(solid,a,b,21,25,3.5,3.5,'#c9ccce');span(lamp,a+.5,b-.5,22.2,22.45,3.46,3.46,'#fff');span(lamp,a+.5,b-.5,24,24.25,3.46,3.46,'#fff');
   const f=sample(a),ax={x:f.tx,z:f.tz},az={x:-f.tz,z:f.tx};solid.box(p((a+b)/2,24.5,.04),ax,0,az,2.2,1.05,.8,['#a8202a','#20262f','#d7dadd'][(n+k)%3]);wall(lamp,(a+b)/2-.7,(a+b)/2+.7,24.96,1.6,2.35,'#4a7f96');
   if(k===0){wall(solid,a,a+.22,21,.04,3.5,'#f2f2ee');solid.quad(p(a,21,.04),p(a,25,.04),p(a,25,3.5),p(a,21,3.5),'#d5d7d6');for(const [u,v] of [[1.1,22.2],[1.1,23]])for(let h=0;h<4;h++)stacks.push([a+u,v,h*.27+.04])}
  }
  wall(glass,a,b,21.6,4.4,7.2,K.glass);wall(solid,a,a+.14,21.5,4.4,7.2,'#dcdcd8');span(solid,a,b,21,21.6,4.4,4.4,'#a9abab');
  wall(solid,a,b,20.5,7.2,8,'#ecece8');span(solid,a,b,20.5,30,8,8,'#8f9294');span(solid,a,b,20.5,21.6,7.2,7.2,'#c4c5c4');wall(solid,a,b,30,-3,8,'#b7b8b6');
 }
 // Boxes: painted bay, an arm with air lines and lights over the car, and a stand for the engineers on the pit wall
 for(let id=0;id<PIT.slots;id++){
  const s=P.box(id),c=PIT.box;for(const o of everything)o.at=Math.floor(((s/ds+N)%N)/CH);
  const bar=(s0,s1,d0,d1,col='#eeeeea')=>lines.quad(p(s0,d0,-.004),p(s0,d1,-.004),p(s1,d1,-.004),p(s1,d0,-.004),col);
  for(const u of [-3.1,3.1])bar(s+u-.07,s+u+.07,c-1.55,c+1.55);for(const v of [-1.55,1.55])for(const [u,w] of [[-3.1,-1.9],[1.9,3.1]])bar(s+u,s+w,c+v-.07,c+v+.07);
  bar(s+1.55,s+1.67,c-1.25,c-.55,'#f3b51c');bar(s+1.55,s+1.67,c+.55,c+1.25,'#f3b51c');
  if(!room(s,1))continue;
  const f=sample(s),ax={x:f.tx,z:f.tz},az={x:-f.tz,z:f.tx};
  for(const u of [-1.55,1.75]){solid.box(p(s+u,18.1,3.02),ax,0,az,.16,.14,5.8,'#dfe2e5');solid.box(p(s+u,15.75,2.86),ax,0,az,.24,.16,.9,'#2b2f36');lamp.quad(p(s+u-.08,15.4,2.855),p(s+u+.08,15.4,2.855),p(s+u+.08,16.1,2.855),p(s+u-.08,16.1,2.855),'#fff')}
  if(id%2===0){
   solid.box(p(s,11.18,0),ax,0,az,2.7,.95,.5,'#23272e');solid.box(p(s,11.05,2.3),ax,0,az,3,.1,.95,'#eceeef');for(const u of [-1.35,1.35])solid.box(p(s+u,10.95,.9),ax,0,az,.07,1.42,.07,'#aab0b7');
   for(const u of [-.9,0,.9])wall(lamp,s+u-.34,s+u+.34,11,1.25,1.72,'#3f8aa6');
  }
 }
 for(const s of [P.first-PIT.gap*1.5,P.last+PIT.gap*1.5]){if(!room(s,1))continue;solid.at=Math.floor((s/ds+N)%N/CH);solid.quad(p(s,21,-2),p(s,30,-2),p(s,30,8),p(s,21,8),'#c4c5c4')}
 // The 80 signs where the speed limit starts and ends
 {const mk=new Batch(std({roughness:.5,map:texture(128,128,(c,w,h)=>{c.clearRect(0,0,w,h);c.fillStyle='#fff';c.beginPath();c.arc(64,64,60,0,TAU);c.fill();c.strokeStyle='#d2141f';c.lineWidth=13;c.beginPath();c.arc(64,64,52,0,TAU);c.stroke();c.fillStyle='#111';c.font='900 58px Barlow,Arial';c.textAlign='center';c.textBaseline='middle';c.fillText('80',64,68)},false),alphaTest:.4}),{cast:true});
  const s=P.wallFrom+1,f=sample(s);mk.at=solid.at=Math.floor((s/ds+N)%N/CH);for(const d of [11.6,P.outer(s)-1.3]){solid.box(p(s+.06,d+.45,0),{x:f.tx,z:f.tz},0,{x:-f.tz,z:f.tx},.07,1.9,.07,'#aab0b7');board(mk,s,d,d+.9,1.6,2.5,'#fff')}mk.finish(root);
  for(const z of [P.wallFrom+2,P.wallTo-1]){lines.at=Math.floor((z/ds+N)%N/CH);for(let d=11.4;d<Math.min(20,P.outer(z)-.6);d+=1)lines.quad(p(z,d,-.004),p(z,d+.55,-.004),p(z+.4,d+.55,-.004),p(z+.4,d,-.004),'#f4f4f0')}}
 // --- Feather flags on the way to the first corner, and by the stands
 for(const [from,to,q] of [[58,92,1],[Math.round(N*.27)-10,Math.round(N*.27)-2,1],[Math.round(N*.58)-10,Math.round(N*.58)-2,-1]])for(let i=from;i<to;i+=4){
  const s=i*ds;if(!room(s,q))continue;for(const o of everything)o.at=Math.floor(((i%N)+N)%N/CH);const f=sample(s),ax={x:f.tx,z:f.tz},az={x:-f.tz,z:f.tx},c=['#f26a16','#0f7f8c','#f2efe6'][(i>>2)%3];
  solid.box(p(s,q*17.2,0),ax,0,az,.07,4.7,.07,'#d5d9dc');let w0=.2;
  for(let j=0;j<7;j++){const w1=[.75,.98,1.06,1.06,1.02,.82,.12][j],h=1.1+j*.52,sway=k=>.06*Math.sin(i+k*.9);solid.quad(p(s+sway(j),q*17.24,h),p(s+sway(j)*2,q*(17.24+w0),h),p(s+sway(j+1)*2,q*(17.24+w1),h+.52),p(s+sway(j+1),q*17.24,h+.52),j===3?'#ffffff':c);w0=w1}
 }
 // --- Hot-air balloons, far off, only by day
 if(!K.night){
  const prof=[[.02,0],[.16,.02],[.2,.12],[.62,.55],[.9,1],[1,1.38],[.93,1.76],[.7,2.06],[.36,2.24],[.001,2.3]].map(v=>new T.Vector2(...v)),g=new T.LatheGeometry(prof,24),n=g.attributes.position.count,col=[],inks=['#f26a16','#f3ead8','#0f7f8c'].map(x=>new T.Color(x));
  for(let i=0;i<n;i++){const k=inks[Math.floor(i/prof.length/2)%3];col.push(k.r,k.g,k.b)}g.setAttribute('color',new T.Float32BufferAttribute(col,3));
  const im=new T.InstancedMesh(g,std({vertexColors:true,roughness:.7}),4),o=new T.Object3D(),mid=[(land.box.x0+land.box.x1)/2,(land.box.z0+land.box.z1)/2],f0=at(0),dir=Math.atan2(f0.tz,f0.tx);
  for(let i=0;i<4;i++){const a=dir+[-.32,.42,1.9,3.6][i],r=[430,560,520,480][i];o.position.set(at(0).x+Math.cos(a)*r,75+i*24,at(0).z+Math.sin(a)*r);o.scale.setScalar(12+i%2*4);o.rotation.y=i;o.updateMatrix();im.setMatrixAt(i,o.matrix)}
  im.frustumCulled=false;detail.add(im);
 }
 // --- Brake markers and tyre walls at the corners
 for(let j=1;j<=3;j++){
  const mk=new Batch(std({roughness:.5,map:texture(256,256,(c,w,h)=>{c.fillStyle='#f4f4ef';c.fillRect(0,0,w,h);c.fillStyle='#15181d';c.font='900 130px Barlow,Arial';c.textAlign='center';c.textBaseline='middle';c.fillText(j*50,w/2,h/2+8)},false)}),{cast:true});
  let last=-300;
  for(let i=0;i<N;i++){
   if(Math.abs(at(i).k)<.008||Math.abs(at(i-1).k)>=.008||i-last<44)continue;last=i;
   const s=i*ds-j*50,e=at(i).k<0?11.4:-11.4;mk.at=solid.at=Math.floor((s/ds+N)%N/CH);
   mk.quad(p(s,e+(e>0?-.62:-.62),.45),p(s,e+.62,.45),p(s,e+.62,1.69),p(s,e-.62,1.69),'#fff');const f=sample(s);solid.box(p(s+.05,e,-.05),{x:f.tx,z:f.tz},0,{x:-f.tz,z:f.tx},.08,.5,.08,'#22262c');
  }
  mk.finish(root);
 }
 const tyres=[];
 for(const t of corners(track)){
  const q=t.k<0?1:-1;
  for(let s=t.s-26;s<t.s+44;s+=.68)if(!inPit(Math.floor(s/ds),q)&&!inPit(Math.ceil(s/ds)+1,q))for(let r=0;r<2;r++)for(let h=0;h<3;h++){const v=p(s+(r?.34:0),q*(14.62-r*.62),h*.27);tyres.push({x:v.x,y:v.y,z:v.z,s:1,c:h===2?(Math.floor(s/5.4)%2?'#b3141c':'#dcdcd6'):'#17181b'})}
 }
 {
  const g=new T.LatheGeometry([[.16,.02],[.3,0],[.34,.05],[.34,.22],[.3,.27],[.16,.25],[.16,.02]].map(v=>new T.Vector2(...v)),10);
  for(const [s,d,h] of stacks){const v=sample(s,d);tyres.push({x:v.x,y:v.y+h,z:v.z,s:1,c:'#17181b'})}
  scatter(detail,g,std({roughness:.85}),tyres,70,{reach:170,small:true});
 }
 for(const b of everything)b.finish(root);
 // --- Trees
 const taken=(x,z)=>stands.some(([ix,q,n])=>{for(let i=ix-6;i<ix+n+6;i+=5){const v=sample(i*ds,q*24);if((v.x-x)**2+(v.z-z)**2<170)return true}return false})||[...Array(Math.ceil((P.out-P.from+20)/9))].some((_,i)=>{const v=sample(P.from-4+i*9,24);return (v.x-x)**2+(v.z-z)**2<230});
 const kinds=K.plants,forms=[],places=[];
 kinds.forEach((k,j)=>{forms.push(grow(k,1301+j*97+id));places.push([])});
 seed=9000+id;const spots=[];
 const add=(x,z,j,s)=>{const inf=land.probe(x,z);if(inf[0]<21.5||taken(x,z))return;const y=land.height(x,z,inf);if(y<land.level+.6)return;if(spots.some(([a,b])=>(a-x)**2+(b-z)**2<13))return;spots.push([x,z]);const g=.82+rand()*.36;places[j].push({x,y,z,s,r:rand()*TAU,w:.9+rand()*.25,c:new T.Color(g,g*(.95+rand()*.1),g*.92)})};
 const step=K.every*(light?2:1);
 for(let i=0;i<N;i+=step)for(const q of [-1,1]){
  const tries=dry||light?1:1+(rand()<.6);
  for(let k=0;k<tries;k++){const d=q*(22+rand()**1.6*58),v=sample(i*ds+rand()*8,d);const grove=noise(v.x*.02,v.z*.02);if(!dry&&grove<K.grove)continue;
   const j=Math.min(kinds.length-1,grove*kinds.length*.55+rand()*kinds.length*.6|0);add(v.x,v.z,j,({round:1.15,cypress:1.05,pine:1.15,blossom:1.1,palm:1.05})[kinds[j]]*(.75+rand()*.6))}
 }
 for(let k=0;k<K.wild*(light?.35:1);k++){const x=mix(land.box.x0-120,land.box.x1+200,rand()),z=mix(land.box.z0-200,land.box.z1+200,rand());if(noise(x*.012+4,z*.012)<.45)continue;add(x,z,rand()*kinds.length|0,1.2+rand()*.8)}
 const bark=std({color:K.bark,roughness:.95,side:T.FrontSide}),leaves={};
 kinds.forEach((k,j)=>{
  const t={round:0,blossom:1,pine:2,cypress:2,palm:3}[k],m=leaves[k]||=leafMaterial(leafTexture(t),k==='blossom'?'1.15,.95,.98':k==='palm'?'.7,.72,.3':'.68,.74,.26',k==='palm'?.035:k==='cypress'?.008:.022,K.night?.012:.075);
  if(k==='cypress')m.color.set('#a9b88c');
  scatter(detail,forms[j].wood,bark,places[j],150,{cast:true,reach:330,small:true});scatter(detail,forms[j].leaf,m,places[j],150,{cast:true,reach:900});
 });
 // --- Grass and wild flowers beside the road
 {
  const blades=texture(256,128,(c,w,h)=>{c.clearRect(0,0,w,h);seed=33;for(let i=0;i<150;i++){const x=rand()*w,l=46+rand()*74,b=(rand()-.5)*30;c.strokeStyle=K.grass[rand()*K.grass.length|0];c.lineWidth=2+rand()*2.4;c.beginPath();c.moveTo(x,h);c.quadraticCurveTo(x+b*.2,h-l*.6,x+b,h-l);c.stroke()}},false);
  const g=cards([0,1.05,2.1].map(a=>[[0,.17,0],[Math.cos(a)*.34,0,Math.sin(a)*.34],[0,.2,0],[0,1,0]])),tufts=[];
  for(let s=0;s<L;s+=dry?1.2:light?.62:.3)for(const q of [-1,1]){
   if(dry&&rand()<.5)continue;const d=q*(14.6-rand()**1.5*4.4);if(inPit(Math.floor(s/ds),q)){rand();continue}const v=sample(s+rand()*.5,d),k=noise(v.x*.13,v.z*.13);if(k<.16)continue;
   const f=K.tuft+.12+rand()*.2;tufts.push({x:v.x,y:v.y-.05,z:v.z,s:.2+k*.34,r:rand()*TAU,c:new T.Color(f,f,f*.9)});
  }
  scatter(detail,g,leafMaterial(blades,'.55,.6,.2',.1,K.night?.02:.2),tufts,46,{reach:95,small:true});
 }
 // --- Buildings in the landscape: houses with tiled roofs, city towers with lit windows, or a mix of both
 const block=(tall,want)=>{
  const night=K.night,sites=[],win=texture(128,256,(c,w,h)=>{
   seed=12;c.fillStyle='#e6dcc8';c.fillRect(0,0,w,h);
   if(tall){const g=c.createLinearGradient(0,0,0,h);g.addColorStop(0,night?'#1c2438':'#5f6f8c');g.addColorStop(1,night?'#10141f':'#2c3448');c.fillStyle=g;c.fillRect(0,0,w,h);for(let x=0;x<w;x+=16){c.fillStyle=night?'#2a3040':'#a6a3a4';c.fillRect(x,0,2,h)}for(let y=0;y<h;y+=7){c.fillStyle='#1b2130';c.fillRect(0,y,w,1.6)}for(let y=2;y<h;y+=7)for(let x=2;x<w;x+=16)if(rand()>(night?.68:.93)){c.fillStyle=rand()>.4?'#ffd391':rand()>.3?'#dfe8ff':'#7fd4ff';c.fillRect(x,y,14,4)}}
   else for(let y=22;y<h;y+=78)for(let x=14;x<w;x+=38){c.fillStyle=night&&rand()>.4?'#ffd391':'#3b3f45';c.fillRect(x,y,18,34);c.fillStyle='#6f5a42';c.fillRect(x-5,y,4,34);c.fillRect(x+19,y,4,34)}
  });
  const near=tall?K.count>120?44:62:44,city=K.homes==='mixed'||K.count>120;
  for(let k=0;k<6000&&sites.length<want;k++){
   let x,z;
   if(city&&rand()<.75){const v=sample(rand()*L,(rand()<.5?-1:1)*(near+rand()**1.5*150));x=v.x;z=v.z}
   else{x=mix(land.box.x0-60,land.box.x1+260,rand());z=mix(land.box.z0-260,land.box.z1+260,rand())}
   const inf=land.probe(x,z);if(inf[0]<near||taken(x,z))continue;
   const y=land.height(x,z,inf);if(y<land.level+1.5||!tall&&!city&&noise(x*.009+20,z*.009)<.52||sites.some(o=>(o.x-x)**2+(o.z-z)**2<(tall?620:190)))continue;
   const w=tall?11+rand()*9:7+rand()*(city?8:5),h=tall?(city?14:26)+rand()**2*(K.count>120?120:90):city?6+rand()*9:5+rand()*4;sites.push({x,y:y-2,z,w,h:h+2,d:w*(.7+rand()*.5),r:city?Math.round(rand()*4)*PI/2+.3:rand()*TAU});
  }
  if(!sites.length)return;
  const geo=new T.BoxGeometry(1,1,1);geo.translate(0,.5,0);
  const bm=tall||night?std({map:win,roughness:.4,metalness:tall?.25:0,emissive:'#ffc27a',emissiveMap:win,emissiveIntensity:night?1.5:.5}):std({map:win,roughness:.9});
  const im=new T.InstancedMesh(geo,bm,sites.length),o=new T.Object3D(),c=new T.Color(),set=[im];
  let rm;if(!tall){const roof=new T.BufferGeometry();{const a=[-.56,0,-.56],b=[.56,0,-.56],c=[.56,0,.56],d=[-.56,0,.56],e=[-.36,.42,0],f=[.36,.42,0],tri=[d,c,f,d,f,e,b,a,e,b,e,f,a,d,e,c,b,f].flat();roof.setAttribute('position',new T.Float32BufferAttribute(tri,3));roof.computeVertexNormals()}
   rm=new T.InstancedMesh(roof,std({color:K.tiles,roughness:.9}),sites.length);set.push(rm)}
  sites.forEach((s,i)=>{o.position.set(s.x,s.y,s.z);o.rotation.set(0,s.r,0);o.scale.set(s.w,s.h,s.d);o.updateMatrix();im.setMatrixAt(i,o.matrix);im.setColorAt(i,c.setHSL(tall?.62:.06+rand()*.07,tall?.12:.25,.62+rand()*.25));if(rm){o.position.y=s.y+s.h;o.scale.set(s.w,s.w*.75,s.d);o.updateMatrix();rm.setMatrixAt(i,o.matrix)}});
  for(const m of set){m.castShadow=m.receiveShadow=true;m.computeBoundingSphere();detail.add(m)}
 };
 const many=Math.round(K.count*(light?.55:1));
 if(K.homes==='tower')block(true,many);else if(K.homes==='villa')block(false,many);else{block(false,many*.75|0);block(true,many*.25|0)}
 return {root,detail,land};
}
