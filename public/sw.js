// Guarda o app no celular para abrir mesmo sem internet.
// Chamadas à Microsoft (login e planilha) nunca passam pelo cache.
const CACHE = 'acertos-v2'

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(['./', './index.html'])))
  self.skipWaiting()
})

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
  )
  self.clients.claim()
})

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url)
  if (e.request.method !== 'GET' || url.origin !== self.location.origin) return
  // Rede primeiro; se falhar, usa o que estiver guardado.
  e.respondWith(
    fetch(e.request)
      .then((resp) => {
        const copia = resp.clone()
        caches.open(CACHE).then((c) => c.put(e.request, copia))
        return resp
      })
      .catch(() => caches.match(e.request).then((r) => r || caches.match('./index.html')))
  )
})
