// O deploy troca a versão; cada versão tem seu cache, e a ativação apaga os anteriores.
const CACHE = 'meuponto-604989fdeadf'
const BASICO = ['./', 'pwa.js', 'cofre.js', 'avisos.js', 'uso.js', 'icones/icone-192.png']
// O mesmo texto de avisos/worker.js: o teste não entra na contagem de avisos recebidos.
const TESTE = 'É assim que os avisos do ponto vão chegar.'

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(BASICO.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()))
})

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(nomes => Promise.all(nomes.filter(n => n.startsWith('meuponto-') && n !== CACHE).map(n => caches.delete(n))))
    .then(() => self.clients.claim()))
})

self.addEventListener('push', e => {
  // O iPhone cancela a assinatura de quem recebe push e não mostra nada.
  const corpo = e.data?.text() || 'Abra o app para conferir seu ponto.'
  const mostrar = self.registration.showNotification('Meu Ponto', { body: corpo, icon: 'icones/icone-192.png', lang: 'pt-BR' })
  // Nota para uso.js, que só roda com o app aberto.
  const anotar = corpo === TESTE ? null : caches.open('uso').then(c => c.put('aviso', new Response('')))
  e.waitUntil(Promise.all([mostrar, anotar]))
})

self.addEventListener('notificationclick', e => {
  e.notification.close()
  e.waitUntil(clients.matchAll({ type: 'window' }).then(janelas => {
    const aberta = janelas.find(j => j.url.startsWith(self.registration.scope))
    return aberta ? aberta.focus() : clients.openWindow('./')
  }))
})

self.addEventListener('fetch', e => {
  const { request } = e
  // Só os arquivos do app. As consultas ao ponto vão direto e nunca ficam no cache.
  if (request.method !== 'GET' || !request.url.startsWith(self.registration.scope)) return
  e.respondWith(responder(request))
})

// Rede primeiro: com internet, a versão é sempre a publicada; sem internet, vale a última que abriu.
async function responder(request) {
  const cache = await caches.open(CACHE)
  // Os .wasm têm o hash no nome: se o nome é o mesmo, o conteúdo também é.
  if (request.url.endsWith('.wasm')) {
    const guardado = await cache.match(request)
    if (guardado) return guardado
  }
  try {
    const resposta = await fetch(request, { cache: request.url.endsWith('.wasm') ? 'default' : 'no-cache' })
    if (resposta.ok) await cache.put(request, resposta.clone())
    return resposta
  } catch (erro) {
    const guardado = await cache.match(request, { ignoreSearch: true }) || (request.mode === 'navigate' && await cache.match('./'))
    if (guardado) return guardado
    throw erro
  }
}
