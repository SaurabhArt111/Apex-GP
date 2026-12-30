// Install, offline, update and keep-screen-awake support for Android, iPhone, iPad, Windows, Mac, Linux and ChromeOS. Does not touch game logic.
const ua=navigator.userAgent,ios=/iPad|iPhone|iPod/i.test(ua)||(/Mac/.test(navigator.platform)&&navigator.maxTouchPoints>1),android=/Android/i.test(ua),mac=!ios&&/Mac/i.test(ua),windows=/Windows/i.test(ua);
const firefox=/Firefox|FxiOS/i.test(ua),edge=/Edg/i.test(ua),samsung=/SamsungBrowser/i.test(ua),safari=/Safari/i.test(ua)&&!/Chrom|CriOS|FxiOS|Edg|OPR|Android/i.test(ua);
const installed=!!navigator.standalone||['standalone','fullscreen','minimal-ui','window-controls-overlay'].some(m=>matchMedia('(display-mode: '+m+')').matches);
const web=/^https?:$/.test(location.protocol)&&self===top;
const bar=document.createElement('div');bar.id='pwaBar';
bar.innerHTML='<button type="button" hidden>Install app</button><button type="button" hidden>Update game</button>';
document.body.append(bar);
const [install,update]=bar.children;
let prompt=null,done=installed;
addEventListener('beforeinstallprompt',e=>{e.preventDefault();prompt=e;done=false;install.hidden=false;dispatchEvent(new Event('apexinstall'))});
addEventListener('appinstalled',()=>{done=true;prompt=null;install.hidden=true;dispatchEvent(new Event('apexinstall'))});
// iPhones never offer the installation by themselves, so the button opens the steps.
if(web&&ios&&!installed)install.hidden=false;
// What to press on this device, in its own words.
export function steps(){
  if(ios)return ['iPhone and iPad',[(safari?'Tap the Share button in Safari.':'Tap the Share button of this browser. If the next step is missing, open the game in Safari.'),'Choose Add to Home Screen.','Leave Open as Web App on, if it is shown, and tap Add.','Start Apex GP from its new icon. It fills the whole screen.']];
  if(android)return ['Android',[firefox?'Open the menu (three dots) in Firefox.':samsung?'Open the menu (three lines) in Samsung Internet.':'Open the menu (three dots) in Chrome.',firefox?'Tap Install, or Add app to Home screen.':samsung?'Tap Add page to, then Home screen.':'Tap Add to Home screen, then Install.','Start Apex GP from its new icon. It opens in landscape and without the address bar.']];
  if(mac&&safari)return ['Mac',['Open the File menu in Safari.','Choose Add to Dock (macOS Sonoma or newer).','Start Apex GP from the Dock.']];
  if(firefox)return [windows?'Windows':'Computer',['Firefox cannot install this game everywhere. Open it in Chrome or Edge.','Press the install icon in the address bar.','Start Apex GP like any other program.']];
  return [windows?'Windows':mac?'Mac':'Computer',[edge?'Open the menu (three dots) in Edge, then Apps.':'Press the install icon at the right end of the address bar.',edge?'Choose Install this site as an app.':'If it is missing, open the menu (three dots), then Cast, save and share, then Install page as app.','Start Apex GP from the '+(mac?'Dock or Launchpad':'Start menu or desktop')+'.']];
}
export async function open(){
  if(prompt){const p=prompt;prompt=null;install.hidden=true;await p.prompt();const r=await p.userChoice.catch(()=>null);if(r?.outcome==='accepted')done=true;dispatchEvent(new Event('apexinstall'));return}
  const [name,list]=steps(),secure=isSecureContext,d=document.createElement('dialog');d.className='outside install';
  d.innerHTML='<h2>Install Apex GP</h2>'+(secure?'<p>'+name+'. After this the game has its own icon and also starts without internet.</p><ol>'+list.map(x=>'<li>'+x+'</li>').join('')+'</ol>':'<p>Installing needs a secure address that starts with https. This one is '+location.host.replace(/[<>&"]/g,'')+'.</p>')+'<div><button class="yes">Got it</button></div>';
  d.querySelector('button').onclick=()=>d.close();d.onclose=()=>d.remove();d.onkeydown=e=>{if(e.code!=='Escape')e.stopPropagation()};document.body.append(d);d.showModal?d.showModal():d.setAttribute('open','');
}
install.onclick=open;
globalThis.apexApp={available:web,installed:()=>done,ready:()=>!!prompt,open};

const started=performance.now();
if('serviceWorker' in navigator){
  const had=!!navigator.serviceWorker.controller;let asked=false;
  const calm=()=>document.body.dataset.page==='home'&&!document.querySelector('dialog[open]')&&performance.now()-started<20000;
  navigator.serviceWorker.register('sw.js',{updateViaCache:'none'}).then(reg=>{
    // A new version is used at once when the game was only just opened. Later the player decides.
    const offer=worker=>{if(!worker||!had)return;const go=()=>{asked=true;worker.postMessage('skip')};if(calm())return go();update.hidden=false;update.onclick=go};
    offer(reg.waiting);
    reg.addEventListener('updatefound',()=>{const w=reg.installing;w.addEventListener('statechange',()=>{if(w.state==='installed')offer(w)})});
    let last=Date.now();document.addEventListener('visibilitychange',()=>{if(!document.hidden&&Date.now()-last>18e5){last=Date.now();reg.update().catch(()=>{})}});
  }).catch(err=>console.warn('Offline mode unavailable',err));
  navigator.serviceWorker.addEventListener('controllerchange',()=>{if(asked)location.reload()});
  // Ask the browser to keep the saved records and the offline copy.
  if(installed)navigator.storage?.persist?.().catch(()=>{});
}

let lock=null,pending=false;
async function awake(){
  // Also in the online room: a sleeping phone would close the room for everybody.
  const racing=['race','online','watch','replay'].includes(document.body.dataset.page)&&!document.hidden;
  if(pending)return;
  pending=true;
  try{
    if(racing&&(!lock||lock.released))lock=await navigator.wakeLock?.request('screen');
    else if(!racing&&lock){await lock.release();lock=null}
  }catch{}
  pending=false;
}
new MutationObserver(awake).observe(document.body,{attributes:true,attributeFilter:['data-page']});
document.addEventListener('visibilitychange',awake);
