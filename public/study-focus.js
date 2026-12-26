'use strict'
const focusMonitor = (() => {
  const labels = {study:'Foco ativo', research:'Pesquisa complementar', practice:'Questões', tool:'Ferramenta de apoio', other:'Outra disciplina', unknown:'Indeterminado', possible:'A confirmar', idle:'Possível inatividade'}
  const key = 'pm-focus-v1'
  const read = (name, fallback) => {
    try { return JSON.parse(localStorage.getItem(key+name)) ?? fallback } catch { return fallback }
  }
  const write = (name,data) => {
    try {localStorage.setItem(key+name,JSON.stringify(data))} catch {toast('Não foi possível salvar as preferências de foco.')}
  }
  let prefs = {...{ai:false,delay:5,interval:15},...read('prefs',{}),enabled:false}
  let reports = read('reports',[])
  let occupied=false, correctionTarget=null, current, active=false, connected=false, lastPing=0, lastStatus=0, category='unknown', lastTime=0, since=0, streak=0, alert='', previous='', pending, lastAlert=0, allowedAfter=0
  const send = (type,props={})=>window.postMessage({source:'planejamed-page',type:'focus:'+type,...props},location.origin)
  function cancel() { pending?.abort(); pending=null; alert='' }
  function save() {
    if(!current) return
    reports=[current,...reports.filter(r=>r.id!==current.id)].slice(0,365)
    write('reports',reports)
  }
  function publish() {
    const running = !!(active && getState().timer.running)
    const t=getState().timer
    const value = current ? {running,enabled:true,connected,changes:current.changes,alert,label:!getState().timer.running?'Estudo pausado':!connected?'Extensão desconectada':occupied?'Outra aula conectada':!active?'Conectando…':labels[category]}
      : t.lesson || t.running ? {canStart:t.running,running:false,enabled:prefs.enabled,connected,changes:0,alert:'',label:prefs.enabled?'Estudo pausado':connected?'Firefox conectado':'Foco desativado'} : null
    const serialized=JSON.stringify(value)
    if(previous===serialized) return
    previous=serialized
    if(parent!==window) parent.postMessage({type:'planejamed:focus',value},location.origin)
    window.dispatchEvent(new Event('pm-focus-change'))
  }
  function tick() {
    if(!current || !lastTime) return
    const now=Date.now(), delta=now-lastTime
    lastTime=now
    if(delta<=0 || delta>10000) {streak=0;since=now;return}
    const name=active?category:'unknown'
    current.times[name]=(current.times[name]||0)+delta
    if(['study','practice','research','tool'].includes(name)) streak+=delta
    else streak=0
    current.best=Math.max(streak,current.best)
  }
  function start() {
    if (!current || !getState().timer.running) return
    lastPing=Date.now()
    send('start-session',{session:{lessonId:current.id,discipline:current.discipline,subject:getState().timer.label,keywords:{topic:[],discipline:[],general:[]},materialDomains:[]}})
  }
  function sync() {
    const t=getState().timer
    const id=prefs.enabled && (t.running||t.lesson||t.accMs>0) && (t.lesson?.id || t.startedAtWall)
    if(current && id!==current.id) {
      tick();save();send('end-session');cancel();current=null;active=false;lastTime=0;streak=0
    }
    if(id && !current && t.running) {
      const subj=SUBJECT_BY_ID[t.subjectId]
      current=reports.find(r=>r.id===id)||{id,date:todayISO(),discipline:t.lesson?.discipline||subj?.discipline||'Geral',times:{},changes:0,best:0}
      lastAlert=current.lastAlert||0
      allowedAfter=0
    }
    if(current && t.running && !lastTime) {
      correctionTarget=null;category='unknown';since=lastTime=Date.now();start()
    } else if(current && !t.running && lastTime) {
      tick();save();lastTime=0;streak=0;active=false;cancel();send('suspend-session')
    }
    publish()
  }
  function configure(patch) {
    prefs={...prefs,...patch}
    if(!prefs.enabled)prefs.ai=false
    if(!prefs.ai || !prefs.enabled) cancel()
    write('prefs',prefs);sync()
    window.dispatchEvent(new Event('pm-focus-change'))
  }
  async function intervene(now) {
    if(!current || !active || !prefs.ai || pending || alert || !['possible','idle'].includes(category)) return
    if(now-since<prefs.delay*60000 || now-lastAlert<prefs.interval*60000 || now<allowedAfter)return
    current.lastAlert=lastAlert=now
    save()
    const controller=pending=new AbortController()
    const timeout=setTimeout(()=>controller.abort(),15000)
    let text='Você continua estudando ou prefere fazer uma pausa?'
    try {
      const res=await fetch('/api/mentor/focus',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({category,minutes:Math.floor((now-since)/60000)}),signal:controller.signal})
      if(res.ok) text=(await res.json()).text?.trim()||text
    } catch {} finally { clearTimeout(timeout) }
    if(controller!==pending)return
    pending=null;alert=text;publish()
  }
  window.addEventListener('message',e=>{
    if(e.origin!==location.origin)return
    const m=e.data
    if(parent!==window && e.source===parent && m?.type==='planejamed:focus-action'){
      if(m.action==='check') {
        previous='';publish();send('hello')
        if(current && !active)start()
        return
      }

      if(m.action==='off') {send('revoke');return configure({enabled:false})}
      if(!current)return
      if(m.action==='pause') return pauseTimer()
      if(['study','research','practice'].includes(m.action) && active) {
        tick()
        send('correction',{domain:'',category:m.action})
        if(correctionTarget) {
          const {name,amount}=correctionTarget
          const duration=Math.min(amount,current.times[name]||0)
          current.times[name]-=duration
          current.times[m.action]=(current.times[m.action]||0)+duration
          correctionTarget=null
          save()
        }
        since=Date.now()
      }
      cancel();publish();return
    }
    if(e.source!==window || m?.source!=='planejamed-extension' || !m.status)return
    if(m.status.stopped)return configure({enabled:false})
    lastStatus=Date.now()
    connected=!!m.status.connected
    occupied=!!m.status.busy
    const authorized=connected && m.status.authorized===true
    if(authorized!==prefs.enabled) {
      prefs={...prefs,enabled:authorized}
      if(!authorized)cancel()
      sync()
      window.dispatchEvent(new Event('pm-focus-change'))
    }
    if(!current) {publish();window.dispatchEvent(new Event('pm-focus-change'));return}
    const wasActive=active
    tick()
    active=!!(getState().timer.running && m.status.tracking && m.status.lessonId===current.id)
    if(!active) {cancel();category='unknown'}
    if(!wasActive && active) {since=Date.now();correctionTarget=null}
    if(active && m.type==='focus:events' && !m.replay && Array.isArray(m.events)) {
      for(const event of m.events) {
        if(!Object.hasOwn(labels,event.category)) continue
        if(event.type==='tab') current.changes++
        if(event.category==='research') allowedAfter=Date.now()+120000
        if(event.category!==category) {
          if(['possible','unknown','other','research'].includes(category)) {
            correctionTarget={name:category,amount:Date.now()-since}
          }
          category=event.category;since=Date.now()
          if(!alert) cancel()
        }
      }
    }
    publish()
  })
  window.addEventListener('storage',event=>{
    if(event.key===key+'prefs') {
      const updated=read('prefs',{})
      if(!updated.enabled || !updated.ai) cancel()
      prefs={...prefs,...updated,enabled:prefs.enabled}
      sync()
      window.dispatchEvent(new Event('pm-focus-change'))
    }
  })
  store.subscribe(sync)
  window.addEventListener('pagehide',()=>{tick();save();send('end-session');cancel();active=false;lastTime=0})
  window.addEventListener('pageshow',sync)
  setInterval(()=>{
    if(!current){
      if(getState().timer.running && Date.now()-lastPing>10000){lastPing=Date.now();send('hello');if(Date.now()-lastStatus>25000){connected=false;publish()}}
      return
    }
    const now=Date.now()
    if(now-lastStatus>25000){connected=active=false;cancel()}
    if(now-lastPing>=10000) {
      lastPing=now;save()
      if(!active && getState().timer.running) start()
      else send('ping')
    }
    tick();publish();void intervene(now)
  },1000)
  send('hello');sync()
  return {
    get prefs(){return prefs},get reports(){return reports},get connected(){return connected},
    configure,clear(){
      if(!confirm('Excluir os relatórios de foco deste navegador e desligar o acompanhamento?'))return
      send('revoke');configure({enabled:false});reports=[];write('reports',reports)
      window.dispatchEvent(new Event('pm-focus-change'))
    },check(){send('hello')}
  }
})()
function useFocusView(){
  const [,refresh]=useState(0)
  useEffect(()=>{
    const update=()=>refresh(n=>n+1)
    window.addEventListener('pm-focus-change',update)
    focusMonitor.check()
    return ()=>window.removeEventListener('pm-focus-change',update)
  },[])
  return focusMonitor
}
function FocusSettings(){
  const f=useFocusView()
  return html`<section class="cfg-sec cfg-focus" aria-label="Acompanhamento de foco">
    <div class="cfg-focus-head">
      <div class="cfg-group-title">${Icon('target', 13)} Acompanhamento de foco</div>
      <span class=${'cfg-status' + (f.connected ? ' on' : '')}>
        <i aria-hidden="true"></i>${f.connected ? 'Extensão conectada' : 'Extensão desconectada'}
      </span>
    </div>
    <p class="cfg-note">O Firefox analisa o endereço e o título da aba ativa na janela da aula. Só as categorias e os tempos ficam no PlanejaMed deste navegador. Ao pausar ou encerrar, a análise para.</p>
    <p class="cfg-note">${f.prefs.enabled ? 'Autorizado pelo Firefox.' : 'Gerencie o acompanhamento no ícone da extensão PlanejaMed 1.2 ou superior no Firefox.'}</p>
    <div class="cfg-switch-row">
      <span class="cfg-switch-text">Permitir avisos do Mentor IA com a categoria e a duração estimada (usa créditos de texto)</span>
      <button class=${'switch' + (f.prefs.ai ? ' on' : '')} role="switch" aria-checked=${!!f.prefs.ai} aria-label="Permitir avisos do Mentor IA" disabled=${!f.prefs.enabled} onClick=${() => f.configure({ ai: !f.prefs.ai })}></button>
    </div>
    <div class="cfg-fields cfg-fields-two">
      <${Field} label="Perguntar após">
        <select class="select" value=${f.prefs.delay} onChange=${e => f.configure({ delay: Number(e.target.value) })}>
          ${[2, 5, 10].map(n => html`<option key=${n} value=${n}>${n} min</option>`)}
        </select>
      <//>
      <${Field} label="Intervalo entre avisos">
        <select class="select" value=${f.prefs.interval} onChange=${e => f.configure({ interval: Number(e.target.value) })}>
          ${[10, 15, 30].map(n => html`<option key=${n} value=${n}>${n} min</option>`)}
        </select>
      <//>
    </div>
    <div class="cfg-actions">
      <button class="btn" onClick=${f.check}>Verificar extensão</button>
      <button class="btn ghost" onClick=${f.clear}>Excluir dados de foco</button>
    </div>
    <p class="cfg-note">Preferências salvas automaticamente. Para consultar permissões, abra as opções da extensão no Firefox.</p>
  </section>`
}
function FocusReport(){
  const {reports}=useFocusView()
  if(!reports.length)return null
  const mins=ms=>Math.round(ms/6000)/10+' min'
  const sum=r=>Object.values(r.times).reduce((a,b)=>a+b,0)
  const focus=r=>['study','research','practice','tool'].reduce((a,k)=>a+(r.times[k]||0),0)
  const days=[...new Set(reports.map(r=>r.date))].sort().reverse().slice(0,7)
  return html`<details class="rep-focus"><summary>${Icon('chevD', 15)}<span>Foco estimado · ${mins(focus(reports[0]))} na última sessão</span></summary>
    <p class="focus-note">Últimos dias registrados · estimativas de navegação, sem medir aprendizado. Uma troca de aba pode ser parte do estudo.</p>
    ${days.map(day=>{
      const list=reports.filter(r=>r.date===day)
      const tracked=list.reduce((a,r)=>a+sum(r),0), focused=list.reduce((a,r)=>a+focus(r),0)
      return html`<div class="focus-day" key=${day}><time>${day.split('-').reverse().join('/')}</time> · <strong>${mins(focused)}</strong> de ${mins(tracked)}
      <progress class="focus-bar" value=${focused} max=${tracked||1}></progress>
      ${list.map(r=>html`<details class="focus-session" key=${r.id}><summary>${Icon('chevD', 13)}<span>${r.discipline} · ${mins(sum(r))} · ${r.changes} trocas</span></summary>
      <p>Foco contínuo máximo de ${mins(r.best)}. Estudo ${mins(r.times.study||0)} · Pesquisa ${mins(r.times.research||0)} · Questões ${mins(r.times.practice||0)} · Apoio ${mins(r.times.tool||0)} · Outra disciplina ${mins(r.times.other||0)} · Possível distração ${mins(r.times.possible||0)} · Indeterminado ${mins(r.times.unknown||0)} · Inatividade ${mins(r.times.idle||0)}</p></details>`)}
    </div>`
    })}
  </details>`
}
