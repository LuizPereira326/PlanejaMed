/**
 * PlanejaMed — ponte entre a página e a extensão.
 * Executa apenas nos endereços do PlanejaMed configurados pelo estudante.
 * Não coleta nada por conta própria: apenas repassa mensagens.
 */
'use strict'

const PAGE_SOURCE = 'planejamed-page'
const EXT_SOURCE = 'planejamed-extension'
const ALLOWED_FROM_PAGE = new Set([
  'focus:hello', 'focus:start-session', 'focus:suspend-session', 'focus:resume-session',
  'focus:end-session', 'focus:correction', 'focus:ping', 'focus:revoke',
])

let port = null
const pageOrigin = location.origin
let leaving = false
window.addEventListener('pagehide',()=>{leaving=true;port?.disconnect();port=null})
window.addEventListener('pageshow',()=>{leaving=false;if(!port)connect()})

function connect() {
  try {
    port = browser.runtime.connect({ name: 'planejamed-focus' })
  } catch (e) {
    port = null
    return
  }
  port.onMessage.addListener(message => {
    if (leaving || !message || typeof message !== 'object' || message.to !== 'page') return
    if (message.type !== 'focus:status' && message.type !== 'focus:events' && message.type !== 'focus:idle') return
    window.postMessage({
      source: EXT_SOURCE,
      type: message.type,
      status: message.status,
      events: message.events,
      replay: message.replay === true,
      state: message.state,
      minutes: message.minutes,
    }, pageOrigin)
  })
  port.onDisconnect.addListener(() => { port = null; if (!leaving) window.postMessage({source:EXT_SOURCE,type:'focus:status',status:{connected:false}},pageOrigin) })
}

window.addEventListener('message', event => {
  if (leaving || event.source !== window || event.origin !== location.origin) return
  const data = event.data
  if (!data || typeof data !== 'object' || data.source !== PAGE_SOURCE) return
  if (typeof data.type !== 'string' || !ALLOWED_FROM_PAGE.has(data.type)) return
  if (!port) connect()
  if (!port) return
  const forward = { type: data.type }
  if (data.session && typeof data.session === 'object' && data.type === 'focus:start-session') {
    forward.session = {
      lessonId: String(data.session.lessonId || '').slice(0, 100),
      discipline: String(data.session.discipline || '').slice(0, 80),
      subject: data.session.subject == null ? null : String(data.session.subject).slice(0, 160),
      startedAt: Number.isFinite(data.session.startedAt) ? data.session.startedAt : Date.now(),
      keywords: data.session.keywords && typeof data.session.keywords === 'object'
        ? {
            topic: Array.isArray(data.session.keywords.topic) ? data.session.keywords.topic.slice(0, 40) : [],
            discipline: Array.isArray(data.session.keywords.discipline) ? data.session.keywords.discipline.slice(0, 20) : [],
            general: Array.isArray(data.session.keywords.general) ? data.session.keywords.general.slice(0, 60) : [],
          }
        : { topic: [], discipline: [], general: [] },
      materialDomains: Array.isArray(data.session.materialDomains) ? data.session.materialDomains.slice(0, 30) : [],
    }
  }
  if (data.type === 'focus:correction' && typeof data.domain === 'string') {
    forward.domain = data.domain.slice(0, 200)
    forward.category = String(data.category || '').slice(0, 30)
  }
  try { port.postMessage(forward) } catch (e) { connect() }
})

connect()
