'use strict'
const version = browser.runtime.getManifest().version
const home = 'https://planejamed-github.vercel.app'
let origins = [], registrations = [], session = null, serial = 0
const ports = new Set()
const approved = new Set()
async function authorize(origin, enabled) {
  if (!origins.includes(origin)) return {ok:false}
  if (enabled) approved.add(origin)
  else approved.delete(origin)
  if (!enabled && session?.origin === origin) end()
  else notify()
  await browser.storage.local.set({approved:[...approved]})
  return {ok:true}
}
function originOf(value) {
  try {
    const u = new URL(value)
    if (u.hostname.includes('*') || u.username || u.password || (u.protocol !== 'https:' && !(u.protocol === 'http:' && ['localhost','127.0.0.1'].includes(u.hostname)))) return null
    return u.origin
  } catch { return null }
}
function status(port) {
  const s = session?.port === port ? session : null
  return {connected:true,authorized:approved.has(originOf(port.sender.url)),version,sessionActive:!!s,tracking:s?.phase === 'active',busy:!!session && !s,lessonId:s?.lessonId}
}
function send(port, payload) {
  try { port.postMessage({to:'page', status:status(port), ...payload}) } catch { closePort(port) }
}
function notify() {
  browser.browserAction.setBadgeText({text:session ? session.phase === 'active' ? 'ON' : 'Ⅱ' : ''})
  browser.browserAction.setBadgeBackgroundColor({color:'#087865'})
  for (const port of ports) send(port,{type:'focus:status'})
}
function end(stopped = false) {
  const old = session
  session = null
  serial++
  if (old && stopped) send(old.port,{type:'focus:status',status:{...status(old.port),stopped:true}})
  notify()
}
function closePort(port) {
  ports.delete(port)
  if (session?.port === port) end()
}
function emit(s, activity, changed) {
  if (s !== session || s.phase !== 'active') return
  if (!changed && s.last?.category === activity.category && s.last?.confidence === activity.confidence) return
  const event = {...activity,ts:Date.now(),type:changed?'tab':'url'}
  s.last = event
  s.events.push(event)
  if (s.events.length > 2000) s.events.shift()
  send(s.port,{type:'focus:events',events:[event]})
}
async function sample() {
  const s = session
  if (!s || s.phase !== 'active') return
  const ticket = ++serial
  try {
    const win = await browser.windows.get(s.windowId)
    const [tab] = win.focused && !win.incognito ? await browser.tabs.query({active:true,windowId:s.windowId}) : []
    const idle = await browser.idle.queryState(300)
    if (ticket !== serial || session !== s || s.phase !== 'active') return
    const changed = !!tab && s.tab != null && s.tab !== tab.id
    if (tab) {
      s.tab = tab.id
      if (tab.id !== s.port.sender.tab.id) s.lastExternal = tab.id
    }
    let a = classify(tab,s)
    if (idle === 'locked' || (idle === 'idle' && !tab?.audible && a.category === 'possible')) a = {category:'idle',confidence:'média'}
    if (s.idle !== idle) {
      s.idle = idle
      send(s.port,{type:'focus:idle',state:idle,minutes:idle === 'idle'?5:0})
    }
    if (idle !== 'locked' && tab && s.corrections.has(tab.id)) a = {category:s.corrections.get(tab.id),confidence:'alta'}
    emit(s,a,changed)
  } catch { if (ticket === serial) emit(s,{category:'unknown',confidence:'baixa'},false) }
}
browser.tabs.onActivated.addListener(info=>{if(info.windowId === session?.windowId) void sample()})
browser.tabs.onUpdated.addListener((id,info,tab)=>{
  if (!session || session.phase !== 'active' || tab.windowId !== session.windowId) return
  if (info.url) {
    session.corrections.delete(id)
    if (session.lastExternal === id) session.lastExternal = null
  }
  if (tab.active && (info.url || info.title || info.status === 'complete')) void sample()
})
browser.tabs.onRemoved.addListener(id=>{
  if (session?.port.sender.tab.id === id) end()
  else if (session) {
    session.corrections.delete(id)
    if (session.lastExternal === id) session.lastExternal = null
  }
})
browser.windows.onFocusChanged.addListener(sample)
browser.idle.onStateChanged.addListener(sample)
setInterval(()=>{
  if (!session) return
  if (Date.now() - session.beat > 45000) return end()
  void sample()
},5000)
browser.runtime.onConnect.addListener(port=>{
  const {tab,url} = port.sender
  const origin = originOf(url)
  if (port.name !== 'planejamed-focus' || !tab || tab.incognito || !origins.includes(origin) || originOf(tab.url) !== origin || new URL(url).pathname !== '/planejamed.html') return port.disconnect()
  ports.add(port)
  port.onDisconnect.addListener(()=>closePort(port))
  port.onMessage.addListener(m=>{
    if (!ports.has(port)) return
    const owner = session?.port === port
    if (m.type === 'focus:hello' || m.type === 'focus:ping') {
      if (owner) session.beat = Date.now()
      send(port,{type:'focus:status'})
      if (owner && m.type === 'focus:hello') send(port,{type:'focus:events',events:session.events.slice(-200),replay:true})
      return
    }
    if (m.type === 'focus:revoke') return void authorize(origin,false)
    if (!approved.has(origin)) return send(port,{type:'focus:status'})
    if (session && !owner) return send(port,{type:'focus:status'})
    if (m.type === 'focus:start-session' && m.session?.lessonId) {
      if (!session || session.lessonId !== m.session.lessonId) {
        session = {...m.session, origin, port, windowId:tab.windowId, events:[],corrections:new Map()}
      }
    } else if (!owner) return
    if (m.type === 'focus:end-session') return end()
    if (m.type === 'focus:correction' && ['study','research','practice','other','tool','unknown'].includes(m.category) && session.tab != null) {
      if (session.lastExternal != null) session.corrections.set(session.lastExternal,m.category)
      return sample()
    }
    if (m.type === 'focus:suspend-session') {
      serial++
      session.phase = 'suspended'
      session.last = null
      session.tab = null
      session.lastExternal = null
      session.corrections.clear()
    } else if (['focus:start-session','focus:resume-session'].includes(m.type)) {
      session.phase = 'active'
      session.beat = Date.now()
      void sample()
    }
    notify()
  })
  notify()
})
async function register(list) {
  const next = []
  try {
    for (const host of new Set(list.map(x=>new URL(x).hostname))) {
      const matches = list.filter(x=>new URL(x).hostname===host).map(x=>{const u=new URL(x);return u.protocol+'//'+host+'/planejamed.html*'})
      next.push(await browser.contentScripts.register({matches:[...new Set(matches)],js:[{file:'content/bridge.js'}],allFrames:true,runAt:'document_start'}))
    }
  } catch { for (const item of next) await item.unregister(); return false }
  for (const r of registrations) await r.unregister()
  registrations = next
  origins = list
  for (const p of ports) if (!origins.includes(originOf(p.sender.url))) {closePort(p);p.disconnect()}
  return true
}
const ready = browser.storage.local.get({origins:[home],approved:[]}).then(async ({origins,approved:saved})=>{
  for(const value of saved) if(origins.includes(value)) approved.add(value)
  const allowed = []
  for (const site of new Set(origins.map(originOf).filter(Boolean))) {
    const u = new URL(site)
    if (await browser.permissions.contains({origins:[u.protocol+'//'+u.hostname+'/*']})) allowed.push(site)
  }
  return register(allowed.length || !origins.length ? allowed : [home])
})
browser.permissions.onRemoved.addListener(async ({origins:removed})=>{
  if (!removed?.length) return
  await ready
  const remaining = []
  for (const site of origins) {
    const u = new URL(site)
    if (await browser.permissions.contains({origins:[u.protocol+'//'+u.hostname+'/*']})) remaining.push(site)
  }
  await register(remaining)
})
browser.runtime.onMessage.addListener(async (m,sender)=>{
  if (!sender.url?.startsWith(browser.runtime.getURL(''))) return
  await ready
  if (m.type === 'ext:authorize' && sender.url === browser.runtime.getURL('popup/popup.html')) return authorize(m.origin,m.enabled===true)
  if (m.type === 'ext:get-config') return {origins,approved:[...approved],version,session:session && {origin:session.origin,lessonId:session.lessonId,discipline:session.discipline,subject:session.subject,phase:session.phase,events:session.events.length}}
  if (m.type === 'ext:save-origins') {
    const list = [...new Set(m.origins.map(originOf))]
    if (list.includes(null) || !await register(list)) return {ok:false}
    for (const origin of approved) if (!origins.includes(origin)) approved.delete(origin)
    await browser.storage.local.set({origins,approved:[...approved]})
    return {ok:true,origins}
  }
  if (m.type === 'ext:end-session' && session) return authorize(session.origin,false)
})
