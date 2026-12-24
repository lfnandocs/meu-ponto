/**
 * Segredos da conta, cifrados com uma chave que o navegador guarda e não deixa ler nem exportar. Copiar os dados
 * do site não revela a senha. `abrir` carrega tudo na memória; depois, ler e gravar são síncronos para o app.
 */
window.cofre = (function () {
  const memoria = {}
  let banco, chave, fila = Promise.resolve()

  const pedir = r => new Promise((ok, erro) => { r.onsuccess = () => ok(r.result); r.onerror = () => erro(r.error) })
  const tabela = modo => banco.transaction('cofre', modo).objectStore('cofre')

  async function abrir() {
    try {
      const abertura = indexedDB.open('meuponto', 1)
      abertura.onupgradeneeded = () => abertura.result.createObjectStore('cofre')
      banco = await pedir(abertura)
      chave = await pedir(tabela('readonly').get('chave'))
      if (!chave) {
        chave = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'])
        await pedir(tabela('readwrite').put(chave, 'chave'))
      }
      const guardado = await pedir(tabela('readonly').get('conta'))
      if (guardado) Object.assign(memoria, JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: guardado.iv }, chave, guardado.dados))))
    } catch (e) {
      // Navegação privada, por exemplo: vale só até fechar.
      console.warn('Cofre indisponível:', e)
      banco = null
    }
  }

  async function salvar() {
    if (!banco) return
    const iv = crypto.getRandomValues(new Uint8Array(12))
    const dados = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, chave, new TextEncoder().encode(JSON.stringify(memoria)))
    await pedir(tabela('readwrite').put({ iv, dados }, 'conta'))
  }

  return {
    abrir,
    ler: nome => memoria[nome] ?? null,
    gravar(nome, valor) {
      if (valor == null) delete memoria[nome]
      else memoria[nome] = valor
      // Em fila, para a gravação mais nova ser sempre a última.
      fila = fila.then(salvar).catch(e => console.warn('Cofre não gravou:', e))
    },
  }
})()
