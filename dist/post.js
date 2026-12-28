// Everything that happens after the 3D picture is drawn: sunbeams, bloom, heat haze, motion blur, tone and grain.
import * as T from './lib/three.js';
import {U} from './fx.js';
import {FULL} from './sky.js';

const pass=(uniforms,frag,defs='')=>new T.ShaderMaterial({uniforms,depthTest:false,depthWrite:false,blending:T.NoBlending,vertexShader:FULL,fragmentShader:'varying vec2 vUv;'+defs+frag});
export class Post{
 constructor(renderer){
  this.r=renderer;this.cam=new T.Camera();this.quad=new T.Mesh(new T.PlaneGeometry(2,2));this.quad.frustumCulled=false;this.scene=new T.Scene();this.scene.add(this.quad);
  const v=x=>({value:x});
  this.raysMat=pass({tScene:v(null),tDepth:v(null),uSun:v(new T.Vector2()),uAspect:v(1),uPower:v(0)},`uniform sampler2D tScene,tDepth;uniform vec2 uSun;uniform float uAspect,uPower;
   void main(){vec2 d=(uSun-vUv);float l=length(d*vec2(uAspect,1.));vec2 st=d*min(1.,.95/max(l,.001))/36.;float j=fract(52.9829*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));vec2 u=vUv+st*j;float a=0.,w=1.;
    for(int i=0;i<36;i++){if(u.x>0.&&u.x<1.&&u.y>0.&&u.y<1.){float sky=step(.99999,texture2D(tDepth,u).r);float q=length((u-uSun)*vec2(uAspect,1.));a+=w*sky*exp(-q*q*9.);}w*=.965;u+=st;}
    gl_FragColor=vec4(vec3(a/22.*uPower*exp(-l*1.25)),1.);}`);
  this.brightMat=pass({t:v(null),uE:v(new T.Vector2())},`uniform sampler2D t;uniform vec2 uE;vec3 s(vec2 o){vec3 c=min(texture2D(t,vUv+o*uE).rgb,vec3(24.));return c/(1.+max(c.r,max(c.g,c.b)));}
   void main(){vec3 c=(s(vec2(-1.,-1.))+s(vec2(1.,-1.))+s(vec2(-1.,1.))+s(vec2(1.,1.)))*.25;c=c/max(.03,1.-max(c.r,max(c.g,c.b)));float l=max(c.r,max(c.g,c.b));gl_FragColor=vec4(c*smoothstep(1.35,3.2,l),1.);}`);
  this.blurMat=pass({t:v(null),uD:v(new T.Vector2())},`uniform sampler2D t;uniform vec2 uD;void main(){vec3 c=texture2D(t,vUv).rgb*.227;c+=(texture2D(t,vUv+uD*1.3846).rgb+texture2D(t,vUv-uD*1.3846).rgb)*.3162;c+=(texture2D(t,vUv+uD*3.2308).rgb+texture2D(t,vUv-uD*3.2308).rgb)*.0703;gl_FragColor=vec4(c,1.);}`);
  this.haze=Array.from({length:6},()=>new T.Vector4());
  this.finalMat=pass({tScene:v(null),tDepth:v(null),tSmoke:v(null),tRays:v(null),tB1:v(null),tB2:v(null),uNoise:U.uNoise,uInv:v(new T.Matrix4()),uPrev:v(new T.Matrix4()),uCam:v(new T.Vector3()),uHaze:v(this.haze),uSunC:v(new T.Color()),uTime:U.uTime,uAspect:v(1),
    uSmoke:v(0),uRays:v(0),uBlur:v(0),uMotion:v(1),uHot:v(0),uGround:v(0),uExp:v(1),uPx:v(new T.Vector2()),uSharp:v(0)},`
   uniform sampler2D tScene,tDepth,tSmoke,tRays,tB1,tB2,uNoise;uniform mat4 uInv,uPrev;uniform vec3 uCam;uniform vec4 uHaze[6];uniform vec3 uSunC;uniform vec2 uPx;
   uniform float uMotion,uTime,uAspect,uSmoke,uRays,uBlur,uHot,uGround,uExp,uSharp;
   vec3 aces(vec3 x){const mat3 a=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777),b=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602);x=a*x;x=(x*(x+.0245786)-.000090537)/(x*(.983729*x+.432951)+.238081);return clamp(b*x,0.,1.);}
   vec3 place(vec2 u,float z){vec4 p=uInv*vec4(vec3(u,z)*2.-1.,1.);return p.xyz/p.w;}
   void main(){
    vec2 uv=vUv;float z0=texture2D(tDepth,uv).r;vec3 w0=place(uv,z0);float far0=length(w0-uCam);
    vec2 bend=vec2(0.);
    for(int i=0;i<6;i++){vec4 h=uHaze[i];if(h.z<=0.)continue;vec2 q=(uv-h.xy)*vec2(uAspect,1.)/h.z;q.y=q.y>0.?q.y*.5:q.y*1.5;float m=exp(-dot(q,q)*2.6)*smoothstep(-.6,1.2,far0-h.w);
     vec2 n=texture2D(uNoise,uv*vec2(uAspect,1.)*(1.15/h.z)*.22-vec2(0.,uTime*.35)).rg-.5;bend+=n*m*h.z*.045;}
    float graze=smoothstep(60.,240.,far0)*(1.-smoothstep(.0,3.6,abs(w0.y-uGround)))*step(z0,.99999);
    bend+=(texture2D(uNoise,vec2(uv.x*5.,uv.y*12.-uTime*.19)).rg-.5)*vec2(.002,.0045)*graze*uHot;
    // Race cars and decals write zero alpha. Protect both ends of
    // the refraction sample so the wing cannot wobble or bleed out.
    vec2 shift=bend*uMotion*smoothstep(.78,1.,texture2D(tScene,uv).a);
    shift*=min(1.,.0015/max(length(shift*vec2(uAspect,1.)),.000001));
    vec2 bent=clamp(uv+shift,uPx*.5,1.-uPx*.5);
    uv=mix(uv,bent,smoothstep(.78,1.,texture2D(tScene,bent).a));
    float z=texture2D(tDepth,uv).r;vec4 base=texture2D(tScene,uv);vec3 w=place(uv,z);vec4 pv=uPrev*vec4(w,1.);vec2 vel=pv.w>0.?(uv-(pv.xy/pv.w*.5+.5))*uBlur*base.a*(z>.99999?.25:1.):vec2(0.);
    float vl=length(vel*vec2(uAspect,1.));vel*=min(1.,.034/max(vl,1e-5));vec3 col=base.rgb;
    if(vl>.0012){float j=fract(52.9829*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))))-.5;vec3 s=min(base.rgb,vec3(30.));float k=1.;
     for(int i=0;i<9;i++){vec4 c=texture2D(tScene,clamp(uv+vel*((float(i)+.5+j)/9.-.5),.001,.999));float m=smoothstep(.4,.9,c.a);s+=min(c.rgb,vec3(30.))*m;k+=m;}col=s/k;}
    else if(uSharp>0.){vec3 n=texture2D(tScene,uv+vec2(uPx.x,0.)).rgb+texture2D(tScene,uv-vec2(uPx.x,0.)).rgb+texture2D(tScene,uv+vec2(0.,uPx.y)).rgb+texture2D(tScene,uv-vec2(0.,uPx.y)).rgb;col=max(vec3(0.),mix(col,col+(col-n*.25)*uSharp,step(max(col.r,max(col.g,col.b)),1.5)));}
    vec4 sm=texture2D(tSmoke,uv)*uSmoke;col=col*(1.-sm.a)+sm.rgb;
    col+=texture2D(tRays,uv).r*uSunC*uRays*(.3+.7*smoothstep(4.,70.,far0));
    col+=(texture2D(tB1,uv).rgb*.55+texture2D(tB2,uv).rgb*.75)*.16;
    vec2 c=(vUv-.5)*vec2(min(uAspect,1.8)/1.8,1.);col*=uExp*(1.-dot(c,c)*.5);
    col=aces(col);col=mix(vec3(dot(col,vec3(.2126,.7152,.0722))),col,1.1);
    col=mix(col*12.92,1.055*pow(max(col,vec3(1e-5)),vec3(1./2.4))-.055,step(.0031308,col));
    col+=(fract(sin(dot(gl_FragCoord.xy+fract(uTime)*61.,vec2(12.9898,78.233)))*43758.5453)-.5)*.006;
    gl_FragColor=vec4(col,1.);}`);
  this.white=new T.DataTexture(new Uint8Array([0,0,0,0]),1,1);this.white.needsUpdate=true;
 }
 size(w,h,samples){
  if(this.w===w&&this.h===h&&this.samples===samples)return;
  this.free();this.w=w;this.h=h;this.samples=samples;
  const depth=new T.DepthTexture(w,h,T.UnsignedIntType);
  this.main=new T.WebGLRenderTarget(w,h,{type:T.HalfFloatType,samples,depthTexture:depth,generateMipmaps:false});
  const mk=k=>new T.WebGLRenderTarget(Math.max(2,Math.ceil(w/k)),Math.max(2,Math.ceil(h/k)),{type:T.HalfFloatType,depthBuffer:false,generateMipmaps:false});
  this.smoke=mk(2);this.rays=mk(4);this.b1=[mk(4),mk(4)];this.b2=[mk(12),mk(12)];
 }
 run(mat,target){this.quad.material=mat;this.r.setRenderTarget(target);this.r.render(this.scene,this.cam)}
 bloom(){
  const b=this.brightMat.uniforms,u=this.blurMat.uniforms;
  b.t.value=this.main.texture;b.uE.value.set(1/this.w,1/this.h);this.run(this.brightMat,this.b1[0]);
  const soft=(pair,src)=>{const w=pair[0].width,h=pair[0].height;u.t.value=src;u.uD.value.set(1/w,0);this.run(this.blurMat,pair[1]);u.t.value=pair[1].texture;u.uD.value.set(0,1/h);this.run(this.blurMat,pair[0])};
  u.t.value=this.b1[0].texture;soft(this.b1,this.b1[0].texture);soft(this.b2,this.b1[0].texture);
 }
 free(){for(const t of [this.main,this.smoke,this.rays,...(this.b1||[]),...(this.b2||[])])t?.dispose();this.main?.depthTexture?.dispose();this.w=0}
}
