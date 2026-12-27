// Works offline: fetch the newest files when online, otherwise use the saved copy.
const CACHE='expense-tracker-1.4',FILES=["./", "core.js", "icon-180.png", "icon-192.png", "icon-512.png", "icons.js", "index.html", "manifest.webmanifest", "style.css", "ui.js"];
self.addEventListener('install',e=>{self.skipWaiting();e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES)))});
self.addEventListener('activate',e=>e.waitUntil(clients.claim()));
self.addEventListener('fetch',e=>{if(e.request.method!=='GET'||!e.request.url.startsWith(self.registration.scope))return;
 e.respondWith(fetch(e.request).then(r=>{if(r.ok){const copy=r.clone();caches.open(CACHE).then(c=>c.put(e.request,copy))}return r}).catch(()=>caches.match(e.request,{ignoreSearch:true})))});
