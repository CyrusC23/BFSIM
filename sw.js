// sw.js - V5 focused fix cache. Network-first so APK/WebView updates are not held by old UI files.
const CACHE_NAME = 'geo-sandbox-v5-focused-v225';
const SHELL = ["./", "./index.html", "./manifest.json", "./icon.svg", "./display-geometry.js", "./topology.js?v=214", "./matchup-data.js?v=214", "./matchup.js?v=219", "./game-resource.js?v=214", "./frontline-orders.js?v=216", "./replay-capital.js?v=214", "./simulation-sync.js?v=225", "./landing.js?v=219", "./region-shape.js?v=214", "./integration.js", "./v98-integration.css", "./tno-relief-data-1-1.js?v=214", "./tno-relief-data-1-2.js?v=214", "./tno-relief-data-1-3.js?v=214", "./tno-relief-data-1-4.js?v=214", "./tno-relief-data-1-5.js?v=214", "./tno-relief-data-2-1.js?v=214", "./tno-relief-data-2-2.js?v=214", "./tno-relief-data-2-3.js?v=214", "./tno-relief-data-2-4.js?v=214", "./tno-relief-data-2-5.js?v=214", "./tno-lakes.js", "./natural-earth-places.js?v=214", "./real-places.js?v=214", "./place-labels.js?v=214", "./tfr-country-names.js?v=214", "./caption-motion224.js?v=225", "./front-numbers217.js?v=225", "./satellite216.js?v=224", "./relief225.js?v=225", "./map-theme.js?v=225", "./video-version.js", "./video-presentation.js?v=214", "./tno-video.js?v=225", "./stage-video-viewer.js", "./v78-fast.js?v=225", "./geography-safe.js?v=214", "./index-DQqhXODT.css", "./v5-focused-fixes-v8.css", "./coast-safe-v214.js?v=214", "./v92-video-preview.css", "./tfr-theme.css?v=214", "./foundation.js", "./territory.js", "./history-audit.js", "./frontline-orders-ui.js?v=214", "./network179.js?v=217", "./world180.js?v=214", "./grid178.js?v=214", "./front179.js?v=216", "./alignment221.js?v=221", "./fill180.js?v=215", "./motion192.js?v=225", "./live194.js?v=220", "./edge191.js?v=214", "./roadui.js?v=215", "./export195.js?v=225", "./film179.js?v=214", "./integration-ui.js?v=225", "./index-v5fix4.js?v=222"];
self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll(SHELL.filter(path=>!path.includes("tno-relief-data-")))).then(()=>self.skipWaiting()));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('geo-sandbox-v5-focused-') && k !== CACHE_NAME).map(k => caches.delete(k)))).then(()=>self.clients.claim()));
});
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin || url.pathname.includes('/api/')) return;
  // Clone before returning the response: its body may be consumed immediately.
  const network = fetch(event.request).then(r=>{
    if(r.status===408||r.status===429||r.status>=500)throw Error('Temporary origin failure');
    return r;
  });
  const cacheWrite = network.then(response => {
    if (!response || response.status !== 200) return;
    const copy = response.clone();
    return caches.open(CACHE_NAME).then(cache => cache.put(event.request, copy));
  }).catch(() => {});
  event.waitUntil(cacheWrite);
  event.respondWith(network.catch(async () => {
    // Never read resources from an old version or unrelated application cache.
    const cache = await caches.open(CACHE_NAME);
    const hit = await cache.match(event.request);
    if (hit) return hit;
    if (event.request.mode === 'navigate') {
      const page = await cache.match('./index.html');
      if (page) return page;
    }
    return new Response('Resource unavailable offline', {status:503, headers:{'Content-Type':'text/plain; charset=utf-8'}});
  }));
});
