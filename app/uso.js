/**
 * Conta os iPhones que usam o app, como `Uso.kt` faz no Android: um código sorteado, a versão e o evento, nada da
 * conta nem do ponto. O outro lado está em `uso/planilha.gs`.
 */
window.uso = (function () {
  const PLANILHA = 'https://script.google.com/macros/s/AKfycbzaTfc9zLgLeJanrzckIp7tkOWb81MOBNf7D2FUgGFiC8WMda9A5CuYvYqiwUasBIrGtQ/exec'
  const PREFIXO = 'meuponto.uso.'
  const versao = document.querySelector('meta[name=versao]').content
  // O iPad se apresenta como Mac. Só o app da Tela de Início conta: o Safari guarda os dados à parte, e a
  // mesma pessoa viraria dois aparelhos.
  const aparelho = /iPhone|iPod/.test(navigator.userAgent) ? 'iPhone' : /iPad|Macintosh/.test(navigator.userAgent) ? 'iPad' : ''
  const conta = navigator.standalone === true && !!aparelho && /^\d+\.\d+\.\d+$/.test(versao)
  let fila = Promise.resolve()

  /** Cada evento vai uma vez por dia, e a instalação uma vez só. Se não chegar, fica para a próxima. */
  async function mandar(eventos) {
    const dia = new Date().toLocaleDateString('sv-SE')
    const novos = eventos.filter(e => { const em = localStorage.getItem(PREFIXO + e); return !em || (e !== 'instalou' && em !== dia) })
    if (!novos.length) return
    let celular = localStorage.getItem(PREFIXO + 'celular')
    if (!celular) localStorage.setItem(PREFIXO + 'celular', celular = crypto.randomUUID())
    const r = await fetch(PLANILHA, { method: 'POST', body: new URLSearchParams({ celular, versao, eventos: novos.join(','), aparelho }) })
    // O Google responde 200 também nas páginas de erro.
    if (await r.text() !== 'ok') throw new Error('a planilha recusou')
    novos.forEach(e => localStorage.setItem(PREFIXO + e, dia))
  }

  /** O service worker anota os avisos que chegam com o app fechado; aqui eles entram na conta. */
  async function comAvisos(eventos) {
    const notas = await caches.open('uso')
    const chegou = await notas.match('aviso')
    await mandar(chegou ? [...eventos, 'aviso'] : eventos)
    if (chegou) await notas.delete('aviso')
  }

  return {
    contar(eventos) {
      if (conta) fila = fila.then(() => comAvisos(eventos.split(','))).catch(e => console.warn('Uso:', e))
    },
  }
})()
