/* Salro Central — service worker: rede primeiro, cache só do próprio app.
   Segurança (Etapa 5, 2026-12-25): nunca cachear cross-origin,
   ponte/API, resposta financeira ou URL com chave/token. Cache
   antigo é apagado na ativação; dados do usuário (localStorage)
   não são tocados. */
const CACHE = "salro-central-v3-3-4-2026-12-25";
const SHELL = [
  "./",
  "./index.html",
  "./app.js",
  "./gate.js",
  "./styles.css",
  "./manifest.webmanifest",
  "./icon.svg"
];
const SHELL_PATHS = new Set(SHELL.map((u) => new URL(u, self.registration.scope).pathname));
const SENSITIVE = ["key", "token", "chave", "senha", "password", "auth", "code"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then((cache) => cache.addAll(SHELL.map((u) => new Request(u, { cache: "reload" }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  // Fora do próprio app (ponte, API, CDN, vídeo): navegador resolve,
  // nada entra no Cache Storage.
  if (url.origin !== self.location.origin) return;
  if (SENSITIVE.some((p) => url.searchParams.has(p))) return;
  if (!SHELL_PATHS.has(url.pathname)) return;
  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok && res.type === "basic") {
          const copy = res.clone();
          caches.open(CACHE).then((cache) => cache.put(req, copy)).catch(() => {});
        }
        return res;
      })
      .catch(() => caches.match(req, { ignoreSearch: true })
        .then((hit) => hit || (req.mode === "navigate" ? caches.match("./index.html") : undefined)))
  );
});
