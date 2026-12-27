// Install, offline, update and keep-screen-awake support. Does not touch game logic.
const bar=document.createElement('div');bar.id='pwaBar';
bar.innerHTML='<button type="button" hidden>Install app</button><button type="button" hidden>Update game</button>';
document.body.append(bar);
const [install,update]=bar.children;
let prompt;
addEventListener('beforeinstallprompt',e=>{e.preventDefault();prompt=e;install.hidden=false});
addEventListener('appinstalled',()=>install.hidden=true);
install.onclick=async()=>{if(!prompt)return;const p=prompt;prompt=null;install.hidden=true;await p.prompt()};

if('serviceWorker' in navigator){
  const had=!!navigator.serviceWorker.controller;let asked=false;
  navigator.serviceWorker.register('sw.js').then(reg=>{
    const offer=worker=>{if(!worker||!had)return;update.hidden=false;update.onclick=()=>{asked=true;worker.postMessage('skip')}};
    offer(reg.waiting);
    reg.addEventListener('updatefound',()=>{const w=reg.installing;w.addEventListener('statechange',()=>{if(w.state==='installed')offer(w)})});
  }).catch(err=>console.warn('Offline mode unavailable',err));
  navigator.serviceWorker.addEventListener('controllerchange',()=>{if(asked)location.reload()});
}

let lock=null,pending=false;
async function awake(){
  const racing=document.body.dataset.page==='race'&&!document.hidden;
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
