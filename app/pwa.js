(function () {
  const el = id => document.getElementById(id)

  // Tela de abertura: some quando o app desenha, e explica se ele não abrir.
  window.addEventListener('app-aberto', () => { el('abrindo').hidden = true; clearTimeout(demora) })
  const demora = setTimeout(() => { el('abrindo-texto').textContent = 'Está demorando. Confira a internet e abra de novo.' }, 30000)

  // A versão nova vale na próxima abertura; recarregar agora apagaria o que a pessoa digita.
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    navigator.serviceWorker.register('service-worker.js', { updateViaCache: 'none' }).then(registro => {
      document.addEventListener('visibilitychange', () => { if (!document.hidden) registro.update().catch(() => {}) })
    }).catch(e => console.warn('Sem suporte offline:', e))
  }

  window.compartilharTexto = texto => {
    if (navigator.share) return void navigator.share({ text: texto }).catch(() => {})
    location.href = 'https://wa.me/?text=' + encodeURIComponent(texto)
  }
})()
