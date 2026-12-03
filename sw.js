/* Fırsat Stüdyosu service worker: çevrimdışı kabuk + Android paylaşım hedefi */
const VERSION = 'fs-1.11.0';
const ASSETS = [
  './', './index.html', './app.css', './manifest.webmanifest',
  './js/main.js', './js/db.js', './js/stores.js', './js/format.js', './js/caption.js', './js/style.js',
  './js/prompts.js', './js/gemini.js', './js/resolver.js', './js/native.js',
  './js/tabs.js', './js/composer.js', './js/img.js', './js/share.js',
  './fonts/archivo-latin.woff2', './fonts/archivo-latin-ext.woff2',
  './icons/icon.svg', './icons/icon-192.png', './icons/icon-512.png', './icons/maskable-512.png',
  './icons/apple-touch-icon.png', './icons/favicon-32.png',
  './logolar/amazon-kare.png', './logolar/amazon-yatay.png', './logolar/gaminggen-kare.png', './logolar/hepsiburada-kare.png', './logolar/hepsiburada-yatay.png', './logolar/incehesap-kare.png', './logolar/n11-kare.png', './logolar/n11-yatay.png', './logolar/pckolik-kare.png', './logolar/pckolik-yatay.png', './logolar/tekno-yasam.webp',
];

self.addEventListener('install', (event) => {
  // Tarayıcının HTTP önbelleğini atla: yeni sürüm eski dosyalarla kurulmasın
  event.waitUntil(caches.open(VERSION).then((c) => c.addAll(ASSETS.map((u) => new Request(u, { cache: 'reload' })))));
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', (event) => {
  if (event.data === 'SKIP_WAITING') self.skipWaiting();
});

function openDB() {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open('firsat-studyo', 1);
    r.onupgradeneeded = () => {
      const db = r.result;
      if (!db.objectStoreNames.contains('kv')) db.createObjectStore('kv');
      if (!db.objectStoreNames.contains('history')) db.createObjectStore('history', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('shared')) db.createObjectStore('shared');
    };
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}

async function handleShare(request) {
  try {
    const fd = await request.formData();
    const files = fd.getAll('images').filter((f) => f && typeof f !== 'string' && f.size > 0);
    const data = {
      title: String(fd.get('title') || ''),
      text: String(fd.get('text') || ''),
      url: String(fd.get('url') || ''),
      files: files.map((f) => ({ blob: f, name: f.name || 'paylasilan.jpg', type: f.type || 'image/jpeg' })),
      at: Date.now(),
    };
    const db = await openDB();
    await new Promise((resolve, reject) => {
      const t = db.transaction('shared', 'readwrite');
      t.objectStore('shared').put(data, 'last');
      t.oncomplete = resolve;
      t.onerror = () => reject(t.error);
    });
  } catch (e) {
    // paylaşım okunamazsa yine de uygulamayı aç
  }
  return Response.redirect(new URL('./?share=1', self.registration.scope).href, 303);
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // Gemini API gibi dış istekler doğrudan gider
  // İndirme dosyaları (eklenti zip'i, APK) her zaman ağdan, olduğu gibi gelsin
  if (url.pathname.includes('/indir/') || /\.(zip|apk|crx)$/i.test(url.pathname)) return;
  if (req.method === 'POST' && url.pathname.endsWith('/share-target')) {
    event.respondWith(handleShare(req));
    return;
  }
  if (req.method !== 'GET') return;
  if (req.mode === 'navigate') {
    // Uygulama sayfası yalnızca kök adres ve index.html için önbellekten verilir; başka sayfalar ağdan gelir
    const scopePath = new URL(self.registration.scope).pathname;
    if (url.pathname !== scopePath && url.pathname !== scopePath + 'index.html') return;
    event.respondWith((async () => {
      const cached = await caches.match('./index.html', { ignoreSearch: true });
      if (cached) return cached;
      try { return await fetch(req); } catch { return new Response('Çevrimdışı', { status: 503 }); }
    })());
    return;
  }
  event.respondWith((async () => {
    const cached = await caches.match(req, { ignoreSearch: true });
    if (cached) return cached;
    const res = await fetch(req);
    if (res.ok && res.type === 'basic') {
      const copy = res.clone();
      caches.open(VERSION).then((c) => c.put(req, copy));
    }
    return res;
  })());
});
