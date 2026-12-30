import assert from 'node:assert/strict';
import {readFileSync as read, existsSync, readdirSync} from 'node:fs';
const dir=new URL('../dist/',import.meta.url);
const files=JSON.parse(/const FILES=(\[[^;]*\]);/.exec(read(new URL('sw.js',dir),'utf8'))[1]);
for (const path of files) assert(existsSync(new URL(path,dir)),path);
const bins=readdirSync(dir).filter(f=>f.endsWith('.bin'));
for(const name of bins){
 const data=read(new URL(name,dir)),start=data.readUInt32LE(0)+4, h=JSON.parse(data.subarray(4,start));
 const size=data.length-start;
 if(name==='safety.bin'||name==='amg.bin'){
   for(const key of ['glass','paint','rest']) assert(h.parts.some(p=>p.name===key&&p.n>0),name+' '+key);
   assert(h.box.every(Number.isFinite));
 }
 for(const p of h.parts){
  if(p.image!==undefined){assert(p.image+p.bytes<=size);continue}
  assert(p.p+6*p.n<=size&&p.q+3*p.n<=size&&p.scale>0);
  if(p.c!==undefined)assert(p.c+p.n*3<=size);
  if(p.u!==undefined)assert(p.u+p.n*4<=size);
  const stride=p.wide?4:2;
  assert(p.x+stride*p.i<=size&&p.i%3===0);
  for(let j=0;j<p.i;j++)assert(data.readUIntLE(start+p.x+j*stride,stride)<p.n,name+' '+p.name);
 }
}
console.log(bins.length,'binary assets including both safety cars and',files.length,'offline paths verified');
