const CACHE = 'shiguang-web-v1.2.4';
const SHELL = [
  './', 'index.html', 'style.css', 'app.mjs', 'android-platform.mjs', 'views.mjs', 'icons.mjs', 'data.mjs', 'calendar.mjs',
  'flow-views.mjs', 'media.mjs', 'ui-controls.mjs', 'places.mjs', 'assets/regions-cn.json', 'recognize.mjs', 'recognition-worker.js', 'photo-worker.js', 'manifest.webmanifest',
  ...['icon.svg','icon-192.png','icon.png','sprig.webp','camellia.webp','cat.webp','cat-square.webp','ginkgo.webp','sparrow.webp',
    'sky.webp','rose.webp','hydrangea.webp','pansy.webp','red-camellia.webp','park.webp','memory.webp'].map(name => 'assets/' + name),
  'vendor/exifr.min.js',
  ...['index.js','jsonparser.js','tokenizer.js','tokenparser.js','utils/utf-8.js','utils/bufferedString.js','utils/cloneParsedElementInfo.js',
    'utils/types/tokenType.js','utils/types/stackElement.js','utils/types/parsedTokenInfo.js','utils/types/parsedElementInfo.js','utils/types/jsonTypes.js']
    .map(name => 'vendor/streamparser/' + name)
];
const MODELS = [
  'vendor/tf.min.js', 'vendor/nature/general.tflite',
  ...['plant','bird','insect'].flatMap(kind => ['vendor/nature/' + kind + '.tflite', 'vendor/nature/' + kind + '.txt']),
  'vendor/tflite/tf-tflite.min.js', 'vendor/flowers/model.tflite',
  ...['tflite_web_api_cc.js','tflite_web_api_cc.wasm','tflite_web_api_cc_simd.js','tflite_web_api_cc_simd.wasm']
    .map(name => 'vendor/tflite/wasm/' + name)
];
self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll(SHELL);
    await Promise.allSettled(MODELS.map(path => cache.add(path)));
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith('shiguang-web-') && key !== CACHE) await caches.delete(key);
    }
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    if (request.mode === 'navigate') {
      try { return await fetch(request); }
      catch { return (await cache.match('./')) || Response.error(); }
    }
    const saved = await cache.match(request);
    if (saved) return saved;
    const response = await fetch(request);
    if (response.ok) await cache.put(request, response.clone());
    return response;
  })());
});
self.addEventListener('notificationclick', event => {
  event.notification.close();
  event.waitUntil(clients.openWindow(new URL('#memories', self.registration.scope).href));
});

