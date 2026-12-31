// Change VERSION on every release so players are offered the update.
const VERSION='apex-gp-9.1.0';
const FILES=["./","invite.js","preview.css","lib/QR-LICENSE.txt","season.js","strategy.js","pit.css","shot-wide.jpg","shot-tall.jpg","crew.js","view.css", "cars.js", "garage.css", "grid-soft.webp", "fleet.bin", "safety.bin","amg.bin","lib/AMG-LICENSE.txt", "carmodel.js", "circuit.js", "formula.js", "fx.js", "game.webmanifest", "gantry.js", "grid.webp", "icon-180.png", "icon-192.png", "icon-512.png", "icon-maskable.png", "icons.js", "index.html", "lib/THREE-LICENSE.txt", "lib/barlow-LICENSE.txt", "lib/barlow-condensed-LICENSE.txt", "lib/barlow-condensed-latin-700-normal.woff2", "lib/barlow-latin-500-normal.woff2", "lib/barlow-latin-700-normal.woff2", "lib/exo-2-LICENSE.txt", "lib/exo-2-latin-800-italic.woff2", "lib/exo-2-latin-900-italic.woff2", "lib/peerjs-LICENSE.txt", "lib/peerjs.js", "lib/three.js", "main.js", "mark.svg", "mobile.css", "mobile.js", "mountains.webp", "net.js", "particles.js", "phone.css", "post.js", "pwa.js", "race.css", "rear.webp", "relay.js", "replay.js", "rooms-core.js", "showroom.js", "simulation.js", "sky.js", "software.js", "style.css", "telemetry.js", "tracks.js", "wheel.bin", "world.js"];
// Without these the game cannot start. The rest may fail on a weak connection and is fetched again when it is needed.
const CORE=/^(\.\/|index\.html|.*\.(js|css))$/;
addEventListener('install',e=>e.waitUntil(caches.open(VERSION).then(async c=>{
  const get=f=>new Request(f,{cache:'reload'});
  await c.addAll(FILES.filter(f=>CORE.test(f)).map(get));
  await Promise.allSettled(FILES.filter(f=>!CORE.test(f)).map(f=>c.add(get(f))));
})));
addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(n=>n.startsWith('apex-gp-')&&n!==VERSION).map(n=>caches.delete(n)))).then(()=>clients.claim())));
addEventListener('message',e=>{if(e.data==='skip')skipWaiting()});
addEventListener('fetch',e=>{
  const req=e.request,url=new URL(req.url);
  if(req.method!=='GET'||url.origin!==location.origin||url.pathname.endsWith('/online.json')||req.headers.has('range'))return;
  e.respondWith((async()=>{
    const c=await caches.open(VERSION);
    // Every address inside the game is the same page.
    const page=req.mode==='navigate',hit=await c.match(req,{ignoreSearch:true})||page&&await c.match('index.html');
    if(hit)return hit;
    const r=await fetch(req);
    if(r.ok&&/\.(bin|webp|png|woff2|jpg)$/.test(url.pathname))c.put(req,r.clone()).catch(()=>{});
    return r;
  })());
});
