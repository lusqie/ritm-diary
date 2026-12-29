const CACHE = 'ritm-pwa-v7';
const base = self.registration.scope;
const files = [
  './catalog-v6.js?v=6', './i18n-v7.js?v=7', './app.js?v=7',
  './manifest-en.webmanifest', './manifest-uk.webmanifest',
  './', './index.html', './styles.css', './app.js', './manifest.webmanifest',
  './icon.svg', './icons/icon-192.png', './icons/icon-512.png',
  './icons/maskable-512.png', './icons/apple-touch.png', './photo-foods.js',
  './styles.css?v=4', './app.js?v=4', './photo-foods.js?v=4', './photo-v4.js?v=4',
  './photo-worker-v4.js?v=4', './photo-labels-v4.js', './photo-embeddings.json?v=4',
  './ai/ort.wasm.min.js', './ai/ort-wasm-simd-threaded.mjs'
  , './styles.css?v=5', './app.js?v=5', './photo-foods.js?v=5',
  './portion-v5.js?v=5', './photo-v5.js?v=5', './photo-worker-v5.js?v=5',
  './photo-background.json?v=5'
].map(path => new URL(path, base).href);
const known = new Set(files);
const runtimeFiles=new Set([new URL('./ai/ort-wasm-simd-threaded.wasm',base).href]);
self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll(files.map(url => new Request(url, { cache: 'reload' })));
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const name of await caches.keys()) {
      if (name.startsWith('ritm-pwa-') && name !== CACHE) await caches.delete(name);
    }
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', event => {
  const request = event.request;
  if(request.method==='GET' && runtimeFiles.has(request.url)){
    event.respondWith((async()=>{
      const cache=await caches.open('ritm-runtime-v4');
      const saved=await cache.match(request);
      if(saved)return saved;
      const response=await fetch(request);
      if(response.ok)try{await cache.put(request,response.clone())}catch{}
      return response;
    })());
    return;
  }
  if(request.method==='GET' && request.mode==='navigate' &&
     new URL(request.url).origin===new URL(base).origin &&
     new URL(request.url).pathname===new URL(base).pathname){
    event.respondWith((async()=>{
      const cache=await caches.open(CACHE);
      try{return await fetch(new Request(request,{cache:'no-cache'}))}
      catch{return await cache.match(new URL('./',base).href)||Response.error()}
    })());
    return;
  }
  if (request.method !== 'GET' || !known.has(request.url)) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const response = await fetch(request);
      if (response.ok) await cache.put(request, response.clone());
      return response;
    } catch {
      return await cache.match(request) || Response.error();
    }
  })());
});
