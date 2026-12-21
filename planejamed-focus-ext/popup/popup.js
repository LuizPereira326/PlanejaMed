'use strict'

const statusEl = document.getElementById('status')
const endButton = document.getElementById('end')
const optionsButton = document.getElementById('options')
const versionEl = document.getElementById('version')

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]))
}

async function send(message) {
  try { return await browser.runtime.sendMessage(message) } catch (e) { return null }
}

async function refresh() {
  const config = await send({ type: 'ext:get-config' })
  if (!config) {
    statusEl.innerHTML = '<span class="dot"></span>Extensão em reinicialização. Feche e reabra este painel.'
    endButton.hidden = true
    return
  }
  if (config.version && versionEl) versionEl.textContent = 'PlanejaMed · v' + config.version
  const session = config.session
  if (session) {
    statusEl.innerHTML = `<span class="dot on"></span>Aula autorizada em andamento (${escapeHtml(session.discipline || 'aula')}${session.subject ? ' — ' + escapeHtml(session.subject) : ''}). O PlanejaMed está acompanhando o foco${session.phase === 'suspended' ? ' (suspenso durante a pausa)' : ''}.`
    endButton.hidden = false
  } else {
    statusEl.innerHTML = '<span class="dot"></span>Nenhuma aula autorizada em andamento. Nada está sendo observado agora.'
    endButton.hidden = true
  }
}

endButton.addEventListener('click', async () => {
  await send({ type: 'ext:end-session' })
  refresh()
})

optionsButton.addEventListener('click', () => {
  browser.runtime.openOptionsPage()
})

refresh()
