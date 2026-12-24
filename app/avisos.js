/** Assina as notificações e entrega ao serviço de avisos (avisos/worker.js) a sessão do dia. */
window.avisos = (function () {
  const meta = nome => document.querySelector(`meta[name=${nome}]`).content
  const suporta = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window && !!meta('chave-push')
  const ID = 'meuponto.avisos.id', ULTIMO = 'meuponto.avisos.ultimo'
  const REENVIAR_APOS = 6 * 3600 * 1000
  let inscricao = null, falhou = false, ativando = false, avisar = () => {}, fila = Promise.resolve()

  const bytes = t => Uint8Array.from(atob(t.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0))
  const base64 = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')

  function estado() {
    if (!suporta) return 'sem-suporte'
    if (Notification.permission === 'denied') return 'negado'
    if (inscricao) return 'ligado'
    if (ativando) return 'ativando'
    return falhou ? 'falhou' : 'pedir'
  }

  /** Só recupera a assinatura que já existe; pedir a permissão exige um toque. */
  async function preparar() {
    if (!suporta || Notification.permission !== 'granted') return
    try {
      const registro = await navigator.serviceWorker.getRegistration()
      inscricao = await registro?.pushManager.getSubscription() ?? null
      // A permissão continua, mas o navegador descartou a assinatura ou a chave do serviço mudou: refaz.
      if (!inscricao || base64(inscricao.options.applicationServerKey) !== meta('chave-push')) ativar()
    } catch (e) { console.warn('Avisos:', e) }
  }

  async function ativar() {
    falhou = false
    try {
      // O pedido vem antes de qualquer espera: o iPhone só o aceita logo depois do toque.
      if (await Notification.requestPermission() === 'granted') {
        // A primeira assinatura pode levar vários segundos.
        ativando = true
        avisar()
        const registro = await navigator.serviceWorker.ready
        const antiga = await registro.pushManager.getSubscription()
        if (antiga && base64(antiga.options.applicationServerKey) !== meta('chave-push')) await antiga.unsubscribe()
        inscricao = await registro.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(meta('chave-push')) })
        localStorage.removeItem(ULTIMO)
      }
    } catch (e) {
      console.warn('Avisos:', e)
      falhou = true
    }
    ativando = false
    avisar()
  }

  async function mandar(dados) {
    let id = localStorage.getItem(ID)
    if (!id) localStorage.setItem(ID, id = crypto.randomUUID())
    const r = await fetch(meta('servidor') + 'avisos', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id, dados }) })
    if (!r.ok) throw new Error(`HTTP ${r.status}`)
  }

  const emFila = tarefa => { fila = fila.then(tarefa).catch(e => console.warn('Avisos:', e)) }

  return {
    estado, preparar, ativar,
    aoMudar(f) { avisar = f },
    /** O app chama a cada consulta; só sai daqui o que mudou, ou o mesmo depois de algumas horas. */
    entregar(json) {
      const { teste, ...recado } = JSON.parse(json)
      emFila(async () => {
        const { endpoint, keys } = inscricao.toJSON()
        const dados = { ...recado, inscricao: { endpoint, p256dh: keys.p256dh, auth: keys.auth } }
        const resumo = base64(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(dados))))
        const [ultimo, em] = (localStorage.getItem(ULTIMO) || '').split(' ')
        if (!teste && ultimo === resumo && Date.now() - em < REENVIAR_APOS) return
        await mandar({ ...dados, teste })
        localStorage.setItem(ULTIMO, `${resumo} ${Date.now()}`)
      })
    },
    /**
     * Saiu da conta: o serviço esquece este aparelho. Sem internet, a assinatura cancelada já faz o push
     * recusar o próximo aviso, e o serviço esquece aí. `avisar` faz o app chamar de novo; por isso só na mudança.
     */
    parar() {
      emFila(async () => {
        if (inscricao) {
          const antiga = inscricao
          inscricao = null
          await antiga.unsubscribe()
          avisar()
        }
        if (!localStorage.getItem(ID)) return
        await mandar(null)
        localStorage.removeItem(ID)
        localStorage.removeItem(ULTIMO)
      })
    },
  }
})()
