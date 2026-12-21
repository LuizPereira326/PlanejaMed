'use strict'

const textarea = document.getElementById('origins')
const save = document.getElementById('save')
const saveMsg = document.getElementById('saveMsg')
const status = document.getElementById('status')

async function send(message) {
  try {
    return await browser.runtime.sendMessage(message)
  } catch (e) {
    return null
  }
}

async function refresh() {
  const config = await send({ type: 'ext:get-config' })
  if (!config) {
    status.innerHTML = '<span class="dot"></span>Não consegui falar com a extensão. Reabra esta página.'
    return
  }
  if (textarea && !textarea.dataset.touched) {
    textarea.value = (config.origins || []).join('\n')
    textarea.dataset.touched = '1'
  }
  const session = config.session
  status.innerHTML = session
    ? `<span class="dot on"></span>Acompanhamento em andamento: ${escapeHtml(session.discipline || 'aula')}${session.subject ? ' — ' + escapeHtml(session.subject) : ''} (${session.phase === 'active' ? 'ativo' : 'suspenso'}).`
    : '<span class="dot"></span>Nenhuma aula autorizada em andamento. Nada está sendo observado.'
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]))
}

if (textarea) {
  textarea.addEventListener('input', () => { textarea.dataset.touched = '1' })
}

save.addEventListener('click', async () => {
  const origins = textarea.value.split(/\r?\n/).map(line => line.trim()).filter(Boolean)
  try {
    const sites = origins.map(value => {
      const u = new URL(value)
      if (u.hostname.includes('*') || u.username || u.password || !['/','/*'].includes(u.pathname) || u.search || u.hash) throw Error()
      return u.protocol+'//'+u.hostname+'/*'
    })
    if (sites.length && !await browser.permissions.request({origins:sites})) throw Error()
  } catch { saveMsg.textContent = 'Confira os endereços e autorize o acesso. Use um domínio exato por linha.';return }
  const result = await send({ type: 'ext:save-origins', origins })
  if (result && result.ok) {
    saveMsg.textContent = `Salvo: ${result.origins.length} endereço(s) ativo(s).`
    textarea.value = result.origins.join('\n')
  } else {
    saveMsg.textContent = 'Não consegui salvar. Verifique os padrões de endereço.'
  }
  setTimeout(() => { saveMsg.textContent = '' }, 6000)
})

refresh()
setInterval(refresh, 5000)
