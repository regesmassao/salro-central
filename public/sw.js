/* Salro Central — service worker (v3.3.16, OJO, login memorizado/Tela de Início).
   Network-first: com internet sempre a versão nova; sem internet abre a
   última cópia guardada (a sessão validada mora no localStorage e o
   AuthGate honra ela offline). NUNCA cacheia cross-origin (API de conta,
   pontes com chave na URL) nem método diferente de GET. */
const CACHE = 'salro-central-v3-3-16';
const SHELL = [
  '/salro-central/',
  '/salro-central/manifest.webmanifest',
  '/salro-central/icon-180.png',
  '/salro-central/icon-192.png',
  '/salro-central/icon-512.png',
  '/salro-central/icon.svg',
  '/salro-central/salro-mark-light.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then((cache) => Promise.allSettled(SHELL.map((u) => cache.add(u))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  if (new URL(req.url).origin !== self.location.origin) return;
  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((cache) => cache.put(req, copy)).catch(() => { /* cache cheio: segue com a rede */ });
        }
        return res;
      })
      .catch(() => caches.match(req).then((hit) => hit || caches.match('/salro-central/')))
  );
});
