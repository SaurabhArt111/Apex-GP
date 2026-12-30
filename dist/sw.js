// Change VERSION on every release so players are offered the update.
const VERSION='apex-gp-8.1.1';
const FILES=["./","invite.js","preview.css","lib/QR-LICENSE.txt","season.js","crew.js","view.css", "cars.js", "garage.css", "grid-soft.webp", "fleet.bin", "safety.bin","amg.bin","lib/AMG-LICENSE.txt", "carmodel.js", "circuit.js", "formula.js", "fx.js", "game.webmanifest", "gantry.js", "grid.webp", "icon-180.png", "icon-192.png", "icon-512.png", "icon-maskable.png", "icons.js", "index.html", "lib/THREE-LICENSE.txt", "lib/barlow-LICENSE.txt", "lib/barlow-condensed-LICENSE.txt", "lib/barlow-condensed-latin-700-normal.woff2", "lib/barlow-latin-500-normal.woff2", "lib/barlow-latin-700-normal.woff2", "lib/exo-2-LICENSE.txt", "lib/exo-2-latin-800-italic.woff2", "lib/exo-2-latin-900-italic.woff2", "lib/peerjs-LICENSE.txt", "lib/peerjs.js", "lib/three.js", "main.js", "mark.svg", "mobile.css", "mobile.js", "mountains.webp", "net.js", "particles.js", "phone.css", "post.js", "pwa.js", "race.css", "rear.webp", "relay.js", "replay.js", "rooms-core.js", "showroom.js", "simulation.js", "sky.js", "software.js", "style.css", "telemetry.js", "tracks.js", "wheel.bin", "world.js"];
addEventListener('install',e=>e.waitUntil(caches.open(VERSION).then(c=>c.addAll(FILES.map(f=>new Request(f,{cache:'reload'}))))));
addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(n=>n.startsWith('apex-gp-')&&n!==VERSION).map(n=>caches.delete(n)))).then(()=>clients.claim())));
addEventListener('message',e=>{if(e.data==='skip')skipWaiting()});
addEventListener('fetch',e=>{
  const req=e.request;
  if(req.method!=='GET'||new URL(req.url).origin!==location.origin)return;
  e.respondWith(caches.open(VERSION).then(c=>c.match(req,{ignoreSearch:true})).then(hit=>hit||fetch(req).then(r=>{if(r.ok&&/car-\w+\.bin$/.test(req.url)){const copy=r.clone();caches.open(VERSION).then(c=>c.put(req,copy))}return r})));
});
