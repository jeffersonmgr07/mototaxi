// Cache only the test shell. Auth, API, navigation queries and the demo bypass this handler.
const version="mototaxi-shell-36"
const shell=['ui.js','care.js','countries.js','download-host.js','driver.js','market.js','fleet.js','territory.js','service.js','city.js','steps.js','city.css','leaflet.js','leaflet.css','index.html','valle.svg','icon-192.png','icon-512.png','piloto.html','piloto.js','session.js','icon.svg','manifest.webmanifest'].map(p=>new URL(p,self.registration.scope).href)
self.addEventListener('install',e=>e.waitUntil(caches.open(version).then(c=>c.addAll(shell))))
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(
 keys.filter(k=>k.startsWith('mototaxi-shell-')&&k!==version).map(k=>caches.delete(k))
))))
self.addEventListener('fetch',e=>{
 if(e.request.method==='GET'&&shell.includes(e.request.url))
  e.respondWith(fetch(e.request).catch(()=>caches.open(version).then(c=>c.match(e.request))))
})
