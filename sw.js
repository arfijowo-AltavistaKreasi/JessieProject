/* Jessie Page Builder — service worker
 * Naikkan CACHE_VERSION setiap ada perubahan file apa pun.
 */
const CACHE_VERSION = 21;
const CACHE_NAME = `jessie-builder-v${CACHE_VERSION}`;

const APP_SHELL = [
  './',
  './index.html',
  './manifest.json',
  './assets/styles-1.css',
  './assets/styles-2.css',
  './assets/styles-3.css',
  './assets/render.js',
  './assets/template-tanpa-foto.jpg',
  './assets/zip.js',
  './assets/app-part1.js',
  './assets/app-part2.js',
  './assets/app-part3.js',
  './assets/app-part4.js',
  './assets/app-part5.js',
  './icons/favicon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await cache.addAll(APP_SHELL.map((url) => new Request(url, { cache: 'reload' })));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(
      keys
        .filter((key) => key.startsWith('jessie-builder-') && key !== CACHE_NAME)
        .map((key) => caches.delete(key))
    );
    await self.clients.claim();
  })());
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;

  // Navigasi: utamakan jaringan agar versi terbaru cepat terlihat, lalu jatuh ke cache saat offline.
  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      try {
        const fresh = await fetch(request);
        if (fresh && fresh.ok) cache.put('./index.html', fresh.clone());
        return fresh;
      } catch (error) {
        const cached = (await cache.match(request)) || (await cache.match('./index.html')) || (await cache.match('./'));
        if (cached) return cached;
        return new Response(
          '<!DOCTYPE html><html lang="id"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Offline</title><body style="font-family:system-ui;background:#0c0a08;color:#eee4cd;padding:32px"><h1>Jessie Page Builder</h1><p>Aplikasi belum tersimpan untuk mode offline. Sambungkan internet lalu muat ulang halaman ini sekali.</p></body></html>',
          { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } }
        );
      }
    })());
    return;
  }

  // Aset lokal: cache-first, lalu simpan salinan baru.
  if (url.origin === self.location.origin) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      const cached = await cache.match(request);
      if (cached) return cached;
      try {
        const fresh = await fetch(request);
        if (fresh && fresh.ok) cache.put(request, fresh.clone());
        return fresh;
      } catch (error) {
        return new Response('', { status: 504, statusText: 'Offline' });
      }
    })());
    return;
  }

  // Google Fonts: simpan setelah berhasil dimuat agar tetap tersedia saat offline.
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      const cached = await cache.match(request);
      const network = fetch(request)
        .then((response) => {
          if (response && (response.ok || response.type === 'opaque')) {
            cache.put(request, response.clone()).catch(() => {});
          }
          return response;
        })
        .catch(() => null);
      if (cached) return cached;
      const fresh = await network;
      return fresh || new Response('', { status: 504, statusText: 'Offline' });
    })());
  }
});
