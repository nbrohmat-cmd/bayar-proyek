/* sw.js — service worker: aset statis cache-dulu + segarkan di latar; navigasi jaringan-dulu dengan cadangan offline.
   Permintaan ke Google Apps Script (API) TIDAK PERNAH di-cache. Naikkan VERSI setiap rilis. */
var VERSI = 'bp-1.6.0';
var ASET = ['./', './index.html', './manifest.json', './css/app.css?v=1.6.0', './js/config.js?v=1.6.0', './js/ikon.js?v=1.6.0', './js/hitung.js?v=1.6.0', './js/inti.js?v=1.6.0', './js/app.js?v=1.6.0',
  './js/hal-dasbor.js?v=1.6.0', './js/hal-kontrak.js?v=1.6.0', './js/hal-progres.js?v=1.6.0', './js/hal-pengajuan.js?v=1.6.0', './js/hal-harian.js?v=1.6.0', './js/hal-laporan.js?v=1.6.0', './js/hal-admin.js?v=1.6.0',
  './icons/icon-192.png', './icons/icon-512.png'];
self.addEventListener('install', function (e) { e.waitUntil(caches.open(VERSI).then(function (c) { return c.addAll(ASET); })); self.skipWaiting(); });
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (k) { return Promise.all(k.filter(function (x) { return x !== VERSI; }).map(function (x) { return caches.delete(x); })); }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (e) {
  var req = e.request, url = new URL(req.url);
  if (req.method !== 'GET') return;
  if (/script\.google(usercontent)?\.com$/.test(url.hostname) || url.hostname.indexOf('googleapis.com') > -1 && url.pathname.indexOf('/css') < 0 || url.hostname === 'accounts.google.com') return;   // API & login: langsung ke jaringan
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).then(function (r) { var c = r.clone(); caches.open(VERSI).then(function (x) { x.put('./index.html', c); }); return r; }).catch(function () { return caches.match('./index.html'); }));
    return;
  }
  /* config.js (alamat server) selalu diambil baru dari jaringan agar perubahan URL /exec langsung berlaku; cache hanya cadangan offline. */
  if (url.pathname.indexOf('/js/config.js') > -1) {
    e.respondWith(fetch(req, { cache: 'no-cache' }).then(function (r) { if (r && r.ok) { var c = r.clone(); caches.open(VERSI).then(function (x) { x.put(req, c); }); } return r; }).catch(function () { return caches.match(req); }));
    return;
  }
  e.respondWith(caches.match(req).then(function (hit) {
    var jar = fetch(req).then(function (r) { if (r && (r.ok || r.type === 'opaque')) { var c = r.clone(); caches.open(VERSI).then(function (x) { x.put(req, c); }); } return r; }).catch(function () { return hit; });
    return hit || jar;
  }));
});
