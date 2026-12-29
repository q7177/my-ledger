const PREFIX = 'jianji:' + self.registration.scope + ':';
const CACHE = PREFIX + 'v2';
const files = [
  './','./index.html','./style.css','./manifest.webmanifest',
  './icons/ledger.svg','./icons/192.png','./icons/512.png','./icons/empty.svg',
  './js/app.js','./js/ui.js','./js/analytics.js','./js/export.js','./js/model.js',
  './js/storage.js','./js/calc.js','./js/icons.js'
];
self.addEventListener('install', event => {
  event.waitUntil((async()=>{
    const cache = await caches.open(CACHE);
    await cache.addAll(files.map(path=>new Request(path,{cache:'reload'})));
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', event => {
  event.waitUntil((async()=>{
    const keys = await caches.keys();
    await Promise.all(keys.filter(k=>k.startsWith(PREFIX) && k!==CACHE).map(k=>caches.delete(k)));
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method!=='GET' || !request.url.startsWith(self.registration.scope)) return;
  event.respondWith((async()=>{
    const cache = await caches.open(CACHE);
    const hit = await cache.match(request,{ignoreSearch:true});
    if (hit) return hit;
    try { return await fetch(request); }
    catch {
      if (request.mode==='navigate') return cache.match('./index.html');
      return Response.error();
    }
  })());
});
