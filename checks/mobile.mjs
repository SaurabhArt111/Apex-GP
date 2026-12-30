import assert from 'node:assert/strict';
import fs from 'node:fs';
import {TouchInput,displayMode,toggleNative,blockSelection} from '../dist/mobile.js';
const input=new TouchInput();
for(let [w,h] of [[320,568],[390,844],[844,195],[1024,768]]){
 input.clear();
 for(let i of [0,1]){
  const pid=i*3;
  assert(input.start(pid,i,'steer',w/4,h*.55,w,h));
  assert(input.start(pid+1,i,'pedals',w*.72,h*.55,w,h));
  assert(!input.start(pid+2,i,'pedals',w*.85,h*.45,w,h));
  input.move(pid,w*(i?.03:.49),h*.55);
  input.move(pid+1,w*.72,h*(i?.94:.11));
  assert(Math.abs(input.read(i).steer-(i?-1:1))<1e-9);
  assert.equal(input.read(i).gas,i?0:1);
  assert.equal(input.read(i).brake,i?1:0);
 }
 // The centre has followed the thumb, so a small move back already straightens the wheel.
 input.move(0,w*.49-input.contacts.get(0).range,h*.55);
 assert.equal(input.read(0).steer,0);
 assert.equal(input.read(1).steer,-1);
 input.end(0);input.end(1);
 assert.deepEqual(input.read(0),{steer:0,gas:0,brake:0});
 assert.equal(input.read(1).brake,1);
 input.clear();
 assert.equal(input.read(1).steer,0);
}
input.start(1,0,'key:gas');input.start(2,0,'key:gas');input.end(1);
assert.equal(input.read(0).gas,1);input.end(2);assert.equal(input.read(0).gas,0);
input.start(5,1,'key:boost');assert.equal(input.read(1).gas,1);
input.start(6,1,'key:brake');assert.equal(input.read(1).gas,0);
assert.equal(displayMode(0,true),2);assert.equal(displayMode(0,false),3);assert.equal(displayMode(2,false),2);
console.log('Gesture axes, multitouch, cancellation, drift, two drivers and touch overrides passed');
let invoked=0;
const std={documentElement:{requestFullscreen(opts){assert.equal(opts.navigationUI,'hide');invoked++}},exitFullscreen(){invoked++}};
assert.equal(await toggleNative(std),'entered');std.fullscreenElement={};assert.equal(await toggleNative(std),'exited');
const apple={documentElement:{webkitRequestFullscreen(){invoked++}},webkitExitFullscreen(){invoked++}};
assert.equal(await toggleNative(apple),'entered');apple.webkitFullscreenElement={};assert.equal(await toggleNative(apple),'exited');
assert.equal(invoked,4);assert.equal(await toggleNative({documentElement:{}}),'unsupported');
assert.equal(await toggleNative({documentElement:{requestFullscreen(){throw Error('blocked')}}}),'unsupported');
const doc=new EventTarget();blockSelection(doc);
for(let type of ['selectstart','contextmenu','dragstart']){
 doc.closest=()=>null;assert.equal(doc.dispatchEvent(new Event(type,{cancelable:true})),false);
 doc.closest=()=>({});assert.equal(doc.dispatchEvent(new Event(type,{cancelable:true})),true);
}
let manifest=JSON.parse(fs.readFileSync('dist/game.webmanifest'));
assert.equal(manifest.display,'fullscreen');
assert(manifest.screenshots.some(s=>s.form_factor==='wide')&&manifest.screenshots.some(s=>s.form_factor==='narrow'));
for(let {src} of [...manifest.icons,...manifest.screenshots])assert(fs.existsSync('dist/'+src));
console.log('Standard and WebKit fullscreen handlers, fallback, selection suppression and app manifest passed');

