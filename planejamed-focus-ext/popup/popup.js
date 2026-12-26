'use strict'

const site = document.getElementById('site')
const enable = document.getElementById('authorize')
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
  const selected=site.value
  site.replaceChildren(...config.origins.map(origin=>new Option(origin,origin)))
  if(config.origins.includes(selected)) site.value=selected
  document.getElementById('site-label').hidden=config.origins.length<2
  const enabled=config.approved.includes(site.value)
  enable.hidden=enabled || !site.value
  endButton.hidden=!enabled
  if (session && enabled && session.origin===site.value) {
    statusEl.innerHTML = `<span class="dot on"></span>Aula autorizada em andamento (${escapeHtml(session.discipline || 'aula')}${session.subject ? ' — ' + escapeHtml(session.subject) : ''}). O PlanejaMed está acompanhando o foco${session.phase === 'suspended' ? ' (suspenso durante a pausa)' : ''}.`
    endButton.hidden = false
  } else {
    statusEl.textContent = !site.value ? 'Adicione o endereço em Opções e privacidade.' :
      enabled ? 'Autorizado. Aguardando uma aula no PlanejaMed. Se ela já começou, recarregue o site e retome a aula.' : 'Acompanhamento desligado. Autorize uma vez para iniciar junto com cada aula.'
  }
}

async function toggle(enabled) {
  enable.disabled=endButton.disabled=true
  const result=await send({type:'ext:authorize',origin:site.value,enabled})
  await refresh()
  enable.disabled=endButton.disabled=false
  if(!result?.ok) statusEl.textContent='Não foi possível salvar. Reabra a extensão.'
}
site.addEventListener('change',refresh)
enable.addEventListener('click',()=>toggle(true))
endButton.addEventListener('click',()=>toggle(false))
setInterval(()=>{if(!enable.disabled && document.activeElement!==site)refresh()},1500)

optionsButton.addEventListener('click', () => {
  browser.runtime.openOptionsPage()
})

refresh()
