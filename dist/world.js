import {circuitBoard} from './gantry.js';
import * as T from './lib/three.js';
import {formula} from './formula.js';
import {clamp,mix,mod,colours} from './simulation.js';

let seed=2026;
function rand(){seed=(seed*16807)%2147483647;return seed/2147483647}
const PI=Math.PI,TAU=PI*2;
const V=(...args)=>new T.Vector3(...args);
function texture(w,h,paint){
 const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
 const c=canvas.getContext('2d');paint(c,w,h);
 const t=new T.CanvasTexture(canvas);t.colorSpace=T.SRGBColorSpace;t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=4;
 return t;
}
function material(col,props={}){return new T.MeshBasicMaterial({color:col,side:T.DoubleSide,...props})}
function mesh(g,mat,parent,x=0,y=0,z=0){
 let m=new T.Mesh(g,mat);m.position.set(x,y,z);parent.add(m);return m;
}
function label(str,bg,fg='#fff',scale=1){
 return texture(512,96,(c,w,h)=>{
   c.fillStyle=bg;c.fillRect(0,0,w,h);c.translate(w/2,h/2);c.transform(1.12,0,-.14,1,0,0);
   c.textAlign='center';c.textBaseline='middle';c.font='900 '+Math.min(74,670/str.length)*scale+'px Arial';c.fillStyle=fg;c.fillText(str,0,3,415);
 });
}
function dispose(root){
 const objs=new Set();
 root.traverse(m=>{if(m.geometry)objs.add(m.geometry);if(m.material){objs.add(m.material);if(m.material.map)objs.add(m.material.map);if(m.material.envMap)objs.add(m.material.envMap)}});
 objs.forEach(v=>v.dispose());
}
// Bake the small static components of each car into a handful of draw calls.
function bake(parent){
 const buckets=new Map();
 for(const m of parent.children.slice()){
  if(!m.isMesh||m.userData.moving)continue;
  if(!buckets.has(m.material))buckets.set(m.material,[]);
  buckets.get(m.material).push(m);
 }
 for(const [mat,list] of buckets){
   if(list.length<2)continue;
   const pos=[],uv=[],norm=[];
   for(let m of list){
     m.updateMatrix();
     let g=m.geometry.index?m.geometry.toNonIndexed():m.geometry.clone();g.applyMatrix4(m.matrix);
     pos.push(...g.attributes.position.array);norm.push(...g.attributes.normal.array);
     if(g.attributes.uv)uv.push(...g.attributes.uv.array);else for(let j=0;j<g.attributes.position.count;j++)uv.push(0,0);
     parent.remove(m);m.geometry.dispose();g.dispose();
   }
   let geo=new T.BufferGeometry();
   geo.setAttribute('normal',new T.Float32BufferAttribute(norm,3));
   geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
   geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));mesh(geo,mat,parent);
 }
}
export function vehicle(car,ghost=false){return formula(car,bake,ghost)}
function lights(scene,id){
 scene.add(new T.HemisphereLight(0xf5f8ff,0xb9b4c7,id===2?1.45:1.7));
 const l=new T.DirectionalLight([0xffe0c3,0xfff5eb,0xffb999][id],2.35);l.position.set(180,280,-230);scene.add(l);
 const fill=new T.DirectionalLight(0xbcd7ff,1.1);fill.position.set(-160,100,120);scene.add(fill);
}
function skyTexture(id){
 const themes=[
 ['#3878ab','#a3cbe3','#ffd9ae','#fdb17d','#ad8794'],
 ['#2870c4','#74b5e7','#c9e5fc','#dbe8fe','#7794c8'],
 ['#141c48','#5b559a','#d37897','#ffb480','#95758f']
 ];
 return texture(2048,768,(c,w,h)=>{
   const grad=c.createLinearGradient(0,0,0,h*.61);themes[id].forEach((v,i)=>grad.addColorStop([0,.57,.75,.81,1][i],v));
   c.fillStyle=grad;c.fillRect(0,0,w,h);
   for(let j=0;j<145;j++){
     const x=rand()*w,y=130+rand()*217;
     for(let k=0;k<10;k++){
       c.fillStyle=id===2?'#ffdec411':'#ffffff1c';c.beginPath();c.ellipse(x+rand()*120,y+rand()*7,rand()*70,1+rand()*7,0,0,TAU);c.fill();
     }
   }
   const x=w*.78,y=id===1?248:325;
   let glow=c.createRadialGradient(x,y,2,x,y,185);
   glow.addColorStop(0,'#ffffff');glow.addColorStop(.05,'#fff5bcef');glow.addColorStop(.22,'#fff5bd64');glow.addColorStop(1,'#ffd29b00');
   c.fillStyle=glow;c.fillRect(x-190,y-190,380,380);
   c.fillStyle='#fffdeb';c.beginPath();c.arc(x,y,10,0,TAU);c.fill();
   for(let layer=0;layer<4;layer++){
    c.beginPath();c.moveTo(0,h);
    for(let i=0;i<=w;i+=2){
     let a=i/w*TAU;
     let ridge=11*Math.sin(8*a+layer)+6*Math.cos(17*a-layer*2)+3*Math.sin(36*a)+6*rand();
     let q=id===2?368+layer*7-ridge*.48:334+layer*16-ridge-18*Math.sin(a*4+layer)-9*Math.sin(2*a);
     c.lineTo(i,q);
    }
    c.lineTo(w,h);c.fillStyle=[['#b99894','#947e82','#635e6b','#414657'],['#98b4ca','#7c9aba','#667d98','#516779'],['#c98992','#986b85','#6d5b79','#514b68']][id][layer];c.fill();
   }
 });
}
function roadTexture(id){
 return texture(1024,1024,(c,w,h)=>{
  let pix=c.createImageData(w,h);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    let i=(y*w+x)*4;
    let tone=(id===2?56:76)+rand()*26-13+Math.sin(y*.032+x*.015)*2+Math.cos(.33*x)*1.65;
    for(let v of [233,341,681,788])tone-=12*Math.exp(-(((x-v)/45)**2));
    pix.data[i]=tone-4;pix.data[i+1]=tone-3;pix.data[i+2]=tone+1;pix.data[i+3]=255;
  }
  c.putImageData(pix,0,0);
  for(let j=0;j<410;j++){
   let x=rand()*w,y=rand()*h;c.fillStyle=rand()>.3?'#16161a29':'#cccccc22';c.fillRect(x,y,rand()*2,rand()*34);
  }
  for(let i=0;i<6;i++){
   c.lineWidth=rand()*8+2;c.strokeStyle='#13131c29';c.beginPath();const x=rand()*w;c.moveTo(x,0);c.quadraticCurveTo(x+rand()*130,500,x+rand()*180,h);c.stroke();
  }
 });
}
// Batched strips for track, scenery and curb paint, with independent UVs per segment.
class Batch {
 constructor(scene,mat){this.scene=scene;this.m=mat;this.p=[];this.u=[];this.c=[]}
 quad(a,b,c,d,col='#fff',u0=0,v0=0,u1=1,v1=1){
   const ink=new T.Color(col);
   for(let p of [a,b,c,a,c,d]){
     this.p.push(p.x,p.y,p.z);this.c.push(ink.r,ink.g,ink.b);
   }
   this.u.push(u0,v0,u1,v0,u1,v1,u0,v0,u1,v1,u0,v1);
 }
 finish(){
   let g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(this.p,3));g.setAttribute('uv',new T.Float32BufferAttribute(this.u,2));g.setAttribute('color',new T.Float32BufferAttribute(this.c,3));
   this.m.vertexColors=true;return mesh(g,this.m,this.scene);
 }
}
function crowdTexture(id){
 return texture(1024,256,(c,w,h)=>{
   c.fillStyle='#202631';c.fillRect(0,0,w,h);
   let sw=['#dadada','#d8413c','#b6c3d4','#cc2d30','#191d2b','#1272c1','#f6bf62','#4c4d5c'];
   for(let j=0;j<14;j++){for(let i=0;i<125;i++){
     if(i%36>32)continue;
     let x=i*8.22,y=17*j+rand()*4;c.fillStyle=sw[Math.floor(rand()*sw.length)];c.fillRect(x,y+6,7,10);
     c.fillStyle=rand()>.35?'#b0826d':'#30282c';c.fillRect(x+1,y+1,5,5);
   }}
   c.fillStyle=id===2?'#0c123b60':'#0c142738';c.fillRect(0,0,w,h);
 });
}
function terrain(scene,track){
 const {id,N,at,ds,sample}=track;
 seed=468+id;
 const skyMap=skyTexture(id),skydome=mesh(new T.SphereGeometry(840,64,36),material('#fff',{map:skyMap,side:T.BackSide,fog:false,depthWrite:false}),scene);
 skydome.scale.x=-1;skydome.renderOrder=-3;
 if(id!==2){
   const pano=new T.TextureLoader().load('mountains.webp',t=>{ridge.visible=true});
   pano.wrapS=T.MirroredRepeatWrapping;pano.repeat.x=2;pano.colorSpace=T.SRGBColorSpace;
   const ridge=mesh(new T.CylinderGeometry(490,490,588,128,1,true),material(id===0?'#ffeddb':'#e2f4ff',{map:pano,side:T.BackSide,fog:false,depthWrite:false}),skydome,0,156,0);
   ridge.rotation.y=-.35;ridge.visible=false;ridge.renderOrder=-2;
 }
 const grassCol=['#739546','#60934b','#b17970'][id];
 const ground=mesh(new T.PlaneGeometry(3400,3400),material(grassCol),scene,0,-24,0);ground.rotation.x=-PI/2;
 const solid=new Batch(scene,material('#fff')),asphalt=new Batch(scene,material('#fff',{map:roadTexture(id)}));
 const grass=new Batch(scene,material('#fff',{map:texture(256,256,(c,w,h)=>{
 c.fillStyle='#eff2ee';c.fillRect(0,0,w,h);for(let j=0;j<14000;j++){c.fillStyle='#12351130';c.fillRect(rand()*w,rand()*h,1+rand()*2,rand()*6)}
 })}));
 const fence=new Batch(scene,material('#fff',{alphaTest:.32,map:texture(128,128,(c,w,h)=>{
   c.strokeStyle='#414b54aa';c.lineWidth=1;
   for(let j=-128;j<256;j+=12){c.beginPath();c.moveTo(j,0);c.lineTo(j+128,128);c.moveTo(j+128,0);c.lineTo(j,128);c.stroke()}
   c.fillStyle='#374151';c.fillRect(0,0,5,h);c.fillRect(0,2,w,4);c.fillRect(0,120,w,3);
 })}));
 const logos=[['APEX   GP','#e71d30'],['VELOCITY','#141b2c'],['N O V A','#143d82'],['APEX   GP','#11131c']].map(([a,b])=>new Batch(scene,material('#fff',{map:label(a,b)})));
 const crowd=new Batch(scene,material('#fff',{map:crowdTexture(id)}));
 const check=new Batch(scene,material('#fff',{map:texture(512,64,c=>{
  for(let x=0;x<32;x++)for(let y=0;y<4;y++){c.fillStyle=(x+y)%2?'#eee':'#181922';c.fillRect(x*16,y*16,16,16)}
 })}));
 const p=(s,d,h=0)=>{let v=sample(s,d);v.y+=h;return v};
 const span=(batch,a,b,d,e,h,k,col,us=1,vs=1,v0=0)=>batch.quad(p(a,d,h),p(a,e,k),p(b,e,k),p(b,d,h),col,0,v0,us,vs+v0);
 const wall=(batch,a,b,d,h,k,col,repeat=1,offset=0)=>batch.quad(p(a,d,h),p(b,d,h),p(b,d,k),p(a,d,k),col,offset,0,offset+repeat,1);
 const sign=(batch,s,a,b,h,k,col,rep=1)=>batch.quad(p(s,a,h),p(s,b,h),p(s,b,k),p(s,a,k),col,0,0,rep,1);
 for(let i=0;i<N;i++){
   const a=i*ds,b=(i+1)*ds;
   const shade=id===2?'#b7bad6':'#ffffff';
   span(asphalt,a,b,-8.12,8.12,0,0,shade,1,1/6,i/6);
   for(let q of [-1,1]){
    let curve=Math.abs(at(i).k)>.002;
    span(solid,a,b,q*7.77,q*8.04,.012,.012,'#f8f6ed');
    span(solid,a,b,q*8.04,q*9.3,.01,.024,curve?(i%2?'#f43737':'#f0f1ef'):q<0?'#168c78':'#627179');
    span(solid,a,b,q*9.3,q*9.48,.018,.018,'#fff');
    span(grass,a,b,q*9.48,q*17,0,-.016,grassCol,1,.4,i*.4);
    span(grass,a,b,q*17,q*65,-.016,-5,grassCol,3,1/4,i/4);
    span(solid,a,b,q*65,q*69,-5,-30,grassCol);
    const banner=(i%64)<40;
    wall(banner?logos[Math.floor(i/64)%4]:solid,a,b,q*14.98,0,1.14,banner?'#fff':(i%8<4?'#f2f1ed':'#cb2431'),-q*.5,-i*.5*q);
    span(solid,a,b,q*14.97,q*15.55,1.14,1.14,'#dbdfe1');
    if(i<130||i>N-90||i%150<85||id===2)wall(fence,a,b,q*15.24,1.14,4.35,'#fff');
    if(i%60===0){
     wall(solid,a,a+.17,q*15.56,1,10,'#36394a');
     sign(solid,a,15.46*q,15.68*q,0,10,'#323a46');
     sign(solid,a,12.55*q,16.25*q,9,10.25,'#2c3243');
     for(let l=0;l<6;l++)sign(solid,a-.025,q*(12.7+l*.59),q*(13.21+l*.59),9.2,10.12,'#fff4d5');
    }
   }
 }
 for(const start of [true,false]){
   const s=start?10:track.L*.51;
   const board=new T.CanvasTexture(circuitBoard(track,start));board.colorSpace=T.SRGBColorSpace;board.anisotropy=4;
   const sponsor=new Batch(scene,material('#fff',{map:board,alphaTest:.4}));
   sign(sponsor,s,-15,15,4.96,8.71,'#fff');sponsor.finish();
   sign(solid,s+1.28,-15,15,5.58,8.72,'#222637');
   span(solid,s,s+1.28,-15,15,5.565,5.565,'#161920');
   span(solid,s,s+1.28,-15,15,8.695,8.695,'#59606c');
   for(let q of [-1,1]){
     sign(solid,s,14.05*q,14.91*q,0,5.6,'#30313b');
     wall(solid,s,s+1.28,q*14.04,0,5.62,'#171d27');
     sign(solid,s-.02,14.15*q,14.27*q,0,5.6,'#757d87');
     for(let j=1;j<=6;j++)sign(solid,s-.04,14.2*q,14.76*q,j*.73,j*.73+.082,'#82848a');
   }
 }
 span(check,-1,1,-7.76,7.76,.028,.028);
 for(let i=0;i<18;i++){
  let a=-8*i-.8,d=(i%2?-3:3);
  for(let q of [-1,1])span(solid,a-1,a,d+1.3*q,d+1.46*q,.028,.028,'#e7e4db');
  span(solid,a-.15,a,d-1.46,d+1.46,.028,.028,'#e7e4db');
 }
 for(let [ix,sgn,count] of [[-45,-1,97],[Math.round(N*.27),1,38],[Math.round(N*.58),-1,49],[Math.round(N*.8),1,34]]){
  for(let i=ix;i<ix+count;i++){
   let a=i*ds,b=a+ds;
   const q=sgn;
   wall(solid,a,b,q*18,0,2.8,'#313643');
   span(crowd,a,b,q*18,q*28,2.8,11,'#fff',1,1/13,i/13);
   span(solid,a,b,q*16.7,q*29,12.6,13.1,'#343a44');
   wall(solid,a,b,q*16.7,12.35,12.88,'#bcc1ca');
   wall(solid,a,b,q*16.67,12.26,12.36,'#fff4d1');
   if(i%6===0)wall(solid,a,a+.38,q*18.74,2.7,12.7,'#a4abb4');
  }
 }
 for(let i=-46;i<56;i++){
  let a=i*ds,b=a+ds;
  wall(solid,a,b,18,-1,9.8,'#b2adad');
  for(let j=0;j<3;j++)wall(solid,a+.14,b-.1,17.95,3.18*j+.47,3.18*j+2.65,j===0?'#292c3c':id===2&&i%2?'#ffcd94':'#465775');
  span(solid,a,b,15.95,19,9.76,9.76,'#393843');wall(solid,a,b,15.9,9.5,10,'#d5d7d8');
  wall(logos[3],a,b,17.78,2.8,3.68,'#fff',-.5,-i*.5);
 }
 for(let j=1;j<=3;j++){
  const mark=new Batch(scene,material('#fff',{map:label(String(j*50),'#f6f6f2','#1a1d23',1.2)}));
  let last=-300;
  for(let i=0;i<N;i++){
    if(Math.abs(at(i).k)<.008||Math.abs(at(i-1).k)>=.008||i-last<44)continue;
    last=i;const pos=i*ds-j*50,edge=at(i).k<0?11:-11;
    sign(mark,pos,edge-1.18,edge+1.18,.3,1.57,'#fff');
    sign(solid,pos+.01,edge-.08,edge+.08,0,1,'#151821');
  }
  mark.finish();
 }
 for(let batch of [solid,asphalt,grass,check,crowd,fence,...logos])batch.finish();
 scenery(scene,track);
 return skydome;
}
function scenery(scene,tr){
 const desert=tr.id===2;
 let types=desert?[new T.BoxGeometry(1,1,1)]:[new T.ConeGeometry(1,1,8),new T.DodecahedronGeometry(.77,0),new T.CylinderGeometry(.1,.13,.65,6)];
 const sets=types.map(()=>[]),hues=tr.id===0?['#244635','#486237','#526738','#2c4937']:['#1d5841','#426848','#548149','#e8a6b4'];
 for(let i=0;i<tr.N;i+=desert?7:2){
   if((i<65||i>tr.N-55))continue;
   for(let q of [-1,1]){
    const d=desert?65+rand()*92:22+rand()*50;
    const a=tr.at(i),x=a.x-a.tz*d*q,z=a.z+a.tx*d*q;
    if(tr.samples.some((b,k)=>k%3===0&&(b.x-x)**2+(b.z-z)**2<20**2))continue;
    if(desert){
      let h=12+rand()**2*120,w=10+rand()*17;
      sets[0].push([x,h/2-12,z,w,h,w,['#445074','#74759b','#525676'][i%3]]);
    }else{
     const h=6+rand()*12,w=1.7+rand()*4.8,j=rand()<.5?0:1;
     sets[j].push([x,a.y+h*.52,z,w,h*.76,w,hues[Math.floor(rand()*4)]]);
     sets[2].push([x,a.y,z,3,h,3,'#3c312d']);
    }
   }
 }
 types.forEach((geo,j)=>{
  const a=sets[j],map=desert?texture(128,256,c=>{
   c.fillStyle='#82869e';c.fillRect(0,0,128,256);
   for(let y=1;y<256;y+=6)for(let x=0;x<128;x+=7){c.fillStyle=rand()>.7?'#fff9c8':'#3e4155';c.fillRect(x,y,5,3)}
  }):null;
  const mesh=new T.InstancedMesh(geo,new T.MeshLambertMaterial({map}),a.length);
  let o=new T.Object3D();
  a.forEach(([x,y,z,w,h,d,col],i)=>{o.position.set(x,y,z);o.scale.set(w,h,d);o.rotation.y=rand();o.updateMatrix();mesh.setMatrixAt(i,o.matrix);mesh.setColorAt(i,new T.Color(col))});scene.add(mesh);
 });
}


// Replace a failed GPU renderer once. Both renderers implement prepare and draw.
export async function raceRenderer(renderer){
  if(renderer instanceof Renderer && renderer.fallback){
    const {CanvasRenderer,assetsReady}=await import('./software.js');
    await assetsReady;
    return new CanvasRenderer();
  }
  return renderer;
}

export class Renderer{
 constructor(){
   const canvas=document.createElement('canvas');
   const opts={powerPreference:'high-performance',antialias:true,alpha:true};
   const gl=canvas.getContext('webgl2',opts)||canvas.getContext('webgl',opts);
   if(!gl){this.fallback=true;return}
   try{this.r=new T.WebGLRenderer({canvas,context:gl,...opts})}catch{this.fallback=true;return}
   this.camera=new T.PerspectiveCamera(64,1,.085,950);this.factor=1;
 }
 clean(){
  if(this.fallback)return;
  if(this.scene)dispose(this.scene);
  this.scene=new T.Scene();
  this.cars=null;this.ghost=null;this.line=null;this.sky=null;this.car=null;this.race=null;
  this.r.setScissorTest(false);
  this.width=0;this.height=0;this.r.setPixelRatio(1);this.r.setClearColor(0x12151e,1);
 }
 size(width,height,quality=1){
   const factor=Math.min(devicePixelRatio,quality===2?1.65:1.25)*(quality===0?.7:quality===1?this.factor:1);
   const w=Math.ceil(width*factor),h=Math.ceil(height*factor);
   if(w===this.width&&h===this.height)return;
   this.width=w;this.height=h;this.r.setSize(w,h,false);
 }
 garage(el,c){
   this.clean();this.el=el;el.append(this.r.domElement);
   this.r.domElement.style.cssText='width:100%;height:100%;mask-image:radial-gradient(ellipse,#000 64%,transparent 77%)';
   lights(this.scene,1);this.car=vehicle(c);this.scene.add(this.car);this.r.setClearColor(0x11131b,0);
   this.camera.fov=32;
 }
 spin(angle){
   const {el,camera:cam,r}=this;this.size(el.clientWidth,el.clientHeight);
   cam.aspect=this.width/this.height;cam.updateProjectionMatrix();cam.position.set(0,2.9,Math.max(6.8,12.2/cam.aspect));cam.lookAt(0,.49,0);
   this.car.rotation.y=angle;this.car.updateWheels(.14,0);r.render(this.scene,cam);
 }
 prepare(el,race){
   this.clean();this.race=race;this.el=el;el.replaceChildren(this.r.domElement);this.r.domElement.style.cssText='';
   const {scene}=this;
   let id=race.track.id;this.sky=terrain(scene,race.track);
   scene.fog=new T.FogExp2([0xe0b89b,0xb8d3eb,0xab7889][id],id===2?.0036:.0049);
   lights(scene,id);
   this.cars=race.cars.map(c=>{let obj=vehicle(c);scene.add(obj);return obj});
   if(race.trial){this.ghost=vehicle({color:1,num:0},true);scene.add(this.ghost)}
   const line=new T.InstancedMesh(new T.PlaneGeometry(.5,2.3),material('#fff',{transparent:true,opacity:.64,depthWrite:false}),46);
   line.frustumCulled=false;this.line=line;scene.add(line);
   this.obj=new T.Object3D();
   this.r.setScissorTest(true);
 }
 place(obj,s,d,yaw){
   const p=this.race.track.sample(s,d);
   obj.position.set(p.x,p.y+.025,p.z);obj.rotation.set(Math.atan(p.dy),-p.angle-yaw,0,'YXZ');
 }
 draw(){
   const {scene,race,camera:cam,r,cars}=this,Tk=race.track;
   this.size(this.r.domElement.clientWidth||innerWidth,this.r.domElement.clientHeight||innerHeight,race.cfg.quality);
   const w=this.width,h=Math.ceil(this.height/race.players);
   race.cars.forEach((c,i)=>{
    const m=cars[i],q=race.view(c);this.place(m,q.s,q.d,q.yaw);m.updateWheels(c.steer,c.s);
    m.stop.material.color.set(c.brake>.1?0xff3020:c.boost?0x65fff0:0x831528);
   });
   if(race.trial){
    let p=race.ghostFrame();this.ghost.visible=!!p&&Math.abs(race.delta(p[0]-race.humans[0].s))>3;
    if(this.ghost.visible)this.place(this.ghost,...p);
   }
   for(let idx=0;idx<race.players;idx++){
     const c=race.humans[idx],q=race.view(c),d=q.d,z=q.s,v=c.v;
     const mode=c.back?3:c.cam;
     let chase=mode===0,field=chase?Math.max(48,62-6*(w/h-1.6)):69;
     cam.fov=clamp(field+(c.boost?6:0)+v*.05,41,89);
     cam.aspect=w/h;cam.updateProjectionMatrix();
     let distance=chase?(w/h<1?9.8:7.25):mode===1?-.385:mode===2?-2.37:2.65;
     let height=chase?2.86:mode===1?.936:mode===2?.68:1.16;
     const p=Tk.sample(z,d),ang=p.angle+q.yaw*(chase?.52:1);
     let shake=Math.abs(d)>7.8?Math.min(v*.0014,.085):.003;
     cam.position.set(p.x-distance*Math.sin(ang),p.y+height-distance*p.dy+shake*Math.sin(race.t*82),p.z+distance*Math.cos(ang));
     const look=Tk.sample(z+(c.back?-21:18),d);
     const aim=(chase?.28:.22),yaw=ang+(c.back?PI:0);
     const directionX=mix(Math.sin(yaw),look.tx*(c.back?-1:1),aim),directionZ=mix(-Math.cos(yaw),look.tz*(c.back?-1:1),aim);
     const pitch=(c.back?-p.dy:p.dy)-(chase?.178:mode===1?.095:.054);
     cam.lookAt(cam.position.x+directionX,cam.position.y+pitch,cam.position.z+directionZ);
     cam.rotateZ(clamp(p.k*v*v*.0011,-.042,.042));
     this.sky.position.copy(cam.position);
     for(let i=0;i<cars.length;i++){
       const gap=race.delta(race.cars[i].s-z);
       const own=race.cars[i]===c;cars[i].cockpit(own&&mode===1);
       cars[i].visible=!race.cars[i].gone&&(own?(mode===0||mode===1):(!race.cars[i].finish||race.t-race.cars[i].finish<=4)&&gap> (c.back?-460:-25)&&gap<(c.back?10:460));
     }
     if(race.cfg.line&&!c.back){
      const o=this.obj;
      for(let i=0;i<this.line.count;i++){
       let s=Math.floor(z/4)*4+4+i*4,q=Tk.near(s),a=Tk.sample(s,q.line);
       o.position.set(a.x,a.y+.065,a.z);o.rotation.set(-PI/2+Math.atan(a.dy),-a.angle,0,'YXZ');o.updateMatrix();
       this.line.setMatrixAt(i,o.matrix);
       this.line.setColorAt(i,new T.Color(v>q.limit+2?0xff2029:v>q.limit-7?0xffb922:0x30f7a1));
      }
      this.line.instanceMatrix.needsUpdate=this.line.instanceColor.needsUpdate=true;this.line.visible=true;
     }else this.line.visible=false;
     const y=idx===0?this.height-h:0;
     r.setViewport(0,y,w,h);r.setScissor(0,y,w,h);r.render(scene,cam);
   }
 }
}
