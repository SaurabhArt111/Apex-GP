// Shared switches, uniforms and shader pieces for the race graphics. Every effect has one entry in `on`.
import * as T from './lib/three.js';

export const EFFECTS=[
 ['modeling','Procedural modeling','Trees, grass, stands, tyre walls, kerbs and terrain grown in code'],
 ['coat','Clear coat paint','Lacquer layer and metal flakes on every car'],
 ['mirror','Dynamic reflections','Live surroundings mirrored in paint and water'],
 ['parallax','Parallax asphalt','Real-looking depth between the stones of the road'],
 ['leaves','Leaf translucency','Sunlight glowing through leaves, grass and blossom'],
 ['shadows','Cascaded shadows','Sharp close shadows, softer far ones, no flicker'],
 ['ripples','Ripple simulation','Standing water that tyres push into real waves'],
 ['smoke','Volumetric smoke','Tyre smoke, dust and spray with lit depth'],
 ['haze','Heat haze','Shimmer behind rivals and above hot tarmac'],
 ['rays','God rays','Sunbeams between trees, stands and gantries'],
 ['blur','Motion blur','Speed blur on the world while cars stay sharp']
];
export const on=Object.fromEntries(EFFECTS.map(([k])=>[k,{value:1}]));
// What the graphics level allows, on top of the player's own switches.
export const LEVELS=[
 {scale:.8,samples:2,shadow:1024,faces:0,off:['parallax','rays','blur'],far:260},
 {scale:1,samples:4,shadow:1536,faces:1,off:[],far:520},
 {scale:1,samples:4,shadow:2048,faces:2,off:[],far:650}
];
const black=new T.DataTexture(new Uint8Array([128,128,128,128]),1,1);black.needsUpdate=true;
export const U={
 uTime:{value:0},uLive:{value:null},uLivePos:{value:new T.Vector3()},uSunDir:{value:new T.Vector3(0,1,0)},
 uNoise:{value:null},uAsphalt:{value:null},uDamp:{value:0},uKeep:{value:0},uMirror:{value:0},
 uPuddle:{value:Array.from({length:8},()=>new T.Vector4(0,99,1,1))},
 uRipple:{value:black},uRippleAt:{value:new T.Vector4(0,0,32,1/128)}
};
export const SPLITS=[15,62,230];

// ---- Cascaded shadows: three maps for one sun. Each pixel reads the sharpest map that covers it, and neighbours are blended.
const C=T.ShaderChunk;
C.common+='\nfloat gSun=1.0;\n';
{
 const src=C.lights_fragment_begin,a=src.indexOf('#pragma unroll_loop_start',src.indexOf('DirectionalLight directionalLight;')),b=src.indexOf('#pragma unroll_loop_end',a)+'#pragma unroll_loop_end'.length;
 const look=i=>'getShadow( directionalShadowMap[ '+i+' ], directionalLightShadows[ '+i+' ].shadowMapSize, directionalLightShadows[ '+i+' ].shadowBias, directionalLightShadows[ '+i+' ].shadowRadius, vDirectionalShadowCoord[ '+i+' ] )';
 C.lights_fragment_begin=src.slice(0,a)+`
 #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS == 3
  directionalLight = directionalLights[ 0 ];
  getDirectionalLightInfo( directionalLight, directLight );
  if ( receiveShadow ) {
   float cz = vViewPosition.z;
   if ( cz < ${SPLITS[0]}.0 ) {
    gSun = ${look(0)};
    float k = smoothstep( ${(SPLITS[0]*.8).toFixed(1)}, ${SPLITS[0]}.0, cz );
    if ( k > 0.0 ) gSun = mix( gSun, ${look(1)}, k );
   } else if ( cz < ${SPLITS[1]}.0 ) {
    gSun = ${look(1)};
    float k = smoothstep( ${(SPLITS[1]*.85).toFixed(1)}, ${SPLITS[1]}.0, cz );
    if ( k > 0.0 ) gSun = mix( gSun, ${look(2)}, k );
   } else if ( cz < ${SPLITS[2]}.0 ) gSun = mix( ${look(2)}, 1.0, smoothstep( ${(SPLITS[2]*.8).toFixed(1)}, ${SPLITS[2]}.0, cz ) );
   directLight.color *= gSun;
  }
  RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
 #else
 `+src.slice(a,b)+'\n #endif\n'+src.slice(b);
}
// WebGL 1 has no textureLod or textureGrad: use the plain look-ups there.
export const OLD={on:false};
export const plain=src=>OLD.on?src.replace(/textureLod\(uLive,([^;]*?),[\d.]+\)\.rgb/g,'textureCube(uLive,$1).rgb').replace(/textureLod\(uMap,(.*?),0\.\)/g,'texture2D(uMap,$1)').replace(/textureGrad\((\w+),(\w+),gx,gy\)/g,'texture2D($1,$2)'):src;
export function patch(material,key,fn){
 if(OLD.on)material.extensions={derivatives:true};
 material.onBeforeCompile=s=>{Object.assign(s.uniforms,{uTime:U.uTime,uLive:U.uLive,uLivePos:U.uLivePos,uSunDir:U.uSunDir,uNoise:U.uNoise,uKeep:U.uKeep});fn(s);if(s.fragmentShader.includes('uKeep'))s.fragmentShader='uniform float uKeep;\n'+s.fragmentShader;s.fragmentShader=plain(s.fragmentShader)};
 material.customProgramCacheKey=()=>key;return material;
}
const put=(s,part,at,code,before=false)=>{const tag='#include <'+at+'>';if(!s[part].includes(tag))throw new Error('shader part '+at);s[part]=s[part].replace(tag,before?code+'\n'+tag:tag+'\n'+code)};
// Alpha 0 marks a pixel as "moves with the race", which keeps it out of the motion blur.
const SHARP='gl_FragColor.a = uKeep;';

// ---- Clear coat, metal flakes and live reflections.
export function carPaint(colour,accent=null,map=null){
 const m=new T.MeshPhysicalMaterial({color:colour,map,metalness:.1,roughness:.46,clearcoat:1,clearcoatRoughness:.05,side:T.DoubleSide});
 return patch(m,'paint'+!!accent,s=>{
  if(accent)put(s,'fragmentShader','color_fragment',`{
   // Livery drawn from the shape of the car: dark floor line, two slashes on the side, a tipped nose and wing ends.
   float w=max(fwidth(vCar.z)+fwidth(vCar.y),.002),slash=vCar.z-vCar.y*1.15,side=smoothstep(.2,.24,abs(vCar.x));
   float bar=smoothstep(.3-w,.3+w,slash)*(1.-smoothstep(.39-w,.39+w,slash))+smoothstep(.45-w,.45+w,slash)*(1.-smoothstep(.48-w,.48+w,slash));
   diffuseColor.rgb=mix(diffuseColor.rgb,uAccent,saturate(bar)*side);
   float dark=1.-smoothstep(.235-w,.235+w,vCar.y+.05*sin(vCar.z*1.3));
   dark=max(dark,step(vCar.z,-2.62));dark=max(dark,step(1.98,vCar.z)*step(vCar.y,.7));
   diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.014,.015,.018),dark);}`);
  s.uniforms.uCoat=on.coat;s.uniforms.uMirror=U.uMirror;s.uniforms.uAccent={value:new T.Color(accent||'#fff')};
  put(s,'vertexShader','common','varying vec3 vCar;');put(s,'vertexShader','begin_vertex','vCar=position;');
  put(s,'fragmentShader','common','varying vec3 vCar;uniform vec3 uAccent;uniform samplerCube uLive;uniform float uCoat,uMirror;float fh(vec3 p){p=fract(p*.3183+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}');
  put(s,'fragmentShader','normal_fragment_maps',`
   vec3 fw=fwidth(vCar)*620.;float fade=uCoat*(1.-smoothstep(.7,2.6,max(fw.x,max(fw.y,fw.z))));
   if(fade>.01){vec3 cell=floor(vCar*620.);vec3 r=vec3(fh(cell),fh(cell+7.),fh(cell+19.))-.5;normal=normalize(normal+r*.2*fade);}`);
  put(s,'fragmentShader','lights_physical_fragment','material.clearcoat*=uCoat;material.clearcoatF90=mix(.3,.8,uMirror);material.specularF90=mix(.3,.8,uMirror);');
  put(s,'fragmentShader','lights_fragment_maps',`
   #ifdef USE_CLEARCOAT
   {vec3 Rw=inverseTransformDirection(reflect(-geometryViewDir,geometryClearcoatNormal),viewMatrix);
    clearcoatRadiance=mix(clearcoatRadiance,textureLod(uLive,Rw,.6).rgb,uMirror*.8);}
   #endif`);
  put(s,'fragmentShader','dithering_fragment',SHARP);
 });
}
// Everything on a car that is not paint. weave draws a fine carbon pattern.
export function carPart(props,weave=false){
 const m=new T.MeshStandardMaterial({side:T.DoubleSide,...props});
 return patch(m,'part'+weave,s=>{
  if(weave){
   put(s,'vertexShader','common','varying vec3 vCar;');put(s,'vertexShader','begin_vertex','vCar=position;');
   put(s,'fragmentShader','common','varying vec3 vCar;');
   put(s,'fragmentShader','roughnessmap_fragment',`
    {vec2 q=vec2(vCar.x+vCar.y*.7,vCar.z+vCar.y*.7)*72.;float w=max(fwidth(q.x),fwidth(q.y));float c=mod(floor(q.x)+floor(q.y),2.);
     c=mix(c,.5,smoothstep(.35,1.1,w));diffuseColor.rgb*=.6+.95*c;roughnessFactor*=.82+.36*c;}`);
  }
  put(s,'fragmentShader','dithering_fragment',SHARP);
 });
}
export function carDecal(map,glow=0){
 const m=new T.MeshStandardMaterial({map,side:T.DoubleSide,alphaTest:.3,roughness:.4,metalness:0,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2});
 return patch(m,'decal',s=>put(s,'fragmentShader','dithering_fragment',SHARP));
}
export function carLight(colour){return patch(new T.MeshBasicMaterial({color:colour}),'light',s=>put(s,'fragmentShader','dithering_fragment',SHARP))}

// ---- Leaves and grass: thin things let the sun through.
export function leafMaterial(map,tint,sway=.05,lift=.1){
 // Leaves in the shade still catch light from the sky.
 const m=new T.MeshLambertMaterial({map,alphaTest:.42,side:T.DoubleSide,emissive:'#fff',emissiveMap:map,emissiveIntensity:lift});
 return patch(m,'leaf'+sway+tint,s=>{
  s.uniforms.uLeaf=on.leaves;
  put(s,'vertexShader','common','uniform float uTime;');
  put(s,'vertexShader','begin_vertex',`
   #ifdef USE_INSTANCING
   {float ph=instanceMatrix[3].x*.21+instanceMatrix[3].z*.17;transformed.xz+=vec2(sin(uTime*1.3+ph+position.y*2.),cos(uTime*1.1+ph+position.x*3.))*${sway.toFixed(3)}*max(0.,position.y);}
   #endif`);
  put(s,'fragmentShader','common','uniform float uLeaf;');
  put(s,'fragmentShader','alphatest_fragment','{diffuseColor.rgb/=max(diffuseColor.a,.06);vec2 g=fwidth(vMapUv)*256.;diffuseColor.a*=1.+max(0.,log2(max(g.x,g.y)))*.28;}',true);
  put(s,'fragmentShader','normal_fragment_begin','normal=normalize(vNormal);');
  put(s,'fragmentShader','lights_fragment_end',`
   #if NUM_DIR_LIGHTS > 0
   {vec3 L=directionalLights[0].direction;float toward=pow(saturate(dot(-geometryViewDir,L)),3.);
    float through=.16+.95*toward+.3*saturate(-dot(normal,L));
    reflectedLight.directDiffuse+=directionalLights[0].color*diffuseColor.rgb*vec3(${tint})*through*mix(.28,1.,gSun)*uLeaf*.42;}
   #endif`);
 });
}
// ---- Ground: colour from several noise scales, bare soil on slopes, mowing stripes near the track.
export function groundMaterial(tones){
 const m=new T.MeshStandardMaterial({color:'#fff',roughness:.96,metalness:0,side:T.DoubleSide});
 return patch(m,'ground'+tones.join(),s=>{
  s.uniforms.uA={value:new T.Color(tones[0])};s.uniforms.uB={value:new T.Color(tones[1])};s.uniforms.uC={value:new T.Color(tones[2])};
  put(s,'vertexShader','common','varying vec3 vWp;varying vec3 vNw;');
  put(s,'vertexShader','begin_vertex','vWp=(modelMatrix*vec4(transformed,1.)).xyz;vNw=normal;');
  put(s,'fragmentShader','common','varying vec3 vWp;varying vec3 vNw;uniform sampler2D uNoise;uniform vec3 uA,uB,uC;');
  put(s,'fragmentShader','map_fragment',`
   float far=length(vViewPosition);
   vec4 n1=texture2D(uNoise,vWp.xz*.011),n2=texture2D(uNoise,vWp.xz*.073),n3=texture2D(uNoise,vWp.xz*.61),n4=texture2D(uNoise,vWp.zx*2.7);
   float fine=mix(.5,n3.g*.55+n4.r*.45,1.-smoothstep(12.,90.,far));
   vec3 turf=mix(uA,uB,smoothstep(.3,.7,n1.r*.6+n2.g*.4));
   turf*=.72+.56*fine;
   float bare=smoothstep(.06,.22,1.-abs(normalize(vNw).y)+(n2.r-.5)*.09)+smoothstep(.68,.8,n2.b)*.5;
   diffuseColor.rgb=mix(turf,uC*(.7+.6*n3.r),saturate(bare));`);
  put(s,'fragmentShader','normal_fragment_maps',`
   {float k=.55*(1.-smoothstep(8.,60.,far));vec3 b=vec3(n3.r-.5+(n4.g-.5)*.7,0.,n3.b-.5+(n4.b-.5)*.7)*k;normal=normalize(normal+(viewMatrix*vec4(b,0.)).xyz);}`);
 });
}
// ---- Road: parallax stones, rubber line, painted markings, standing water with simulated ripples.
export function roadMaterial(track){
 const m=new T.MeshStandardMaterial({color:'#fff',roughness:.9,metalness:0});
 return patch(m,'road'+track.id,s=>{
  Object.assign(s.uniforms,{uAsphalt:U.uAsphalt,uPuddle:U.uPuddle,uRipple:U.uRipple,uRippleAt:U.uRippleAt,uDamp:U.uDamp,uParallax:on.parallax,uMirror:U.uMirror,uRip:on.ripples});
  put(s,'vertexShader','common','attribute vec3 aFwd;attribute float aLine;varying vec3 vFwd,vWp;varying vec2 vR;varying float vLn;');
  put(s,'vertexShader','begin_vertex','vFwd=aFwd;vR=uv;vLn=aLine;vWp=position;');
  put(s,'fragmentShader','common',`
   varying vec3 vFwd,vWp;varying vec2 vR;varying float vLn;
   uniform sampler2D uNoise,uAsphalt,uRipple;uniform samplerCube uLive;uniform vec3 uLivePos;uniform vec4 uPuddle[8],uRippleAt;
   uniform float uDamp,uParallax,uMirror,uRip,uTime;
   float band(float x,float a,float b){float w=max(fwidth(x),.002);return smoothstep(a-w,a+w,x)*(1.-smoothstep(b-w,b+w,x));}`);
  put(s,'fragmentShader','map_fragment',`
   vec3 toCam=cameraPosition-vWp;float dist=length(toCam);vec3 Vw=toCam/dist;
   vec3 F=normalize(vFwd),R=normalize(cross(F,vec3(0.,1.,0.))),Up=normalize(cross(R,F));
   float lane=vR.x,along=vR.y;
   float wetEdge=texture2D(uNoise,vec2(lane,along)*.093).r-.5+(texture2D(uNoise,vec2(lane,along)*.41).g-.5)*.35;
   float pool=-1.;
   for(int i=0;i<8;i++){vec4 q=uPuddle[i];pool=max(pool,1.-length(vec2((along-q.x)/q.z,(lane-q.y)/q.w)));}
   pool+=wetEdge*.7;
   float damp=max(smoothstep(-.5,.05,pool),uDamp*(.55+.8*(wetEdge+.35))),water=smoothstep(.06,.2,pool);
   vec2 tuv=vec2(lane,along)/1.7,gx=dFdx(tuv),gy=dFdy(tuv);
   float near=(1.-smoothstep(5.,24.,dist))*uParallax*(1.-water);
   if(near>.02){
    vec3 Vt=vec3(dot(Vw,R),dot(Vw,F),max(dot(Vw,Up),.09));
    vec2 stepUv=-Vt.xy/Vt.z*(.026/1.7)*near/12.;
    float layer=1.,h=textureGrad(uAsphalt,tuv,gx,gy).a,prev=h;
    for(int i=0;i<12;i++){if(h>=layer)break;layer-=1./12.;tuv+=stepUv;prev=h;h=textureGrad(uAsphalt,tuv,gx,gy).a;}
    float a=h-layer,b=layer+1./12.-prev;tuv-=stepUv*clamp(a/max(a+b,.001),0.,1.);
   }
   vec4 st=textureGrad(uAsphalt,tuv,gx,gy);
   vec4 big=texture2D(uNoise,vec2(lane,along)*.021);
   float drag1=texture2D(uNoise,vec2(lane*.42,along*.0043)).r,drag2=texture2D(uNoise,vec2(lane*1.3,along*.011)).g;
   float tone=(.062+.075*st.r)*(.8+.42*big.r);
   float off=lane-vLn*.68,rub=exp(-pow((off-.82)/.62,2.))+exp(-pow((off+.82)/.62,2.));
   tone*=1.-.44*saturate(rub)*(.55+.75*drag1);
   tone*=1.-.3*smoothstep(.58,.76,drag2)*smoothstep(7.,5.,abs(lane));
   float seam=band(abs(lane-.03),0.,.018)+band(abs(fract(along/61.)-.5)*61.,0.,.03);
   tone*=1.-.35*saturate(seam)*(1.-smoothstep(20.,60.,dist));
   // Old tar lines and hairline cracks, in patches, so the surface looks used.
   float crack=abs(texture2D(uNoise,vec2(lane*.7,along)*.057+.31).g-.5)+abs(texture2D(uNoise,vec2(lane,along)*.6).r-.5)*.03;
   tone*=1.-.62*(1.-smoothstep(.004,.013,crack))*smoothstep(.52,.64,big.g)*(1.-smoothstep(35.,90.,dist));
   vec3 road=vec3(tone)*vec3(1.,1.005,1.03);
   // Painted markings live in this shader, so they can never fight the asphalt for the same depth.
   float wear=.72+.28*st.r-.35*smoothstep(.55,.8,drag1)*step(abs(lane),7.);
   float white=band(abs(lane),7.74,8.02);
   float L=${track.L.toFixed(3)};
   float back=L-along;
   if(back<152.||along<3.){
    float sl=along<3.?-along:back;
    float slot=floor(sl/8.),u=sl-slot*8.,side=mod(slot,2.)<.5?-1.:1.;
    side=mod(slot,2.)<.5?3.:-3.;
    if(slot<18.&&sl>1.5){float q=abs(lane-side);white=max(white,band(u,.8,.98)*(1.-step(1.5,q)));white=max(white,band(u,.8,1.9)*band(q,1.34,1.5));}
    if(abs(sl)<1.2&&abs(lane)<7.74){float ck=mod(floor(lane/.5)+floor((sl+1.2)/.6),2.);road=mix(road,vec3(mix(.02,.7,ck)),.9);}
   }
   road=mix(road,vec3(.74,.73,.7)*wear,white*.93);
   road*=mix(1.,.5,damp);
   road=mix(road,road*.55+vec3(.004,.006,.008),water);
   diffuseColor.rgb=road;
   float roadRough=mix(mix(.93-.2*st.r-.16*saturate(rub),.6,white*.6),.5,damp*.8);roadRough=mix(roadRough,.035,water);`);
  s.fragmentShader=s.fragmentShader.replace('#include <roughnessmap_fragment>','float roughnessFactor=roadRough;');
  put(s,'fragmentShader','normal_fragment_maps',`
   {vec2 g=(st.gb-.5)*2.*(1.-smoothstep(8.,45.,dist))*.8;vec3 stone=normalize(Up+R*g.x+F*g.y);
    vec3 pond=Up;
    vec2 ruv=(vWp.xz-uRippleAt.xy)/uRippleAt.z+.5;
    if(uRip>.5&&all(greaterThan(ruv,vec2(.02)))&&all(lessThan(ruv,vec2(.98)))){
     float e=uRippleAt.w,hx=texture2D(uRipple,ruv+vec2(e,0.)).r-texture2D(uRipple,ruv-vec2(e,0.)).r,hy=texture2D(uRipple,ruv+vec2(0.,e)).r-texture2D(uRipple,ruv-vec2(0.,e)).r;
     vec2 edge=smoothstep(vec2(.02),vec2(.1),ruv)*(1.-smoothstep(vec2(.9),vec2(.98),ruv));
     pond=normalize(Up-vec3(hx,0.,hy)*edge.x*edge.y*2.2);
    }
    vec2 breeze=(texture2D(uNoise,vWp.xz*.35+uTime*.02).rg-.5)*.03;pond=normalize(pond+vec3(breeze.x,0.,breeze.y));
    normal=normalize((viewMatrix*vec4(normalize(mix(stone,pond,water)),0.)).xyz);}`);
  put(s,'fragmentShader','lights_fragment_maps',`
   if(water>.01){vec3 Rw=inverseTransformDirection(reflect(-geometryViewDir,normal),viewMatrix);Rw.y=abs(Rw.y);
    vec3 fixedR=normalize(Rw*45.+(vWp-uLivePos));
    radiance=mix(radiance,textureLod(uLive,fixedR,.4).rgb,water*uMirror*.9);}`);
 });
}
export function waterMaterial(deep){
 const m=new T.MeshStandardMaterial({color:deep,roughness:.07,metalness:0});
 return patch(m,'water',s=>{
  put(s,'vertexShader','common','varying vec3 vWp;');put(s,'vertexShader','begin_vertex','vWp=(modelMatrix*vec4(transformed,1.)).xyz;');
  put(s,'fragmentShader','common','varying vec3 vWp;uniform sampler2D uNoise;uniform float uTime;');
  put(s,'fragmentShader','normal_fragment_maps',`
   {vec2 p=vWp.xz;vec2 a=texture2D(uNoise,p*.021+uTime*vec2(.008,.004)).rg-.5,b=texture2D(uNoise,p*.063-uTime*vec2(.006,.014)).gb-.5,c=texture2D(uNoise,p*.19+uTime*vec2(-.02,.017)).br-.5;
    float k=1.-.75*smoothstep(60.,520.,length(vViewPosition));vec2 w=(a*.5+b*.42+c*.3)*.42*k;normal=normalize((viewMatrix*vec4(normalize(vec3(w.x,1.,w.y)),0.)).xyz);}`);
 });
}

// ---- Tileable textures, made once.
export function makeTextures(){
 if(U.uNoise.value)return;
 let seed=77;const rnd=()=>{seed=(seed*16807)%2147483647;return seed/2147483647};
 const N=256,data=new Uint8Array(N*N*4);
 for(let c=0;c<4;c++){
  const layer=new Float32Array(N*N);let amp=1,total=0;
  for(let cells=4;cells<=128;cells*=2,amp*=.55){
   const g=Float32Array.from({length:cells*cells},rnd);total+=amp;
   for(let y=0;y<N;y++)for(let x=0;x<N;x++){
    const u=x/N*cells,v=y/N*cells,i=u|0,j=v|0,f=u-i,h=v-j,a=f*f*(3-2*f),b=h*h*(3-2*h),I=(i+1)%cells,J=(j+1)%cells;
    layer[y*N+x]+=amp*((g[j*cells+i]*(1-a)+g[j*cells+I]*a)*(1-b)+(g[J*cells+i]*(1-a)+g[J*cells+I]*a)*b);
   }
  }
  let lo=9,hi=-9;for(const v of layer){const q=v/total;lo=Math.min(lo,q);hi=Math.max(hi,q)}
  for(let i=0;i<N*N;i++)data[i*4+c]=255*Math.min(1,Math.max(0,((layer[i]/total-lo)/(hi-lo)-.5)*1.25+.5));
 }
 const tex=(d,n)=>{const t=new T.DataTexture(d,n,n);t.wrapS=t.wrapT=T.RepeatWrapping;t.minFilter=T.LinearMipmapLinearFilter;t.magFilter=T.LinearFilter;t.generateMipmaps=true;t.anisotropy=8;t.needsUpdate=true;t.keep=true;return t};
 U.uNoise.value=tex(data,N);
 // Asphalt: thousands of stones pressed into a surface. R tone, GB slope, A height.
 const M=512,H=new Float32Array(M*M),tone=new Float32Array(M*M);
 for(let i=0;i<M*M;i++){H[i]=.12+.1*data[((i/M|0)%N*N+i%M%N)*4]/255;tone[i]=.34+.12*rnd()}
 for(let k=0;k<5200;k++){
  const cx=rnd()*M,cy=rnd()*M,r=2.2+rnd()**2*6.5,top=.5+rnd()*.5,t=.2+rnd()*.8,sq=.7+rnd()*.6,an=rnd()*3.1,ca=Math.cos(an),sa=Math.sin(an);
  for(let y=-9;y<=9;y++)for(let x=-9;x<=9;x++){
   const u=(x*ca+y*sa)*sq,v=(y*ca-x*sa)/sq,q=(u*u+v*v)/(r*r);if(q>1)continue;
   const i=((cy+y+M|0)%M)*M+(cx+x+M|0)%M,h=top*Math.min(1,(1-q)*2.4);
   if(h>H[i]){H[i]=h;tone[i]=t}
  }
 }
 const A=new Uint8Array(M*M*4);
 for(let y=0;y<M;y++)for(let x=0;x<M;x++){
  const i=y*M+x,dx=H[y*M+(x+M-1)%M]-H[y*M+(x+1)%M],dy=H[((y+M-1)%M)*M+x]-H[((y+1)%M)*M+x];
  A[i*4]=255*Math.min(1,tone[i]*(.55+.5*H[i]));A[i*4+1]=127.5+127*Math.max(-1,Math.min(1,dx*.9));A[i*4+2]=127.5+127*Math.max(-1,Math.min(1,dy*.9));A[i*4+3]=255*H[i];
 }
 U.uAsphalt.value=tex(A,M);
}
