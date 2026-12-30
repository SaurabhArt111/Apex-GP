import {clamp} from './simulation.js';

// Each contact stays bound to its original driver and axis until it ends.
export class TouchInput {
  constructor(){this.contacts=new Map()}
  start(pointer,driver,kind,x,y,w,h){
    if(!['held','steer','pedals'].includes(kind)&&!kind.startsWith('key:'))return false;
    if(!kind.startsWith('key:')&&[...this.contacts.values()].some(p=>p.driver===driver&&p.kind===kind))return false;
    let range=kind==='steer'?clamp(w*.11,54,96):clamp(h*.17,34,70);
    this.contacts.set(pointer,{driver,kind,x,y,range,value:0});return true;
  }
  move(pointer,x,y){
    let p=this.contacts.get(pointer);
    if(!p||p.kind.startsWith('key:'))return;
    let distance=p.kind==='steer'?x-p.x:p.y-y;
    // The centre follows a thumb that slides past the end, so steering back always answers at once.
    if(p.kind==='steer'&&Math.abs(distance)>p.range){p.x=x-Math.sign(distance)*p.range;distance=x-p.x}
    const a=clamp((Math.abs(distance)-3)/(p.range-3),0,1);
    p.value=Math.sign(distance)*a*(.5+.5*a);
    return p;
  }
  end(pointer){const p=this.contacts.get(pointer);this.contacts.delete(pointer);return p}
  clear(){this.contacts.clear()}
  read(driver){
    let result={steer:0,gas:0,brake:0};
    for(const p of this.contacts.values()){
      if(p.driver!==driver)continue;
      if(p.kind==='steer')result.steer=p.value;
      else if(p.kind==='pedals'){
        result.gas=Math.max(result.gas,p.value);
        result.brake=Math.max(result.brake,-p.value);
      }else result[p.kind.slice(4)]=1;
    }
    if(result.boost)result.gas=1;
    if(result.brake)result.gas=0;
    return result;
  }
}
export const isPhone=()=>matchMedia('(pointer:coarse)').matches&&Math.min(screen.width,screen.height)<900;
// Apps that open web pages inside themselves. Their full screen is often a black picture, and many switch 3D off.
export const inApp=(ua=navigator.userAgent)=>/; wv\)|FBAN|FBAV|FB_IAB|Instagram|Line\/|MicroMessenger/i.test(ua);
// Steering by tilting the phone. Works in both landscape directions and upright.
export class Tilt{
  constructor(){this.value=0;this.seen=false;this.on=false}
  async start(){
    if(this.on)return true;
    try{if(typeof DeviceOrientationEvent==='undefined')return false;
      if(DeviceOrientationEvent.requestPermission&&await DeviceOrientationEvent.requestPermission()!=='granted')return false}catch{return false}
    addEventListener('deviceorientation',e=>{
      if(e.beta===null||e.beta===undefined)return;this.seen=true;
      const a=(screen.orientation?.angle??window.orientation??0)%360,deg=a===90?e.beta:a===270||a===-90?-e.beta:e.gamma,k=Math.max(0,Math.abs(deg)-2)/22;
      const v=Math.sign(deg)*Math.min(1,k)*(.6+.4*Math.min(1,k));this.value+=(v-this.value)*.4;
    });
    return this.on=true;
  }
}
export const isTouchScreen=()=>navigator.maxTouchPoints>0||matchMedia('(any-pointer: coarse)').matches;
// Automatic: arrow buttons when a finger is the main pointer, nothing on computers, also those with a touch screen.
export const displayMode=(value,coarse)=>value===0?(coarse?2:3):value;
let touched=false;globalThis.addEventListener?.('pointerdown',e=>{if(e.pointerType==='touch')touched=true;else if(e.pointerType==='mouse')touched=false},true);
export const thumbDevice=()=>matchMedia('(pointer: coarse)').matches||touched;
export function blockSelection(doc){
  const ignore=e=>{if(!e.target.closest?.('input,textarea,[contenteditable="true"]'))e.preventDefault()};
  for(let event of ['selectstart','dragstart','contextmenu'])doc.addEventListener(event,ignore);
}
export function nativeActive(doc){return !!(doc.fullscreenElement||doc.webkitFullscreenElement||doc.webkitCurrentFullScreenElement)}
export async function toggleNative(doc){
  try{
    let el=doc.documentElement;
    if(nativeActive(doc)){
      const exit=doc.exitFullscreen||doc.webkitExitFullscreen||doc.webkitCancelFullScreen;
      if(!exit)return 'unsupported';
      await exit.call(doc);return 'exited';
    }
    const standard=doc.fullscreenEnabled!==false&&el.requestFullscreen;
    const webkit=doc.webkitFullscreenEnabled!==false&&(el.webkitRequestFullscreen||el.webkitRequestFullScreen);
    if(standard)await standard.call(el,{navigationUI:'hide'});
    else if(webkit)await webkit.call(el);
    else return 'unsupported';
    return 'entered';
  }catch{return 'unsupported'}
}
export function installDisplay(onPause,toast,outside=()=>{},back=()=>{}){
  const d=document,root=d.documentElement;
  // Asked once: a normal page in full screen would later look like an installed app.
  const installed=!!navigator.standalone||['standalone','fullscreen','minimal-ui','window-controls-overlay'].some(m=>matchMedia('(display-mode: '+m+')').matches),app=()=>installed;
  const apple=/iPad|iPhone|iPod/i.test(navigator.userAgent)||(/Mac/.test(navigator.platform)&&navigator.maxTouchPoints>1);
  const dialog=d.createElement('dialog');
  dialog.id='displayGuide';
  dialog.innerHTML='<h2>Play full screen</h2><p></p><button type="button">Got it</button>';
  d.body.append(dialog);
  dialog.querySelector('button').onclick=()=>dialog.close();
  const sync=()=>{
    const active=nativeActive(d);
    for(let b of d.querySelectorAll('[data-game="full"],[data-do="full"]')){
      b.title=active?'Exit fullscreen':'Fullscreen';
      b.setAttribute('aria-label',b.title);
      b.setAttribute('aria-pressed',String(active));
    }
  };
  const fallback=()=>{
    if(app()){toast('The game already fills your app window.');return}
    if(dialog.open)return;
    onPause();
    dialog.querySelector('p').textContent=apple?
      'This browser limits fullscreen for games. In Safari, choose Share, then Add to Home Screen. Enable Open as Web App if shown. Launch Apex GP from the new icon to play without the browser toolbar.':
      'This browser blocked fullscreen. Open the game directly in your browser and tap Fullscreen again, or install Apex GP from your browser menu.';
    if(dialog.showModal)dialog.showModal();else dialog.setAttribute('open','');
  };
  // Esc means "back" in this game. Chrome and Edge let a page keep the key while in full screen.
  // Other browsers always leave full screen on Esc: then the game goes one step back and returns to full screen with the next click or key.
  let wanted=false,again=false,escAt=0,lastExit=-1e9;
  const hold=()=>{try{navigator.keyboard?.lock?.(['Escape'])?.catch?.(()=>{})}catch{}};
  const free=()=>{try{navigator.keyboard?.unlock?.()}catch{}};
  addEventListener('keydown',e=>{if(e.code==='Escape')escAt=performance.now()},true);
  const restore=async e=>{
    if(!again||e.code==='Escape'||e.code==='KeyF')return;again=false;
    if(nativeActive(d))return;if(await toggleNative(d)==='entered'){hold();if(isPhone())try{await screen.orientation.lock('landscape')}catch{}}else wanted=false;
  };
  for(const e of ['pointerup','keydown'])addEventListener(e,restore,true);
  const changed=()=>{
    sync();
    if(nativeActive(d)){hold();return}
    free();if(!wanted||d.hidden)return;
    const now=performance.now();
    if(now-lastExit<4000){wanted=again=false;toast('Full screen is off');return}
    lastExit=now;again=true;if(now-escAt>400)back();escAt=now;
    toast(isTouchScreen()?'Tap to go back to full screen':'Next click returns to full screen. Press F to leave it.');
  };
  for(let e of ['fullscreenchange','webkitfullscreenchange'])d.addEventListener(e,changed);
  for(let e of ['fullscreenerror','webkitfullscreenerror'])d.addEventListener(e,fallback);
  // Some viewers show only black in full screen. The first time, leave it again unless the player can see it and taps.
  const seen=v=>{try{if(v===undefined)return localStorage.getItem('apexFull7');localStorage.setItem('apexFull7',v)}catch{}return null};
  let guard=null;
  const keep=()=>{
    if(!isTouchScreen()||seen()==='ok'||guard)return;
    const bar=d.createElement('div');bar.id='keepfull';bar.innerHTML='<b>Full screen is on</b><span>Tap anywhere to keep it</span><i></i>';d.body.append(bar);
    const stop=ok=>{clearTimeout(guard);guard=null;bar.remove();removeEventListener('pointerdown',yes,true);if(ok)seen('ok');else{seen('no');wanted=false;if(nativeActive(d))toggleNative(d);toast('Full screen switched off again')}};
    const yes=()=>stop(true);guard=setTimeout(()=>stop(false),6500);setTimeout(()=>guard&&addEventListener('pointerdown',yes,true),350);
  };
  async function toggle(){
    if(inApp()){outside('full');return}
    if(again){again=wanted=false;toast('Full screen is off');return}
    const leaving=nativeActive(d);wanted=!leaving;
    const state=await toggleNative(d);
    if(state==='entered'){keep();hold()}else if(state==='unsupported')wanted=false;
    if(state==='unsupported')fallback();
    sync();
  }
  // Landscape by default on phones. Browsers only allow turning the picture while in full screen.
  async function landscape(){
    if(!isPhone()||inApp())return false;
    try{
      if(!nativeActive(d)&&!app()){if(seen()==='no')return false;wanted=true;if(await toggleNative(d)!=='entered'){wanted=false;return false}keep()}
      sync();await screen.orientation.lock('landscape');return true;
    }catch{return false}
  }
  const resize=()=>{
    const vv=window.visualViewport;
    root.style.setProperty('--height',Math.round(vv?.height||window.innerHeight)+'px');
    root.style.setProperty('--width',Math.round(vv?.width||window.innerWidth)+'px');
  };
  // iPhone apps report the old size for a moment after opening or turning.
  for(const e of ['pageshow','orientationchange'])addEventListener(e,()=>{for(const ms of [60,350,1000])setTimeout(resize,ms)});
  window.visualViewport?.addEventListener('resize',resize);
  window.addEventListener('resize',resize);
  resize();
  return {toggle,sync,installed,escaped:()=>performance.now()-escAt<400,dialog,landscape,canTurn:()=>!inApp()&&seen()!=='no'&&!!screen.orientation?.lock&&(d.fullscreenEnabled||app())};
}

