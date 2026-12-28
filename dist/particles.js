// Smoke, dust, spray and sparks drawn as lit volumes at half resolution, plus the ripple simulation for standing water.
import * as T from './lib/three.js';
import {U,on} from './fx.js';
import {FULL} from './sky.js';

const MAX=170;
export class Particles{
 constructor(sky){
  const g=this.g=new T.InstancedBufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,1,-1,0,1,1,0,-1,1,0],3));g.setIndex([0,1,2,0,2,3]);
  this.a=new T.InstancedBufferAttribute(new Float32Array(MAX*4),4);this.b=new T.InstancedBufferAttribute(new Float32Array(MAX*4),4);this.c=new T.InstancedBufferAttribute(new Float32Array(MAX*4),4);
  for(const x of [this.a,this.b,this.c])x.setUsage(T.DynamicDrawUsage);
  g.setAttribute('iA',this.a);g.setAttribute('iB',this.b);g.setAttribute('iC',this.c);g.instanceCount=0;
  this.uniforms={tDepth:{value:null},uRes:{value:new T.Vector2()},uInvP:{value:new T.Matrix4()},uNoise:U.uNoise,uTime:U.uTime,uSunV:{value:new T.Vector3()},uSun:{value:new T.Color(sky.sun).multiplyScalar(sky.power*.34)},uAmb:{value:new T.Color(sky.fog).multiplyScalar(.5*sky.ambient)}};
  this.mat=new T.ShaderMaterial({uniforms:this.uniforms,transparent:true,depthTest:false,depthWrite:false,blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneMinusSrcAlphaFactor,blendSrcAlpha:T.OneFactor,blendDstAlpha:T.OneMinusSrcAlphaFactor,
   vertexShader:`attribute vec4 iA,iB,iC;varying vec3 vC,vP;varying vec4 vB,vI;varying float vR;varying vec2 vQ;
   void main(){vec4 c=viewMatrix*vec4(iA.xyz,1.);vC=c.xyz;vB=iB;vI=iC;vR=iA.w;vQ=position.xy;vec3 p=c.xyz;
    if(iB.z>1.5){vec3 v=(viewMatrix*vec4(iC.xyz,0.)).xyz;vec2 d=normalize(v.xy+vec2(1e-4,0.));p.xy+=d*position.x*(.05+length(v)*.018)+vec2(-d.y,d.x)*position.y*iA.w;}
    else{float push=max(1.,1.+iA.w/max(.5,-c.z)*.35);p.xy+=position.xy*iA.w*push;}
    vP=p;gl_Position=projectionMatrix*vec4(p,1.);}`,
   fragmentShader:`varying vec3 vC,vP;varying vec4 vB,vI;varying float vR;varying vec2 vQ;uniform sampler2D tDepth,uNoise;uniform vec2 uRes;uniform mat4 uInvP;uniform vec3 uSunV,uSun,uAmb;uniform float uTime;
   float den(vec3 q){float r=length(q);if(r>1.)return 0.;vec3 w=q*(.12+.2*vR)+vec3(vB.w*3.1,vB.w*1.7-uTime*.05,vB.w);
    float n=texture2D(uNoise,w.xy+w.z*.71).r*.6+texture2D(uNoise,(w.zx-w.y*.53)*3.1).g*.5;return smoothstep(.5+.22*vB.x,.98,n+(1.-r)*.5)*(1.-r*r);}
   void main(){
    vec2 uv=gl_FragCoord.xy/uRes;vec4 h=uInvP*vec4(uv*2.-1.,texture2D(tDepth,uv).r*2.-1.,1.);float scene=-h.z/h.w;
    if(vB.z>1.5){if(-vP.z>scene+.05)discard;float a=(1.-abs(vQ.y))*smoothstep(-1.,.8,vQ.x)*(1.-vB.x);gl_FragColor=vec4(mix(vec3(9.,2.6,.5),vec3(14.,9.,4.),a)*a,0.);return;}
    vec3 d=normalize(vP);float b=dot(d,vC),q=b*b-dot(vC,vC)+vR*vR;if(q<=0.)discard;q=sqrt(q);
    float lim=scene/max(.05,-d.z),t0=max(b-q,.15),t1=min(b+q,lim);if(t1<=t0)discard;
    float soft=smoothstep(0.,.7,lim-t0),st=(t1-t0)/6.,j=fract(52.9829*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
    float T0=1.;vec3 L=vec3(0.);float ph=.62+1.5*pow(max(dot(d,uSunV),0.),5.);
    for(int i=0;i<6;i++){vec3 p=(d*(t0+st*(float(i)+j))-vC)/vR;float k=den(p)*vB.y;if(k<.004)continue;
     float s=den(p+uSunV*.42),beer=exp(-s*vB.y*vR*1.5),ex=exp(-k*st*2.2);
     L+=T0*(1.-ex)*vI.rgb*(uSun*beer*ph+uAmb*(.75+.35*p.y));T0*=ex;}
    float a=(1.-T0)*soft;if(a<.002)discard;gl_FragColor=vec4(L*soft,a);}`});
  this.mesh=new T.Mesh(g,this.mat);this.mesh.frustumCulled=false;this.scene=new T.Scene();this.scene.add(this.mesh);this.list=[];this.n=0;
 }
 puff(x,y,z,vx,vy,vz,o){if(this.list.length>=MAX){const i=this.list.findIndex(p=>p.age/p.life>.6);if(i<0)return;this.list.splice(i,1)}this.list.push({x,y,z,vx,vy,vz,age:0,seed:this.n=(this.n+.618)%7,...o})}
 update(dt){
  for(const p of this.list){
   p.age+=dt;const k=Math.exp(-dt*(p.drag??2.2));p.vx*=k;p.vz*=k;p.vy=p.spark?p.vy-9.8*dt:p.vy*k;p.x+=p.vx*dt;p.y+=p.vy*dt;p.z+=p.vz*dt;
   if(p.spark&&p.y<p.floor){p.y=p.floor;p.vy*=-.4}
  }
  this.list=this.list.filter(p=>p.age<p.life);
 }
 fill(cam){
  const e=cam.matrixWorldInverse.elements;
  for(const p of this.list)p.depth=e[2]*p.x+e[6]*p.y+e[10]*p.z;
  this.list.sort((a,b)=>a.depth-b.depth);
  this.list.forEach((p,i)=>{
   const t=p.age/p.life;
   this.a.setXYZW(i,p.x,p.y,p.z,p.spark?.014:p.size+(p.grow||0)*Math.sqrt(t));
   this.b.setXYZW(i,t,p.spark?1:p.dense*Math.min(1,t*9)*(1-t)**1.4,p.spark?2:0,p.seed);
   if(p.spark)this.c.setXYZW(i,p.vx,p.vy,p.vz,0);else this.c.setXYZW(i,p.r,p.g,p.b,0);
  });
  this.g.instanceCount=this.list.length;for(const x of [this.a,this.b,this.c])x.needsUpdate=true;
  this.uniforms.uSunV.value.copy(U.uSunDir.value).transformDirection(cam.matrixWorldInverse);this.uniforms.uInvP.value.copy(cam.projectionMatrixInverse);
 }
 dispose(){this.g.dispose();this.mat.dispose()}
}

// A 128 x 128 sheet of water that follows the car. Wheels press it down, and the wave equation does the rest.
export class Ripples{
 constructor(){
  const mk=()=>new T.WebGLRenderTarget(128,128,{type:T.HalfFloatType,depthBuffer:false,generateMipmaps:false,minFilter:T.LinearFilter,magFilter:T.LinearFilter});
  this.rt=[mk(),mk()];this.size=32;this.x=0;this.z=0;this.drops=Array.from({length:16},()=>new T.Vector4());this.n=0;this.fresh=true;this.acc=0;
  this.mat=new T.ShaderMaterial({depthTest:false,depthWrite:false,uniforms:{t:{value:null},uShift:{value:new T.Vector2()},uDrop:{value:this.drops},uOn:{value:1}},vertexShader:FULL,
   fragmentShader:`varying vec2 vUv;uniform sampler2D t;uniform vec2 uShift;uniform vec4 uDrop[16];uniform float uOn;
   float g(vec2 u){return (u.x<0.||u.y<0.||u.x>1.||u.y>1.)?0.:texture2D(t,u).r;}
   void main(){vec2 u=vUv+uShift;float e=1./128.;vec2 c=(u.x<0.||u.y<0.||u.x>1.||u.y>1.)?vec2(0.):texture2D(t,u).rg;
    float s=g(u+vec2(e,0.))+g(u-vec2(e,0.))+g(u+vec2(0.,e))+g(u-vec2(0.,e));float h=(s*.5-c.g)*.982;
    h=mix(h,s*.25,.04);
    for(int i=0;i<16;i++){vec4 d=uDrop[i];if(d.w!=0.){vec2 q=(vUv-d.xy)/d.z;h-=d.w*exp(-dot(q,q)*3.);}}
    gl_FragColor=vec4(clamp(h*uOn,-1.5,1.5),c.r*uOn,0.,1.);}`});
  this.quad=new T.Mesh(new T.PlaneGeometry(2,2),this.mat);this.quad.frustumCulled=false;this.scene=new T.Scene();this.scene.add(this.quad);this.cam=new T.Camera();
 }
 drop(x,z,r,power){if(this.n<16)this.drops[this.n++].set((x-this.x)/this.size+.5,(z-this.z)/this.size+.5,r/this.size,power)}
 follow(x,z){ // move in whole texels so the water itself never slides
  const s=this.size/128,nx=Math.round(x/s)*s,nz=Math.round(z/s)*s;this.sx=(this.sx||0)+(nx-this.x)/this.size;this.sz=(this.sz||0)+(nz-this.z)/this.size;this.x=nx;this.z=nz;
 }
 step(r,dt){
  this.acc=Math.min(.05,this.acc+dt);
  while(this.acc>=1/75){
   this.acc-=1/75;for(let i=this.n;i<16;i++)this.drops[i].w=0;this.n=0;
   const u=this.mat.uniforms;u.t.value=this.rt[0].texture;u.uShift.value.set(this.sx||0,this.sz||0);this.sx=this.sz=0;u.uOn.value=this.fresh?0:1;this.fresh=false;
   r.setRenderTarget(this.rt[1]);r.render(this.scene,this.cam);this.rt.reverse();
  }
  U.uRipple.value=this.rt[0].texture;U.uRippleAt.value.set(this.x+(this.sx||0)*-this.size,this.z+(this.sz||0)*-this.size,this.size,1/128);
 }
 dispose(){this.rt.forEach(t=>t.dispose());this.mat.dispose();this.quad.geometry.dispose()}
}

// Flame from the exhaust: three crossed sheets of moving noise, for ERS and for the bang on a downshift.
export class Flame{
 constructor(){
  const g=new T.BufferGeometry(),p=[],u=[];for(let k=0;k<3;k++){const a=k*Math.PI/3,x=Math.cos(a)*.17,y=Math.sin(a)*.17;for(const [i,j] of [[-1,0],[1,0],[1,1],[-1,0],[1,1],[-1,1]]){p.push(x*i,y*i,j*1.15);u.push(i*.5+.5,j)}}
  g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('uv',new T.Float32BufferAttribute(u,2));
  this.power={value:0};this.kind={value:0};
  this.mesh=new T.Mesh(g,new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneFactor,blendSrcAlpha:T.ZeroFactor,blendDstAlpha:T.OneFactor,uniforms:{uNoise:U.uNoise,uTime:U.uTime,uPower:this.power,uKind:this.kind},
   vertexShader:'varying vec2 vU;uniform float uPower;void main(){vU=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position.xy,position.z*(.35+.65*uPower),1.);}',
   fragmentShader:`varying vec2 vU;uniform sampler2D uNoise;uniform float uTime,uPower,uKind;void main(){float x=abs(vU.x-.5)*2.,n=texture2D(uNoise,vec2(vU.x*.35,vU.y*.4-uTime*1.9)).r;
    float w=mix(.5,1.,sin(min(1.,vU.y*2.2)*1.57))*(1.-vU.y*.65),a=smoothstep(w,w*.15,x+(n-.5)*.75*vU.y)*(1.-smoothstep(.45,1.,vU.y+(n-.5)*.7))*uPower;
    vec3 hot=mix(vec3(5.,2.1,.45),vec3(2.4,.55,.08),smoothstep(.1,.8,vU.y)),cold=mix(vec3(2.4,2.9,5.),vec3(3.4,1.1,.2),smoothstep(.06,.45,vU.y));gl_FragColor=vec4(mix(hot,cold,uKind)*a,0.);\n#include <colorspace_fragment>\n}`}));
  this.mesh.frustumCulled=false;this.mesh.renderOrder=4;this.mesh.layers.set(1);this.mesh.visible=false;
 }
}
