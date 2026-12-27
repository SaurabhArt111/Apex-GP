// Small depth-buffer renderer for inspecting the actual car mesh on devices
// where no hardware WebGL context can be created.
import * as T from './lib/three.js';
import {vehicle} from './world.js';

export function geometryOf(model){
 const parts=[];
 model.updateMatrixWorld();
 model.traverse(m=>{
  if(!m.isMesh||m.material.transparent)return;
  const mat=m.material,geo=m.geometry.index?m.geometry.toNonIndexed():m.geometry.clone();
  geo.applyMatrix4(m.matrixWorld);
  const p=geo.attributes.position.array,n=geo.attributes.normal.array;
  let c=mat.color.clone().convertLinearToSRGB();
  let tex=null;
  if(mat.map){
    const canvas=mat.map.image,{width:w,height:h}=canvas;
    tex={w,h,d:canvas.getContext('2d').getImageData(0,0,w,h).data};
  }
  parts.push({p,n,r:c.r*255,g:c.g*255,b:c.b*255,shine:mat.isMeshPhysicalMaterial?1:mat.shininess>40?.46:.22,
    uv:geo.attributes.uv?.array,tex,screen:new Float32Array(p.length),shading:new Float32Array(p.length)});
  geo.dispose();
 });
 return parts;
}
function raster(part,M,N,img,zbuf,w,h){
 const {p,n,screen:v,shading:s,r,g,b,uv,tex,shine}=part;
 for(let i=0;i<p.length;i+=3){
   const x=p[i],y=p[i+1],z=p[i+2];
   const depth=1/(x*M[3]+y*M[7]+z*M[11]+M[15]);
   v[i]=(1+depth*(x*M[0]+y*M[4]+z*M[8]+M[12]))*.5*w;
   v[i+1]=(1-depth*(x*M[1]+y*M[5]+z*M[9]+M[13]))*.5*h;
   v[i+2]=depth;
   if(tex)continue;
   let a=n[i],d=n[i+1],e=n[i+2];
   let nx=N[0]*a+N[3]*d+N[6]*e,ny=N[1]*a+N[4]*d+N[7]*e,nz=N[2]*a+N[5]*d+N[8]*e;
   const side=nz<0?-1:1;
   nx*=side;ny*=side;nz*=side;
   const lum=.44+.66*Math.max(0,-.39*nx+.85*ny+.34*nz)+.45*Math.max(0,.63*nx+.71*ny-.18*nz);
   const sky=ny*nz*2;
   const h1=1/((sky-.41)**2*370+1),h2=1/((nx+.52)**2*720+1);
   const spec=shine*(10+142*h1+51*h2+75*(1-nz)**4+48*Math.max(0,sky));
   s[i]=r*lum+spec;s[i+1]=g*lum+spec;s[i+2]=b*lum+spec*1.09;
 }
 for(let i=0;i<p.length;i+=9){
  const ax=v[i],ay=v[i+1],bx=v[i+3],by=v[i+4],cx=v[i+6],cy=v[i+7];
  const left=Math.max(0,Math.ceil(Math.min(ax,bx,cx))),right=Math.min(w-1,Math.floor(Math.max(ax,bx,cx)));
  if(left>right)continue;
  const top=Math.max(0,Math.ceil(Math.min(ay,by,cy))),bottom=Math.min(h-1,Math.floor(Math.max(ay,by,cy)));
  if(top>bottom)continue;
  const denom=(by-cy)*(ax-cx)+(cx-bx)*(ay-cy);
  if(Math.abs(denom)<.001)continue;
  const a1=(by-cy)/denom,a2=(cx-bx)/denom,b1=(cy-ay)/denom,b2=(ax-cx)/denom;
  for(let y=top;y<=bottom;y++){
   let u=a1*(left-cx)+a2*(y-cy),v2=b1*(left-cx)+b2*(y-cy);
   for(let x=left;x<=right;x++,u+=a1,v2+=b1){
    const k=1-u-v2;if(u<0||v2<0||k<0)continue;
    const depth=u*v[i+2]+v2*v[i+5]+k*v[i+8],ix=x+y*w;
    if(depth<=zbuf[ix])continue;
    const q=ix*4;
    if(tex){
      const base=i/3*2;
      const tx=Math.round((tex.w-1)*(u*uv[base]+v2*uv[base+2]+k*uv[base+4]));
      const ty=Math.round((tex.h-1)*(1-u*uv[base+1]-v2*uv[base+3]-k*uv[base+5]));
      const ptr=(tx+ty*tex.w)*4;
      if(!tex.d[ptr+3])continue;
      img[q]=tex.d[ptr];img[q+1]=tex.d[ptr+1];img[q+2]=tex.d[ptr+2];
    }else{
      img[q]=u*s[i]+v2*s[i+3]+k*s[i+6];img[q+1]=u*s[i+1]+v2*s[i+4]+k*s[i+7];img[q+2]=u*s[i+2]+v2*s[i+5]+k*s[i+8];
    }
    zbuf[ix]=depth;img[q+3]=255;
   }
  }
 }
}
export class Showroom{
 constructor(el,car){
   this.el=el;this.canvas=document.createElement('canvas');el.append(this.canvas);
   this.canvas.style.cssText='width:100%;height:100%;filter:drop-shadow(0 18px 12px #0009)';
   this.ctx=this.canvas.getContext('2d');
   let model=vehicle(car);model.updateWheels(.125,0);
   this.parts=geometryOf(model);this.theta=NaN;
 }
 spin(angle){
   let w=Math.max(1,Math.min(970,Math.round(this.el.clientWidth*1.65)));
   let h=Math.max(1,Math.round(w*this.el.clientHeight/Math.max(this.el.clientWidth,1)));
   if(!isFinite(h)||h>1550||h<2)return;
   if(this.canvas.width!==w||this.canvas.height!==h||!this.pixels){
     this.canvas.width=w;this.canvas.height=h;this.pixels=this.ctx.createImageData(w,h);this.z=new Float32Array(w*h);
   }else if(this.theta===angle)return;
   this.theta=angle;
   const cam=new T.PerspectiveCamera(29,w/h,.08,40);
   cam.position.set(0,3.6,Math.max(6.8,12.4*h/w));cam.lookAt(0,.48,0);cam.updateMatrixWorld();
   const view=cam.matrixWorldInverse.clone().multiply(new T.Matrix4().makeRotationY(angle));
   const M=cam.projectionMatrix.clone().multiply(view).elements,N=new T.Matrix3().getNormalMatrix(view).elements;
   this.pixels.data.fill(0);this.z.fill(0);
   for(let part of this.parts)raster(part,M,N,this.pixels.data,this.z,w,h);
   this.ctx.putImageData(this.pixels,0,0);
 }
}

