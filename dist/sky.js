// The sky of each circuit is painted once into a panorama. It lights the scene, fills reflections and is drawn as the backdrop.
import * as T from './lib/three.js';
import {plain} from './fx.js';

const sun=(x,z,deg)=>{const l=Math.hypot(x,z),e=deg*Math.PI/180;return new T.Vector3(x/l*Math.cos(e),Math.sin(e),z/l*Math.cos(e))};
const day={dir:sun(-.55,-.8,37),sun:'#fff3df',power:5.4,ambient:.95,fog:'#b9cfe0',density:.0013,zenith:'#1f5fae',mid:'#79aede',low:'#d6e6f2',photo:1,cold:1,cut:.7,cloud:.75,exposure:1.22,stars:0};
export const SKIES={
 golden:{...day,dir:sun(.42,-.9,20),sun:'#ffd2a0',power:5.6,ambient:.82,fog:'#d9b49c',density:.00135,zenith:'#3f6ea6',mid:'#8fb0cb',low:'#ffcfa0',cold:0,cut:.905,cloud:.35,exposure:1.3},
 clear:day,
 morning:{...day,dir:sun(.75,-.45,24),sun:'#ffe7c4',power:5.5,fog:'#c3d2dc',zenith:'#2f6ab0',mid:'#8fb8dc',low:'#f3e3d0',cloud:.5,exposure:1.24},
 overcast:{...day,dir:sun(-.4,-.7,44),sun:'#f2f0ea',power:4.3,ambient:1.05,fog:'#b4bdc3',density:.0015,zenith:'#66798c',mid:'#91a2b0',low:'#c6ced3',photo:0,cloud:.9,exposure:1.12},
 dusk:{...day,dir:sun(.3,-.95,9.5),sun:'#ffb070',power:5.2,ambient:1.1,fog:'#c98a86',density:.00165,zenith:'#1d2a63',mid:'#7b5f9c',low:'#ff9e6e',photo:0,cold:0,cut:.9,cloud:.6,exposure:1.55},
 // Night racing under floodlights: the key light is the lamp towers, the sky only glows at the horizon.
 night:{...day,dir:sun(-.35,-.5,60),sun:'#f3f1ff',power:3.3,ambient:.9,fog:'#1b2338',density:.0014,zenith:'#04060f',mid:'#0c1430',low:'#4a3d5e',photo:0,cold:0,cloud:.15,exposure:1.42,fill:'#8e97bd',stars:1}
};
export const FULL='varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}';
const DIR='vec2 toMap(vec3 d){return vec2(atan(d.z,d.x)*.15915494+.5,asin(clamp(d.y,-1.,1.))*.31830989+.5);}';

let photo=null;
export const skyReady=typeof Image==='undefined'?Promise.resolve():new Promise(done=>{
 new T.TextureLoader().load('mountains.webp',t=>{t.colorSpace=T.SRGBColorSpace;t.wrapS=t.wrapT=T.ClampToEdgeWrapping;photo=t;done()},undefined,()=>done());
});
export class Sky{
 constructor(renderer,id,small=false,hdr=true){
  const s=this.info=SKIES[id];const wide=small?1024:2048;
  this.rt=new T.WebGLRenderTarget(wide,wide/2,{type:hdr?T.HalfFloatType:T.UnsignedByteType,depthBuffer:false,generateMipmaps:false,wrapS:T.RepeatWrapping});
  this.rt.texture.mapping=T.EquirectangularReflectionMapping;
  const c=v=>({value:new T.Color(v)});
  const mat=new T.ShaderMaterial({depthTest:false,depthWrite:false,vertexShader:FULL,
   uniforms:{uPhoto:{value:photo},uHas:{value:photo?s.photo:0},uCold:{value:s.cold},uCut:{value:s.cut},uSun:{value:s.dir},uCol:c(s.sun),uZ:c(s.zenith),uM:c(s.mid),uL:c(s.low),uFog:c(s.fog),uCloud:{value:s.cloud},uStars:{value:s.stars}},
   fragmentShader:`varying vec2 vUv;uniform sampler2D uPhoto;uniform float uHas,uCold,uCut,uCloud,uStars;uniform vec3 uSun,uCol,uZ,uM,uL,uFog;
   float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
   float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
   float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<6;i++){s+=a*n(p);p=mat2(1.6,1.2,-1.2,1.6)*p+7.1;a*=.5;}return s;}
   void main(){
    float az=(vUv.x-.5)*6.2831853,el=(vUv.y-.5)*3.14159265;vec3 d=vec3(cos(el)*cos(az),sin(el),cos(el)*sin(az));
    float up=max(d.y,0.),near=max(dot(d,uSun),0.);
    vec3 col=mix(uL,uM,smoothstep(0.,.3,up));col=mix(col,uZ,smoothstep(.16,.85,up));
    float sunSide=pow(max(dot(normalize(d.xz),normalize(uSun.xz)),0.),2.)*(1.-smoothstep(0.,.55,up));
    col=mix(col,uL*1.25,sunSide*.55);
    vec2 p=d.xz/(up+.13)*1.15;float f=fbm(p+fbm(p*1.7)*.8),m=smoothstep(.62-.24*uCloud,.94-.2*uCloud,f)*smoothstep(.02,.16,up);
    float lit=fbm(p+uSun.xz*.22+fbm(p*1.7)*.8);vec3 cc=mix(uCol*1.15,mix(uM,uFog,.4)*.75,clamp((lit-.32)*1.9,0.,1.));
    col=mix(col,cc,m*.82);
    if(uHas>.5){
     float a=az-atan(uSun.z,uSun.x);a=mod(a+3.14159265,6.2831853)-3.14159265;float q=abs(a)/3.14159265,deg=el*57.29578;
     float x1=mix(uCut,a<0.?uCut*.36:0.,q),x2=mix(uCut,a<0.?0.:uCut*.36,2.-q);
     x2=clamp(x2,0.,1.);float y=.8-deg/43.;
     vec2 u1=vec2(x1,clamp(1.-y,.002,.998));vec3 ph=texture2D(uPhoto,u1).rgb;
     float back=smoothstep(.9,1.,q);if(back>0.){vec3 o=texture2D(uPhoto,vec2(uCut*.18,u1.y)).rgb;ph=mix(ph,o,back*.98);}
     float lum=dot(ph,vec3(.3,.6,.1));ph*=1.+2.2*pow(lum,3.);
     if(uCold>.5){float l2=dot(ph,vec3(.35,.5,.15));ph=mix(vec3(l2)*vec3(.78,.94,1.2),ph,.38)*1.22+vec3(.02,.03,.05);}
     float mix1=1.-smoothstep(20.,32.,deg);if(uCold>.5)mix1=1.-smoothstep(12.,21.,deg+3.*n(vec2(az*9.,1.)));
     col=mix(col,ph,mix1);
    }
    float haze=exp(-abs(d.y)*(uHas>.5?26.:11.));col=mix(col,uFog*1.02,haze*(uHas>.5?.62:.8));
    if(d.y<0.)col=mix(uFog,uFog*vec3(.42,.44,.4),smoothstep(0.,.35,-d.y));
    if(uStars>.5){vec2 g=vec2(az*90.,el*110.),c=floor(g);float r=h(c);vec2 o=fract(g)-.5-(vec2(h(c+3.),h(c+7.))-.5)*.6;col+=step(.955,r)*smoothstep(.09,.0,length(o))*vec3(1.,.97,.9)*(.5+2.*h(c+11.))*smoothstep(.06,.4,d.y);}
    else col+=uCol*(pow(near,18.)*.2+pow(near,120.)*.55+pow(near,900.)*2.2);
    gl_FragColor=vec4(col,1.);
   }`});
  const quad=new T.Mesh(new T.PlaneGeometry(2,2),mat),cam=new T.Camera(),scene=new T.Scene();scene.add(quad);quad.frustumCulled=false;
  const old=renderer.getRenderTarget();renderer.setRenderTarget(this.rt);renderer.render(scene,cam);renderer.setRenderTarget(old);
  mat.dispose();quad.geometry.dispose();
  if(hdr){const pm=new T.PMREMGenerator(renderer);this.env=pm.fromEquirectangular(this.rt.texture);pm.dispose()}
  this.mesh=new T.Mesh(new T.SphereGeometry(900,32,20),new T.ShaderMaterial({side:T.BackSide,depthWrite:false,uniforms:{uMap:{value:this.rt.texture},uSun:{value:s.dir},uCol:{value:new T.Color(s.stars?'#000':s.sun)}},
   vertexShader:'varying vec3 vD;void main(){vD=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_Position.z=gl_Position.w*.9999999;}',
   fragmentShader:plain('varying vec3 vD;uniform sampler2D uMap;uniform vec3 uSun,uCol;'+DIR+'void main(){vec3 d=normalize(vD);vec3 c=textureLod(uMap,toMap(d),0.).rgb;float n=dot(d,uSun);c+=uCol*18.*smoothstep(.99984,.99994,n);gl_FragColor=vec4(c,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}')}));
  this.mesh.renderOrder=-5;this.mesh.frustumCulled=false;
 }
 dispose(){this.rt.dispose();this.env?.dispose();this.mesh.geometry.dispose();this.mesh.material.dispose()}
}
