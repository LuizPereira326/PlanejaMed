'use client'
import { studyStorage } from '@/lib/study-cache'

import { StudyFocus } from './study-focus'
import { MentorSidePanel,shortcuts,type Shortcut,type ReviewPreview } from './mentor-side-panel'
import { useChat } from '@ai-sdk/react'
import { DefaultChatTransport, type UIMessage } from 'ai'
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { SquareTerminal, ArrowUp, ArrowUpRight, ChartNoAxesColumn, PanelLeft, SquarePen, Sparkles, Settings, BookOpen, CalendarDays, CheckCircle2, ChevronDown, ChevronRight, ExternalLink, History, MessageCircle, Plus, Square, Target, Timer, Trash2, X } from 'lucide-react'
import { pendingTestFrom, type PendingTest, appendLessonFollowUp, emptyHistory, restorePlannerHistory, removeConversation, upsertConversation, HISTORY_KEY, type Conversation, type MentorHistory, type SaveResult } from '@/lib/mentor-history'
import { hasOverdueReminder, suggestOverdueRecovery, type ScheduleProposal } from '@/lib/mentor-schedule'
import type { MentorContext, MentorLesson } from '@/lib/mentor-context'
import { followUpChoices, type LessonCommand, type LessonResult, type StudyCardData } from '@/lib/mentor-lessons'
import { FormReceipt, MentorFormCard } from '@/components/mentor-form-card'
import { InitialPlanCard } from '@/components/mentor-onboarding'
import { readInitialPlanAction, requiresInitialPlan, type InitialPlanAction, type InitialPreferences, type InitialProposal, type InitialPlanResponse } from '@/lib/mentor-onboarding'
import { ActiveLessonCard, StudyBlockCard } from '@/components/mentor-study-cards'
import { StudyResourcesCard } from '@/components/mentor-study-resources'
import { validateResourceSelection } from '@/lib/study-resources'
import { practiceHref, validatePracticeSpec, type PracticeSpec } from '@/lib/practice'
import { applyCursorPreference, isCursorPreference } from '@/lib/cursor'

const suggestions = [
  'Como começamos hoje?',
  'O que preciso revisar?',
  'Analise meu desempenho',
  'Quero registrar questões que resolvi',
]
type PreparedQuestions = { actionId: string; records: unknown[] }
function readQuestionAction(part: unknown): PreparedQuestions | null {
  if (!part || typeof part !== 'object') return null
  const p = part as { type?: string; state?: string; output?: { ok?: boolean; actionId?: string; records?: unknown[] } }
  const o = p.output
  return p.type === 'tool-registerQuestions' && p.state === 'output-available' && o?.ok === true && typeof o.actionId === 'string' && Array.isArray(o.records) ? { actionId: o.actionId, records: o.records } : null
}
type PreparedFinish = { actionId:string;id:string }
function readFinishAction(part:unknown): PreparedFinish | null {
  if (!part || typeof part !== 'object') return null
  const p = part as {type?:string;state?:string;output?:{ok?:boolean;id?:string;actionId?:string}}
  const o = p.output
  return p.type==='tool-finishLesson' && p.state==='output-available' && o?.ok===true && typeof o.id==='string' && typeof o.actionId==='string' ? {id:o.id,actionId:o.actionId}:null
}
function readStudyCards(part:unknown): StudyCardData[] {
  if (!part || typeof part !== 'object') return []
  const p = part as {type?:string;state?:string;output?:{ok?:boolean;cards?:StudyCardData[]}}
  return p.type==='tool-showStudyCards' && p.state==='output-available' && p.output?.ok===true && Array.isArray(p.output.cards) ? p.output.cards : []
}
function readStudyResources(part:unknown) {
  if(!part||typeof part!=='object')return null
  const p=part as {type?:string;state?:string;output?:{ok?:boolean;selection?:unknown}}
  return p.type==='tool-showStudyResources'&&p.state==='output-available'&&p.output?.ok===true?validateResourceSelection(p.output.selection):null
}
function readPracticeAction(part:unknown):PracticeSpec|null {
  if(!part||typeof part!=='object')return null
  const p=part as {type?:string;state?:string;output?:{ok?:boolean;spec?:unknown}}
  return p.type==='tool-showPractice'&&p.state==='output-available'&&p.output?.ok===true?validatePracticeSpec(p.output.spec):null
}
function PracticeInvitation({spec}:{spec:PracticeSpec}){
  return <section className="mentor-study-card mentor-practice-card"><div className="study-card-identity"><span className="study-card-icon"><Target size={18}/></span>{spec.discipline}<span className="study-card-duration">{spec.count} questões</span></div><h3>{spec.topic}</h3><p>Responda e veja as correções em uma aba própria.</p><a className="lesson-primary practice-invite-link" href={practiceHref(spec)} target="_blank" rel="noopener noreferrer">Resolver questões <ExternalLink size={15}/></a></section>
}
function readScheduleAction(part:unknown):ScheduleProposal|null {
  if (!part || typeof part!=='object') return null
  const p=part as {type?:string;state?:string;output?:{ok?:boolean;proposal?:ScheduleProposal}}
  const o=p.output?.proposal
  return p.type==='tool-proposeScheduleChange' && p.state==='output-available' && p.output?.ok===true && o && typeof o.actionId==='string' && typeof o.token==='string' && typeof o.archive==='boolean' && Array.isArray(o.choices) && Array.isArray(o.rows) ? o:null
}
type ReplanRequest={id:string;mode:'resume'|'reviews'|'overdue'}
const newId = () => crypto.randomUUID()
const minutesLabel = (n: number) => n < 60 ? `${n}min` : `${Math.floor(n/60)}h${n%60 ? ` ${n%60}min` : ''}`
function timeLabel(n: number) { return `${String(Math.floor(n/60)).padStart(2,'0')}:${String(n%60).padStart(2,'0')}` }

export default function PlanejaMedApp() {
  const [panel,setPanel]=useState<Shortcut|null>(null)
  const [reviews,setReviews]=useState<ReviewPreview[]>([])
  const [activeView, setActiveView] = useState<'planner' | 'mentor'>('planner')
  const [theme, setTheme] = useState<'light' | 'dark'>('light')
  const [history, setHistory] = useState<MentorHistory>(emptyHistory)
  const [deletingId, setDeletingId] = useState<string|null>(null)
  const [hydrated, setHydrated] = useState(false)
  const [storageError, setStorageError] = useState('')
  const [context, setContext] = useState<MentorContext | null>(null)
  const [lesson,setLesson] = useState<MentorLesson|null>(null)
  const [lessonBusy,setLessonBusy] = useState(false)
  const [lessonFeedback,setLessonFeedback] = useState<LessonResult|null>(null)
  const lessonRequests = useRef(new Map<string,{resolve:(r:LessonResult)=>void;timer:ReturnType<typeof setTimeout>}>())
  const lessonInFlight = useRef(false)
  const initialRequests=useRef(new Map<string,{resolve:(r:InitialPlanResponse)=>void;timer:ReturnType<typeof setTimeout>}>())
  const [initialBusy,setInitialBusy]=useState(false)
  const historyDialog = useRef<HTMLDialogElement>(null)
  const [busy, setBusy] = useState(false)
  const [replanRequest,setReplanRequest]=useState<ReplanRequest|null>(null)
  const plannerRef = useRef<HTMLIFrameElement>(null)
  const sent = useRef(new Set<string>())
  const acknowledgementTimers = useRef(new Map<string, ReturnType<typeof setTimeout>>())
  const contextRequests = useRef(new Map<string, { resolve: (v: MentorContext | null) => void; timer: ReturnType<typeof setTimeout> }>())

  useEffect(() => {
    try {
      const restored = restorePlannerHistory(studyStorage())
      setHistory({ ...restored, activeId: restored.activeId || newId() })
    } catch { setStorageError('Não consegui carregar o histórico deste navegador. O histórico anterior foi preservado.'); setHistory({ ...emptyHistory(), activeId:newId() }) }
    applyCursorPreference(studyStorage())
    setHydrated(true)
  }, [])
  // Do not overwrite a stored history if reading it failed.
  const canPersist = useRef(true)
  useEffect(() => {
    if (!hydrated) return
    if (storageError.startsWith('Não consegui carregar')) { canPersist.current = false; return }
    if (!canPersist.current) return
    try { studyStorage().setItem(HISTORY_KEY, JSON.stringify(history)) }
    catch { setStorageError('Não foi possível salvar o histórico neste navegador. Libere espaço para manter as novas conversas.') }
  }, [history, hydrated, storageError])

  const updateSaveResult = useCallback((actionId: string, result: SaveResult) => {
    setHistory(previous => ({ ...previous, saveResults: { ...previous.saveResults, [actionId]: result } }))
  }, [])

  const requestStudyContext = useCallback((): Promise<MentorContext | null> => {
    const frame = plannerRef.current?.contentWindow
    if (!frame) return Promise.resolve(null)
    return new Promise(resolve => {
      const requestId = newId()
      const timer = setTimeout(() => { contextRequests.current.delete(requestId); setContext(null); resolve(null) }, 2500)
      contextRequests.current.set(requestId, {resolve,timer})
      frame.postMessage({type:'planejamed:request-context',requestId},window.location.origin)
    })
  }, [])

  useEffect(() => {
    function receive(event: MessageEvent) {
      if (event.origin !== window.location.origin || event.source !== plannerRef.current?.contentWindow) return
      const data = event.data
      if (data?.type === 'planejamed:theme') {
        if (data.theme === 'light' || data.theme === 'dark') setTheme(data.theme)
      } else if (data?.type === 'planejamed:replan-request') {
        setReplanRequest({id:newId(),mode:data.mode==='reviews'?'reviews':data.mode==='overdue'?'overdue':'resume'})
        setActiveView('mentor')
      } else if (data?.type === 'planejamed:open-mentor') {
        setActiveView('mentor')
      } else if (data?.type === 'planejamed:cursor' && isCursorPreference(data.cursor)) {
        document.documentElement.dataset.cursor = data.cursor
      } else if (data?.type === 'planejamed:study-context' && typeof data.requestId === 'string') {
        const request = contextRequests.current.get(data.requestId)
        if (!request) return
        clearTimeout(request.timer); contextRequests.current.delete(data.requestId)
        const value = data.context?.version === 1 && Array.isArray(data.context.week) && data.context.totals ? data.context as MentorContext : null
        setReviews(data.reviewPreview??[])
        setContext(value);setLesson(value?.lesson ?? null); request.resolve(value)
      } else if(data?.type==='planejamed:initial-plan-result'&&typeof data.requestId==='string'){
        const request=initialRequests.current.get(data.requestId)
        if(!request)return
        clearTimeout(request.timer);initialRequests.current.delete(data.requestId)
        request.resolve({ok:data.ok===true,message:typeof data.message==='string'?data.message:'Não consegui confirmar a ação.',proposal:data.proposal})
      } else if (data?.type === 'planejamed:lesson-state') {
        setLesson(data.lesson ?? null)
      } else if ((data?.type === 'planejamed:lesson-result' || data?.type === 'planejamed:schedule-result') && typeof data.requestId === 'string') {
        const request=lessonRequests.current.get(data.requestId)
        if (!request) return
        clearTimeout(request.timer);lessonRequests.current.delete(data.requestId)
        if(data.type==='planejamed:lesson-result') setLesson(data.lesson ?? null)
        request.resolve({ok:data.ok===true,message:typeof data.message==='string'?data.message:'Não foi possível confirmar a ação.'})
      } else if (data?.type === 'planejamed:questions-result' && typeof data.actionId === 'string' && sent.current.has(data.actionId)) {
        const timer = acknowledgementTimers.current.get(data.actionId)
        if (timer) clearTimeout(timer)
        acknowledgementTimers.current.delete(data.actionId)
        updateSaveResult(data.actionId, { state: data.ok === true ? 'success' : 'error', message: typeof data.message === 'string' ? data.message : 'Não foi possível confirmar o registro.' })
        if (data.ok === true) void requestStudyContext()
      }
    }
    window.addEventListener('message', receive)
    return () => {
      window.removeEventListener('message', receive)
      acknowledgementTimers.current.forEach(timer => clearTimeout(timer))
      acknowledgementTimers.current.clear()
      contextRequests.current.forEach(request => {clearTimeout(request.timer);request.resolve(null)})
      contextRequests.current.clear()
      lessonRequests.current.forEach(request=>{clearTimeout(request.timer);request.resolve({ok:false,message:'A conexão com o cronograma foi encerrada.'})})
      lessonRequests.current.clear()
      initialRequests.current.forEach(request=>{clearTimeout(request.timer);request.resolve({ok:false,message:'Conexão encerrada.'})})
      initialRequests.current.clear()
    }
  }, [updateSaveResult, requestStudyContext])
  useEffect(() => {
    if (activeView !== 'mentor') return
    void requestStudyContext()
    const refresh=()=>{if(document.visibilityState==='visible')void requestStudyContext()}
    window.addEventListener('focus',refresh)
    document.addEventListener('visibilitychange',refresh)
    const interval=setInterval(refresh,60000)
    return ()=>{window.removeEventListener('focus',refresh);document.removeEventListener('visibilitychange',refresh);clearInterval(interval)}
  }, [activeView,requestStudyContext])

  const initialPlanRequest=useCallback(async (payload:{type:string;preferences?:InitialPreferences;proposal?:InitialProposal}):Promise<InitialPlanResponse>=>{
    const frame=plannerRef.current?.contentWindow
    if(!frame)return {ok:false,message:'Cronograma indisponível.'}
    setInitialBusy(true)
    try{
      const result=await new Promise<InitialPlanResponse>(resolve=>{
        const requestId=newId()
        const timer=setTimeout(()=>{initialRequests.current.delete(requestId);resolve({ok:false,message:'Não consegui confirmar a ação. Confira o cronograma e tente novamente.'})},5000)
        initialRequests.current.set(requestId,{resolve,timer})
        frame.postMessage({...payload,requestId},window.location.origin)
      })
      if(payload.type==='planejamed:approve-initial-plan'){
        const snapshot=await requestStudyContext()
        if(snapshot?.onboarding&&!requiresInitialPlan(snapshot)&&payload.proposal&&JSON.stringify(snapshot.onboarding)===JSON.stringify(payload.proposal.preferences)){
          setReplanRequest(null)
          return {ok:true,message:'Cronograma confirmado.'}
        }
        if(result.ok)return {ok:false,message:'O cronograma foi salvo, mas não consegui confirmar a atualização. Reabra o Mentor.'}
      }
      return result
    }finally{setInitialBusy(false)}
  },[requestStudyContext])

  const previewInitial=useCallback((preferences:InitialPreferences)=>initialPlanRequest({type:'planejamed:preview-initial-plan',preferences}),[initialPlanRequest])
  const approveInitial=useCallback((proposal:InitialProposal)=>initialPlanRequest({type:'planejamed:approve-initial-plan',proposal}),[initialPlanRequest])

  const saveQuestions = useCallback((action: PreparedQuestions) => {
    if (sent.current.has(action.actionId) && acknowledgementTimers.current.has(action.actionId)) return
    sent.current.add(action.actionId)
    updateSaveResult(action.actionId,{state:'pending',message:'Salvando no cronograma…'})
    acknowledgementTimers.current.set(action.actionId,setTimeout(() => {
      acknowledgementTimers.current.delete(action.actionId)
      updateSaveResult(action.actionId,{state:'error',message:'Não consegui confirmar o salvamento. Tente novamente sem duplicar.'})
    },6000))
    plannerRef.current?.contentWindow?.postMessage({type:'planejamed:register-questions',...action},window.location.origin)
  }, [updateSaveResult])

  const executeLesson = useCallback(async (command:LessonCommand):Promise<LessonResult> => {
    if (lessonInFlight.current) return {ok:false,message:'Aguarde a ação anterior.'}
    const frame=plannerRef.current?.contentWindow
    if (!frame) return {ok:false,message:'Cronograma indisponível. Tente novamente.'}
    lessonInFlight.current=true;setLessonBusy(true);setLessonFeedback(null)
    try {
      const result=await new Promise<LessonResult>(resolve=>{
        const requestId=newId()
        const timer=setTimeout(()=>{lessonRequests.current.delete(requestId);resolve({ok:false,message:'Não consegui confirmar a ação. Confira a aula atual antes de tentar novamente.'})},4000)
        lessonRequests.current.set(requestId,{resolve,timer})
        frame.postMessage({type:'planejamed:lesson-command',requestId,command},window.location.origin)
      })
      if (!result.ok) setLessonFeedback(result)
      await requestStudyContext()
      return result
    } finally {lessonInFlight.current=false;setLessonBusy(false)}
  },[requestStudyContext])
  const saveFinish = useCallback(async (action:PreparedFinish) => {
    if(sent.current.has(action.actionId)) return
    sent.current.add(action.actionId)
    updateSaveResult(action.actionId,{state:'pending',message:'Encerrando a aula…'})
    const result=await executeLesson({action:'finish',id:action.id})
    updateSaveResult(action.actionId,{state:result.ok?'success':'error',message:result.message})
    if(!result.ok) sent.current.delete(action.actionId)
    return result
  },[executeLesson,updateSaveResult])


  const saveSchedule=useCallback(async (proposal:ScheduleProposal)=>{
    if(lessonInFlight.current || sent.current.has(proposal.actionId)) return
    const frame=plannerRef.current?.contentWindow
    if(!frame) {updateSaveResult(proposal.actionId,{state:'error',message:'Cronograma indisponível. Tente novamente.'});return}
    lessonInFlight.current=true;sent.current.add(proposal.actionId);setLessonBusy(true)
    updateSaveResult(proposal.actionId,{state:'pending',message:'Confirmando as novas datas…'})
    try {
      const result=await new Promise<LessonResult>(resolve=>{
        const requestId=newId()
        const timer=setTimeout(()=>{lessonRequests.current.delete(requestId);resolve({ok:false,message:'Não consegui confirmar a proposta. Confira o cronograma antes de tentar novamente.'})},5000)
        lessonRequests.current.set(requestId,{resolve,timer})
        frame.postMessage({type:'planejamed:apply-schedule',requestId,proposal},window.location.origin)
      })
      updateSaveResult(proposal.actionId,{state:result.ok?'success':'error',message:result.message})
      if(!result.ok)sent.current.delete(proposal.actionId)
      await requestStudyContext()
    } finally {lessonInFlight.current=false;setLessonBusy(false)}
  },[requestStudyContext,updateSaveResult])

  const persistConversation = useCallback((id:string,messages:UIMessage[]) => setHistory(previous => upsertConversation(previous,id,messages)), [])
  const historyLocked = busy || lessonBusy || initialBusy || !hydrated
  function confirmRemoval(id: string) {
    if (historyLocked || deletingId !== id || !canPersist.current) return
    const next = removeConversation(history, id, newId())
    try {
      studyStorage().setItem(HISTORY_KEY, JSON.stringify(next))
    } catch {
      setStorageError('Não foi possível excluir a conversa neste navegador.')
      return
    }
    setStorageError('')
    setHistory(next)
    setDeletingId(null)
    historyDialog.current?.querySelector<HTMLButtonElement>('.history-new')?.focus()
  }
  function selectConversation(id: string) {
    if (busy || lessonBusy || initialBusy) return
    setHistory(previous => ({...previous,activeId:id}));historyDialog.current?.close()
  }
  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    if (params.get('mentor') !== '1' && location.hash !== '#/mentor') return
    const mode = params.get('mode')
    if (mode === 'reviews' || mode === 'overdue' || mode === 'resume') {
      setReplanRequest({ id: newId(), mode })
    }
    setActiveView('mentor')
  }, [])

  function syncPlannerTheme() {
    const hash = window.location.hash
    if (/^#\/[a-z-]+$/.test(hash) && hash !== '#/mentor' && plannerRef.current?.contentWindow) {
      plannerRef.current.contentWindow.location.hash = hash
    }
    const frameTheme = plannerRef.current?.contentDocument?.documentElement.dataset.theme
    if (frameTheme === 'light' || frameTheme === 'dark') setTheme(frameTheme)
    if (new URLSearchParams(window.location.search).get('view')==='performance') plannerRef.current?.contentWindow?.postMessage({type:'planejamed:open-questions'},window.location.origin)
    if (activeView === 'mentor') void requestStudyContext()
  }
  function deferTest(test:PendingTest) {
    plannerRef.current?.contentWindow?.postMessage({type:'planejamed:defer-test',test},window.location.origin)
    setActiveView('planner')
  }
  function openPlanner(type?:string) {
    setPanel(null)
    document.getElementById('mentor-today')?.hidePopover?.()
    if(type) plannerRef.current?.contentWindow?.postMessage({type},window.location.origin)
    setActiveView('planner')
  }
  function openSettings() {
    const planner = plannerRef.current?.contentWindow
    if (!planner) return
    historyDialog.current?.close()
    planner.location.hash = '#/config'
    openPlanner()
  }
  const settingsButton = (
    <button type="button" title="Configurações" aria-label="Configurações" onClick={openSettings}>
      <Settings size={19} aria-hidden="true"/>
    </button>
  )
  const activeConversation = history.conversations.find(c => c.id === history.activeId)
  const onboardingNeeded=requiresInitialPlan(context)
  const today = context?.week.find(d => d.date === context.date)
  const remaining = today?.blocks.filter(b => !b.skip && !b.done) || []
  const next = remaining[0]
  const completed = today?.blocks.filter(b => b.done && !b.skip).length ?? 0
  const planned = today?.blocks.filter(b => !b.skip).length ?? 0
  const progress = planned ? Math.round(completed/planned*100) : 0

  return (
    <main className="study-shell" data-theme={theme}>
      <StudyFocus frame={plannerRef}/>
      <section className="study-workspace" data-view={activeView} aria-label="Sistema PlanejaMed e mentor de estudos">
        <div className="workspace-view planner-frame-wrap" hidden={activeView !== 'planner'}><iframe ref={plannerRef} onLoad={syncPlannerTheme} className="planner-frame" src="/planejamed.html" title="Sistema de planejamento de estudos PlanejaMed 2026" /></div>
        <section className="workspace-view mentor-area mentor-workspace" aria-label="Mentor IA" hidden={activeView !== 'mentor'}>
          <nav className="mentor-rail" aria-label="Navegação do Mentor">
            <button type="button" title="Expandir lateral" aria-label="Expandir lateral" aria-controls="mentor-history" aria-haspopup="dialog" onClick={()=>historyDialog.current?.showModal()}><PanelLeft/></button>
            <button className="mentor-new" type="button" title="Iniciar conversa" aria-label="Iniciar conversa" disabled={busy||lessonBusy||initialBusy||!hydrated} onClick={()=>selectConversation(newId())}><SquarePen/></button>
            {settingsButton}
          </nav>
          <dialog id="mentor-history" onClose={()=>setDeletingId(null)} ref={historyDialog} className="mentor-history" aria-label="Histórico de conversas"
            onClick={event=>{if(event.target===event.currentTarget && event.clientX>event.currentTarget.getBoundingClientRect().right)historyDialog.current?.close()}}>
            <div className="history-heading"><span><History size={17} aria-hidden="true" /> Conversas</span><button type="button" className="history-close" aria-label="Recolher lateral" title="Recolher lateral" onClick={() => historyDialog.current?.close()}><PanelLeft size={19}/></button></div>
            <button className="history-new" type="button" disabled={busy || lessonBusy || initialBusy || !hydrated} onClick={() => selectConversation(newId())}><Plus size={18} aria-hidden="true"/> Iniciar conversa</button>
            <div className="history-list">
              {history.conversations.length === 0 ? <p className="history-empty">Suas conversas aparecerão aqui.</p> : history.conversations.map(c =>
                <div key={c.id} className={`history-row ${history.activeId === c.id ? 'selected' : ''}`}>
                  <button type="button" className="history-item" disabled={historyLocked} aria-current={history.activeId === c.id ? 'true' : undefined} onClick={() => selectConversation(c.id)} title={c.title}>
                    <MessageCircle size={16} aria-hidden="true"/>
                    <span><strong>{c.title}</strong><small>{new Date(c.updatedAt).toLocaleDateString('pt-BR',{day:'numeric',month:'short'})}</small></span>
                  </button>
                  <button type="button" className="history-delete" title="Excluir conversa" aria-label={`Excluir conversa: ${c.title}`} aria-expanded={deletingId === c.id}
                    disabled={historyLocked} onClick={()=>setDeletingId(deletingId === c.id ? null : c.id)}>
                    <Trash2 size={16} aria-hidden="true"/>
                  </button>
                  {deletingId === c.id && <div className="history-confirm" role="group" aria-label="Confirmar exclusão">
                    <strong>Excluir esta conversa?</strong>
                    <p>As mensagens serão apagadas deste navegador. Seu plano e progresso serão mantidos.</p>
                    <div>
                      <button type="button" onClick={()=>setDeletingId(null)}>Cancelar</button>
                      <button type="button" disabled={historyLocked} onClick={()=>confirmRemoval(c.id)}>Excluir</button>
                    </div>
                  </div>}
                </div>
              )}
            </div>
            {storageError && <p className="history-error" role="alert">{storageError}</p>}
            <button type="button" className="history-new" onClick={openSettings}><Settings size={18} aria-hidden="true"/> Configurações</button>
          </dialog>
          <div className="mentor-main">
            <div className="mentor-top">
              <button type="button" className="rail-toggle" aria-label="Conversas" onClick={()=>historyDialog.current?.showModal()}><PanelLeft size={19}/></button>
              <button type="button" className="mentor-title" title="Voltar à visão geral" onClick={()=>openPlanner('planejamed:open-overview')}>PlanejaMed</button>
              <button type="button" className="rail-toggle" aria-label="Nova conversa" disabled={busy||lessonBusy||initialBusy||!hydrated} onClick={()=>selectConversation(newId())}><SquarePen size={18}/></button>
            </div>
            <div id="mentor-today" popover="auto" className="mentor-context-bar">
              <div className="context-summary">
                <div className="context-heading"><CalendarDays size={16} aria-hidden="true"/><strong>Seu estudo de hoje</strong>{context?.schedule?.startedAt && <span>{context.date.split('-').reverse().slice(0,2).join('/')}</span>}</div>
                <div className="context-next">{!context ? 'Cronograma será consultado antes de responder' : onboardingNeeded ? 'Estudo não iniciado · planeje sua primeira semana' : context.schedule && !context.schedule.startedAt ? 'Cronograma aprovado · estudo não iniciado' : !today?.blocks.length ? 'Dia de descanso' : next ? <>{timeLabel(next.start)}–{timeLabel(next.end)} · {next.discipline} <span>{next.subject || (next.subjectId ? 'Assunto do bloco' : next.kind === 'revisao' ? 'Revisão programada' : '')}</span></> : 'Nenhum bloco pendente hoje'}</div>
              </div>
              {context && !onboardingNeeded && <div className="context-stats"><div><CheckCircle2 size={15}/><strong>{completed}/{planned}</strong><small>atividades</small></div><div><Timer size={15}/><strong>{minutesLabel(context.totals.todayMinutes)}</strong><small>hoje</small></div><div><Target size={15}/><strong>{context.totals.accuracy === null ? '—' : `${context.totals.accuracy}%`}</strong><small>acertos</small></div></div>}
              <button className="context-link" type="button" title="Ver planejamento de hoje" onClick={() => openPlanner('planejamed:open-overview')}><BookOpen size={17}/><span>Ver plano</span><ChevronRight size={15}/></button>
              {context && !onboardingNeeded && planned > 0 && <div className="context-progress" role="progressbar" aria-label="Atividades de hoje concluídas" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress}><span style={{width:`${progress}%`}}/></div>}
            </div>
            {hydrated && history.activeId && (context ? <MentorConversation panel={panel} togglePanel={option=>setPanel(panel===option?null:option)} initialBusy={initialBusy} previewInitial={previewInitial} approveInitial={approveInitial} updateSaveResult={updateSaveResult} replanRequest={replanRequest} clearReplan={()=>setReplanRequest(null)} saveSchedule={saveSchedule} openSchedule={()=>openPlanner('planejamed:open-schedule')} deferTest={deferTest} key={history.activeId} id={history.activeId} initial={activeConversation} context={context} lesson={lesson} lessonBusy={lessonBusy} lessonFeedback={lessonFeedback} onLessonCommand={executeLesson} saveFinish={saveFinish} requestContext={requestStudyContext} onMessages={persistConversation} onBusy={setBusy} saveResults={history.saveResults} saveQuestions={saveQuestions} openPerformance={() => openPlanner('planejamed:open-questions')}/> : <div className="mentor-panel"><div className="mentor-messages"><p className="thinking-indicator">Consultando seu planejamento…</p><button className="lesson-secondary" type="button" onClick={()=>void requestStudyContext()}>Atualizar conexão</button></div></div>)}
          </div>
          {activeView==='mentor'&&panel&&context&&<MentorSidePanel section={panel} context={context} items={reviews}
            close={()=>setPanel(null)} expand={()=>openPlanner(panel.route)}/>}
        </section>
      </section>
    </main>
  )
}

function guideActivity(message: UIMessage, streaming: boolean) {
  if (message.role !== 'assistant') return null
  const index = message.parts.findIndex(part => part.type === 'tool-consultarGuias')
  if (index < 0) return null
  const part = message.parts[index]
  if (part.type !== 'tool-consultarGuias') return null
  const files = part.state === 'output-available' ? (part.output as { files?: unknown })?.files : undefined
  const names = Array.isArray(files) ? files.filter(name => typeof name === 'string' && /^[\p{L}\d_-]{1,48}\.md$/u.test(name)).slice(0,2) : []
  const pending = part.state === 'input-streaming' || part.state === 'input-available'
  const reading = streaming && !message.parts.slice(index+1).some(p => p.type === 'text' && p.text.trim())
  if (!names.length && !(reading && pending)) return null
  return { names, reading }
}

const guideTopics: Record<string,string> = {
  'procrastinacao.md':'procrastinação',
  'motivacao.md':'motivação',
  'planejamento.md':'planejamento',
  'revisoes.md':'revisões',
  'tecnicas-de-estudo.md':'técnicas de estudo',
  'dificuldade-aprendizado.md':'dificuldades de aprendizagem',
  'simulados.md':'simulados',
}

function GuideActivity({activity}: {activity: NonNullable<ReturnType<typeof guideActivity>>}) {
  const { names, reading } = activity
  const topics = names.map(name => guideTopics[name] ?? name.slice(0,-3).replace(/[-_]+/g,' ')).join(' e ')
  const label = reading ? 'Consultando guias…' : names.length === 1 ? 'Guia' : 'Guias'
  const line = <>
    <span className="guide-symbol" aria-hidden="true"><SquareTerminal size={16} strokeWidth={1.7}/></span>
    <span className="guide-description" role="status">
      <span className="guide-state">{label}</span>
      {topics && <span className="guide-topics">{topics.charAt(0).toLocaleUpperCase('pt-BR') + topics.slice(1)}</span>}
    </span>
  </>
  if (!names.length) return <div className="mentor-guide" data-reading={reading}>{line}</div>
  return <details className="mentor-guide" data-reading={reading}>
    <summary>{line}<ChevronDown className="guide-toggle" size={15} aria-hidden="true"/></summary>
    <div className="guide-files">
      {names.map(name => <code key={name}><BookOpen size={14} aria-hidden="true"/>{name}</code>)}
    </div>
  </details>
}

type ConversationProps = {panel:Shortcut|null;togglePanel:(option:Shortcut)=>void;initialBusy:boolean;previewInitial:(p:InitialPreferences)=>Promise<InitialPlanResponse>;approveInitial:(p:InitialProposal)=>Promise<InitialPlanResponse>;updateSaveResult:(id:string,result:SaveResult)=>void; replanRequest:ReplanRequest|null;clearReplan:()=>void;saveSchedule:(proposal:ScheduleProposal)=>Promise<void>;openSchedule:()=>void;deferTest:(test:PendingTest)=>void;id:string;initial?:Conversation;context:MentorContext|null;lesson:MentorLesson|null;lessonBusy:boolean;lessonFeedback:LessonResult|null;onLessonCommand:(command:LessonCommand)=>Promise<LessonResult>;saveFinish:(action:PreparedFinish)=>Promise<LessonResult|undefined>;requestContext:()=>Promise<MentorContext|null>;onMessages:(id:string,messages:UIMessage[])=>void;onBusy:(busy:boolean)=>void;saveResults:Record<string,SaveResult>;saveQuestions:(action:PreparedQuestions)=>void;openPerformance:()=>void }
function ScheduleProposalCard({proposal,result,context,busy,onConfirm,onOpen}:{proposal:ScheduleProposal;result?:SaveResult;context:MentorContext|null;busy:boolean;onConfirm:()=>void;onOpen:()=>void}) {
  const fmt=(d:string)=>d.split('-').reverse().join('/')
  const changed=!!context?.schedule && context.schedule.token!==proposal.token
  const applied=result?.state==='success'
  return <section className="mentor-schedule-proposal" aria-label="Proposta de reorganização">
    <header><CalendarDays size={19} aria-hidden="true"/><div><strong>{proposal.archive?'Proposta de retomada':'Proposta de novas datas'}</strong><small>{applied?'Proposta confirmada anteriormente':'Nada muda até você confirmar.'}</small></div></header>
    {proposal.archive&&<p className="proposal-note">{proposal.missedDays>0?`${proposal.missedDays} dia(s) sem registro serão arquivados.`:'As semanas de pausa serão encerradas.'} O histórico e as atividades concluídas permanecem salvos.</p>}
    {proposal.rows.length>0&&<ol className="proposal-rows">{proposal.rows.map(row=><li key={row.taskId}>
      <div><small>{row.kind==='review'?'Revisão · ':'Aula · '}{row.discipline} · {row.minutes}min</small><strong>{row.subject}</strong><span className="proposal-dates"><span>{row.kind==='review'?'Prazo original':'Prevista antes'}: {fmt(row.from)}</span><span aria-hidden="true">→</span><b>{fmt(row.date)}</b></span>{row.sunday&&<span className="proposal-sunday">Domingo · recuperação opcional</span>}</div>
      {row.kind==='review' && row.accuracy!==null&&<small className="proposal-accuracy">{row.accuracy}% de acertos</small>}
    </li>)}</ol>}
    {proposal.pendingCount>proposal.rows.filter(r=>r.kind==='study').length&&<p className="proposal-note">As demais aulas pendentes continuam disponíveis para uma próxima proposta.</p>}
    <div className="proposal-footer"><span role="status">{result?.message || (changed?'Seu planejamento mudou. Peça uma nova proposta.':'Confira as datas antes de confirmar.')}</span>{applied?<button type="button" className="proposal-confirm" onClick={onOpen}>Ver cronograma</button>:<button type="button" className="proposal-confirm" disabled={busy||changed||result?.state==='pending'||!context?.schedule||context.schedule.blocked} onClick={onConfirm}>Confirmar proposta</button>}</div>
  </section>
}

function FormattedMessage({text}:{text:string}) {
  // Keep markup as React text, including when a streamed delimiter is incomplete.
  const inline=(line:string)=>line.split(/(\x60[^\x60\n]+\x60|\*\*[^*\n]+\*\*|__[^_\n]+__|(?<![\p{L}\p{N}_*])\*(?![\s*])[^*\n]*?(?<!\s)\*(?![\p{L}\p{N}_*]))/gu).map((part,i)=>{
    if(i%2===0)return part
    if(part.startsWith('`'))return <code key={i}>{part.slice(1,-1)}</code>
    if(part.startsWith('**')||part.startsWith('__'))return <strong key={i}>{part.slice(2,-2)}</strong>
    return <em key={i}>{part.slice(1,-1)}</em>
  })
  const blocks = []
  const lines = text.trim().split(/\r?\n/)
  for(let i=0;i<lines.length;i++){
    const line=lines[i].trim()
    if(!line) continue
    const heading=/^#{1,4}\s+(.+)$/.exec(line)
    if(heading){
      blocks.push(<h3 key={i}>{inline(heading[1])}</h3>)
      continue
    }
    if(/^>\s+/.test(line)){
      blocks.push(<blockquote key={i}>{inline(line.replace(/^>\s+/,''))}</blockquote>)
      continue
    }
    if(/^(-{3,}|\*{3,})$/.test(line)){
      blocks.push(<hr key={i}/>)
      continue
    }
    const ordered=/^(\d+)[.)]\s+/.exec(line)
    const marker=ordered ? /^(\d+)[.)]\s+/ : /^[-*•]\s+/
    if(marker.test(line)){
      const items=[]
      do {
        const item=lines[i].trim()
        items.push(<li key={i} value={ordered?parseInt(item,10):undefined}>{inline(item.replace(marker,''))}</li>)
        i++
      } while(i<lines.length && marker.test(lines[i].trim()))
      i--
      blocks.push(ordered?<ol key={i}>{items}</ol>:<ul key={i}>{items}</ul>)
      continue
    }
    // Keep short answers intact and split longer prose only at sentence boundaries.
    let paragraph=''
    const sentences=line.length>210 && !/[*_`]/.test(line) && typeof Intl.Segmenter==='function'
      ? Array.from(new Intl.Segmenter('pt-BR',{granularity:'sentence'}).segment(line),s=>s.segment)
      : [line]
    for(const sentence of sentences){
      if(paragraph.length>=80 && paragraph.length+sentence.length>180){
        blocks.push(<p key={i+'-'+blocks.length}>{inline(paragraph.trim())}</p>)
        paragraph=''
      }
      paragraph+=sentence
    }
    blocks.push(<p key={i}>{inline(paragraph.trim())}</p>)
  }
  return <>{blocks}</>
}

function MentorConversation({panel,togglePanel,initialBusy,previewInitial,approveInitial,updateSaveResult,replanRequest,clearReplan,saveSchedule,openSchedule,deferTest,id,initial,context,lesson,lessonBusy,lessonFeedback,onLessonCommand:runCommand,saveFinish:confirmFinish,requestContext,onMessages,onBusy,saveResults,saveQuestions,openPerformance}: ConversationProps) {
  const [input,setInput] = useState('')
  const inputRef=useRef<HTMLTextAreaElement>(null)
  const initialConfirming=useRef(false)
  const [reminderExpanded,setReminderExpanded]=useState(false)
  const [reminderAction,setReminderAction]=useState<string|null>(null)
  const schedule=context?.schedule
  const reminder=hasOverdueReminder(schedule)
  const reminderProposal=useMemo(()=>schedule && reminder ? suggestOverdueRecovery(schedule,'schedule-reminder-'+newId()) : null,[schedule?.token,reminder])
  const reminderResult=reminderAction ? saveResults[reminderAction] : undefined
  const messagesRef = useRef<HTMLDivElement>(null)
  const [preparing,setPreparing] = useState(false)
  const [contextError,setContextError] = useState('')
  const requestInProgress = useRef(false)
  const freshTurn = useRef(false)
  const {messages,setMessages,sendMessage,status,error,stop} = useChat({
    id, messages:initial?.messages || [],
    transport:new DefaultChatTransport({api:'/api/mentor/chat',prepareSendMessagesRequest:({id,messages,body}) => ({body:{...body,id,messages:messages.slice(-20).map(m=>({...m,parts:m.parts.map(p=>p.type==='text'?{...p,text:p.text.slice(0,m.role==='user'?1200:8000)}:p)}))}})}),
  })
  const finishWithFollowUp = useCallback(async (lessonId:string, result:Promise<LessonResult|undefined>) => {
    const completed = await result
    if (lesson && lesson.id===lessonId && completed?.ok) {
      setMessages(previous=>appendLessonFollowUp(previous,lesson,completed.ok))
    }
  },[lesson,setMessages])
  const saveFinish = useCallback((action:PreparedFinish)=>finishWithFollowUp(action.id,confirmFinish(action)),[finishWithFollowUp,confirmFinish])
  function onLessonCommand(command:LessonCommand) {
    const result = runCommand(command)
    if (command.action==='finish') void finishWithFollowUp(command.id,result)
  }
  const busy = initialBusy || lessonBusy || preparing || status === 'submitted' || status === 'streaming'
  useEffect(() => {onBusy(busy)},[busy,onBusy])
  useEffect(() => { if (status === 'ready' || status === 'error' || status === 'submitted') onMessages(id,messages) },[id,messages,status,onMessages])
  useEffect(() => { const el=messagesRef.current;if(el){const form=el.querySelector('.guide');if(form)form.closest('article')?.scrollIntoView({block:'start'});else el.scrollTop=el.scrollHeight} },[messages,status,contextError])
  useEffect(() => {
    if (status !== 'ready' || !freshTurn.current) return
    const latest=messages[messages.length-1]
    if (latest?.role !== 'assistant') return
    freshTurn.current=false
    for (const part of latest.parts) { const action=readQuestionAction(part); if(action && !saveResults[action.actionId]) saveQuestions(action); const finish=readFinishAction(part);if(finish && !saveResults[finish.actionId]) void saveFinish(finish) }
  },[messages,status,saveResults,saveQuestions,saveFinish])
  async function send(text:string,formPlan?:InitialPreferences) {
    if (!text.trim() || busy || requestInProgress.current) return
    if(lesson)setChatLesson(lesson.id)
    requestInProgress.current=true;setPreparing(true);onBusy(true);setContextError('')
    try {
      const snapshot=await requestContext()
      if(!snapshot) {setContextError('Não consegui acessar seu cronograma agora. Abra o planejamento e tente novamente.');return}
      freshTurn.current=true
      setInput('')
      await sendMessage({text:text.trim(),...(formPlan?{metadata:{formPlan}}:{})},{body:{studyContext:snapshot,formPlan}})
    } catch { setContextError('Não consegui enviar a mensagem. Tente novamente.') }
    finally {requestInProgress.current=false;setPreparing(false);onBusy(false)}
  }
  async function acceptInitial(action:InitialPlanAction,proposal:InitialProposal){
    if(busy||input.trim()||initialConfirming.current||!requiresInitialPlan(context))return
    initialConfirming.current=true
    updateSaveResult(action.actionId,{state:'pending',message:'Confirmando cronograma…'})
    try{
      const result=await approveInitial(proposal)
      updateSaveResult(action.actionId,{state:result.ok?'success':'error',message:result.message})
      if(result.ok)await send('Aceitei o cronograma inicial. Como vamos seguir agora?')
    }catch{updateSaveResult(action.actionId,{state:'error',message:'Não consegui confirmar. Confira o cronograma antes de tentar novamente.'})}
    finally{initialConfirming.current=false}
  }
  function adjustInitial(){
    setInput(current=>current||'Quero ajustar a proposta. ')
    inputRef.current?.focus()
  }
  const scrollToLatest=useCallback(()=>{const el=messagesRef.current;if(el)el.scrollTop=el.scrollHeight},[])
  const handledReplan=useRef<string|null>(null)
  useEffect(()=>{
    if(!replanRequest || handledReplan.current===replanRequest.id || busy || requestInProgress.current) return
    if(replanRequest.mode==='overdue'){
      handledReplan.current=replanRequest.id;clearReplan();setReminderExpanded(true);return
    }
    if(input.trim()){setContextError('Envie ou limpe seu rascunho para pedir uma nova proposta ao Mentor.');return}
    handledReplan.current=replanRequest.id
    clearReplan()
    void send(replanRequest.mode==='reviews'
      ? 'Organize minhas próximas revisões com base nos assuntos concluídos, prazos e desempenho. Mostre uma proposta de datas dentro dos blocos de revisão, sem aplicar ainda.'
      : 'Analise meu cronograma real e as pendências. Proponha novas datas para retomar sem apagar o histórico nem sobrecarregar os dias. Use apenas as vagas autorizadas do meu plano, priorizando os dias regulares. Mostre a proposta antes de aplicar.')
  },[replanRequest,busy,input,clearReplan])
  const latest=messages.at(-1)
  const showForm=!!context&&requiresInitialPlan(context)&&status==='ready'&&latest?.role==='assistant'&&
    !latest.parts.some(p=>readInitialPlanAction(p))&&(
      latest.parts.some(p=>p.type==='tool-showPlanForm'&&p.state==='output-available'&&(p.output as {ok?:boolean})?.ok)||
      (messages.length===2&&messages[0].parts.some(p=>p.type==='text'&&/^(como começamos hoje|quero montar meu primeiro cronograma)[?!. ]*$/i.test(p.text.trim()))))
  function submit(event:FormEvent<HTMLFormElement>) {event.preventDefault();void send(input)}
  const [chatLesson,setChatLesson] = useState<string|null>(null)
  const studying = !!lesson && chatLesson!==lesson.id
  const materials = useMemo(()=>lesson ? messages.slice().reverse().flatMap(m=>m.parts.flatMap(readStudyCards))
    .find(c=>c.date===lesson.date && c.index===lesson.index && c.subjectId===lesson.subjectId)?.sources : undefined,
    [messages,lesson?.id,lesson?.date,lesson?.index,lesson?.subjectId])
  useEffect(()=>{
    const log=messagesRef.current
    if(log && !studying) log.scrollTop=log.scrollHeight
  },[studying])
  const activeGuide = latest && status === 'streaming' ? guideActivity(latest,true) : null
  const welcome = !messages.length && !lesson && !busy && !contextError && !error
  const starters = requiresInitialPlan(context)
    ? ['Como começamos hoje?', 'Quero montar meu primeiro cronograma', 'Como funcionam as revisões?']
    : suggestions
  function draftPrompt(prompt:string) {
    setInput(prompt)
    inputRef.current?.focus()
  }
  return <div className={welcome ? 'mentor-panel mentor-start' : studying ? 'mentor-panel studying' : 'mentor-panel'}>
    {reminder && schedule ? <section className="overdue-reminder" aria-label="Lembrete de estudos atrasados">
      <div className="overdue-reminder-header">
        <span className="overdue-reminder-icon" aria-hidden="true"><CalendarDays size={20}/></span>
        <div className="overdue-reminder-copy" role="status">
          <strong>{schedule.pendingCount ? (schedule.pendingCount===1?'Você tem 1 aula atrasada':`Você tem ${schedule.pendingCount} aulas atrasadas`) : 'Há dias de estudo sem registro'}</strong>
          <small>{schedule.blocked ? 'Conclua ou encerre a sessão atual antes de reorganizar.' : reminderProposal?.rows.length ? `Há novas datas disponíveis para ${reminderProposal.rows.length} ${reminderProposal.rows.length===1?'aula':'aulas'}. Nada será alterado sem sua confirmação.` : reminderProposal ? 'Podemos retomar o cronograma sem apagar seu progresso.' : schedule.pendingCount ? 'Não encontrei vagas adequadas agora. As pendências continuam no cronograma.' : 'Não há aulas específicas registradas nesses dias. Sugestão: retomar o plano de hoje.'}</small>
        </div>
        {reminderProposal ? <button type="button" className="overdue-toggle" aria-expanded={reminderExpanded} onClick={()=>setReminderExpanded(v=>!v)}>{reminderExpanded?'Recolher':'Ver proposta'}<ChevronDown size={15} aria-hidden="true"/></button> : <button type="button" className="overdue-toggle" onClick={openSchedule}>Ver cronograma</button>}
      </div>
      {reminderExpanded && reminderProposal && <div className="overdue-reminder-details">
        <ScheduleProposalCard proposal={reminderProposal} result={saveResults[reminderProposal.actionId]} context={context} busy={busy} onOpen={openSchedule} onConfirm={()=>{setReminderAction(reminderProposal.actionId);void saveSchedule(reminderProposal)}}/>
        <button type="button" className="overdue-alternative" disabled={busy||!!input.trim()} onClick={()=>void send('Tenho aulas atrasadas. Analise as datas disponíveis e sugira outra proposta de recuperação, sem sobrecarregar meus dias. Não aplique antes de eu confirmar.')}>Pedir outra proposta ao Mentor</button>
      </div>}
      {reminderResult?.state==='success' && <small className="overdue-feedback" role="status">{reminderResult.message}</small>}
    </section> : reminderResult?.state==='success' && <div className="overdue-resolved" role="status"><CheckCircle2 size={16} aria-hidden="true"/>{reminderResult.message}<button type="button" className="overdue-toggle" onClick={openSchedule}>Ver cronograma</button></div>}
    <div hidden={welcome||studying} tabIndex={0} ref={messagesRef} className="mentor-messages" role="log" aria-label="Conversa com o mentor" aria-live={busy ? 'off':'polite'}>
      {messages.map(message => {
        const activity = message === latest && status === 'streaming' ? activeGuide : guideActivity(message,false)
        return <article key={message.id} className={`chat-message ${message.role==='user'?'from-user':'from-assistant'}`}>
        {activity && <GuideActivity activity={activity}/>}
        {message.parts.some(part=>part.type==='text'&&part.text.trim()) && (
          <div className="message-bubble">
            <span className="message-author">
              {message.role==='user'?'Você':<><Sparkles size={15} aria-hidden="true"/>Mentor IA</>}
            </span>
            <div className="message-text">
              {message.parts.map((part,index)=>part.type==='text' ? (
                message.role==='assistant'?<FormattedMessage key={index} text={part.text}/>:<FormReceipt key={index} metadata={message.metadata} fallback={part.text}/>
              ):null)}
            </div>
          </div>
        )}
        {message===latest&&showForm&&context&&<MentorFormCard id={id} today={context.date} names={context.disciplines.map(d=>d.name)} disabled={busy||!!input.trim()} submit={(text,p)=>void send(text,p)}/>}
        {message.parts.map((part,index)=>{const action=readInitialPlanAction(part);return action&&status!=='streaming'&&status!=='submitted'?<InitialPlanCard remaining={context?.disciplines.filter(d=>d.name!=='Redação').reduce((n,d)=>n+d.total-d.done,0)??0} key={action.actionId+'-'+index} action={action} active={message===messages.at(-1)&&requiresInitialPlan(context)} busy={busy||!!input.trim()} result={saveResults[action.actionId]} preview={previewInitial} onReady={scrollToLatest} onAccept={proposal=>void acceptInitial(action,proposal)} onAdjust={adjustInitial} onOpen={openSchedule}/>:null})}{message.parts.map((part,index)=>{const cards=readStudyCards(part);return !requiresInitialPlan(context)&&cards.length>0?<div key={`cards-${index}`} className="mentor-study-cards">{cards.map(card=><StudyBlockCard key={`${card.date}-${card.index}`} card={card} context={context} lesson={lesson} disabled={lessonBusy||busy} onCommand={onLessonCommand}/>)}</div>:null})}{message.parts.map((part,index)=>{const selection=readStudyResources(part);return selection?<StudyResourcesCard key={`resources-${index}`} selection={selection}/>:null})}{message.parts.map((part,index)=>{const spec=readPracticeAction(part);return spec?<PracticeInvitation key={`practice-${index}`} spec={spec}/>:null})}{message.parts.map((part,index)=>{const proposal=readScheduleAction(part);return proposal?<ScheduleProposalCard key={`schedule-${index}`} proposal={proposal} result={saveResults[proposal.actionId]} context={context} busy={busy} onConfirm={()=>void saveSchedule(proposal)} onOpen={openSchedule}/>:null})}{message.parts.map((part,index)=>{const finish=readFinishAction(part);if(!finish)return null;const result=saveResults[finish.actionId];return <div key={`finish-${index}`} className={`mentor-save-result ${result?.state||'pending'}`} role="status"><span>{result?.message || (busy?'Preparando a conclusão…':'Conclusão preparada.')}</span>{(!result&&!busy||result?.state==='error')&&<button type="button" disabled={busy} onClick={()=>void saveFinish(finish)}>Confirmar conclusão</button>}</div>})}{message.parts.map((part,index)=>{const action=readQuestionAction(part);if(!action)return null;const result=saveResults[action.actionId];return <div key={index} className={`mentor-save-result ${result?.state || 'pending'}`} role="status"><span>{result?.message || (busy ? 'Preparando o registro…' : 'Registro preparado.')}</span>{result?.state==='success' && <button type="button" onClick={openPerformance}>Ver desempenho</button>}{(!result && !busy || result?.state==='error') && <button type="button" onClick={()=>saveQuestions(action)}>Salvar registro</button>}</div>})}
        {message.role==='assistant' && pendingTestFrom(message) && <div className="lesson-choices">
          <a className="suggestion practice-invite-link" href={practiceHref(pendingTestFrom(message)!)} target="_blank" rel="noopener noreferrer">Fazer questões de teste <ExternalLink size={14}/></a>
          {message===messages.at(-1)&&!lesson&&<>
            <button type="button" className="suggestion" disabled={busy} onClick={()=>deferTest(pendingTestFrom(message)!)}>Deixar para depois</button>
            {followUpChoices.map(([label,prompt])=><button key={label} type="button" className="suggestion" disabled={busy} onClick={()=>void send(prompt)}>{label}</button>)}
          </>}
        </div>}
      </article>})}
      {busy && !activeGuide && <p className="thinking-indicator" role="status">{preparing && status==='ready'?'Consultando seu planejamento…':'Mentor preparando a resposta…'}</p>}
      {(contextError || error) && <p className="mentor-error" role="alert">{contextError || 'Não consegui responder. Verifique o AI Gateway e tente novamente.'}</p>}
    </div>
    {lesson && <div className="session-area">
      {studying && <ActiveLessonCard lesson={lesson} disabled={lessonBusy} onCommand={onLessonCommand} sources={materials} expanded/>}
      <button type="button" className="session-switch" aria-expanded={!studying} onClick={()=>setChatLesson(studying?lesson.id:null)}>
        {studying?<MessageCircle size={16}/>:<Timer size={16}/>}
        {studying?'Ver conversa':'Voltar à aula'}
      </button>
    </div>}
    {lessonFeedback && <p className={`lesson-feedback ${lessonFeedback.ok?'success':'error'}`} role="status">{lessonFeedback.message}</p>}
    {welcome && <div className="mentor-intro">
      <h1>Vamos estudar com o <span>Mentor IA</span>?</h1>
      <p>{requiresInitialPlan(context) ? 'Monte seu plano para o ENEM no seu ritmo.' : 'Confira o plano de hoje, revise um assunto ou tire uma dúvida.'}</p>
    </div>}
    <form className="mentor-form" onSubmit={submit}>
      <label className="sr-only" htmlFor="mentor-question">Escreva sua pergunta para o mentor</label>
      <textarea ref={inputRef} id="mentor-question" value={input} onChange={event=>setInput(event.target.value)} placeholder={welcome?'O que você quer estudar hoje?':'Pergunte ao Mentor…'} rows={welcome?2:1} maxLength={1200} disabled={busy} onKeyDown={event=>{if(event.key==='Enter'&&!event.shiftKey&&!event.nativeEvent.isComposing&&event.keyCode!==229){event.preventDefault();event.currentTarget.form?.requestSubmit()}}}/>
      <div className="mentor-form-footer">
        <button className="mentor-more" type="button" popoverTarget="mentor-tools" title="Atalhos de estudo" aria-label="Atalhos de estudo"><Plus size={19}/></button>
        <div id="mentor-tools" popover="auto">
          <button type="button" popoverTarget="mentor-today" onClick={event=>event.currentTarget.closest<HTMLElement>('[popover]')?.hidePopover()}><BookOpen/>Seu estudo de hoje</button>
          <button type="button" popoverTarget="mentor-tools" popoverTargetAction="hide" onClick={openSchedule}><CalendarDays/>Abrir cronograma</button>
          <button type="button" popoverTarget="mentor-tools" popoverTargetAction="hide" onClick={openPerformance}><ChartNoAxesColumn/>Ver desempenho</button>
          <button type="button" popoverTarget="mentor-tools" popoverTargetAction="hide" disabled={busy||!!input.trim()} onClick={()=>draftPrompt('Quero praticar questões sobre ')}><Target/>Praticar questões</button>
        </div>
        <span className="composer-status">{input.length ? input.length+' / 1200' : <><Sparkles size={15}/>Mentor IA</>}</span>
        {status==='submitted'||status==='streaming'
          ? <button className="send-button" type="button" aria-label="Parar resposta" onClick={()=>{freshTurn.current=false;stop()}}><Square size={15}/></button>
          : <button className="send-button" type="submit" aria-label="Enviar pergunta" disabled={!input.trim()||busy}><ArrowUp size={21}/></button>}
      </div>
    </form>
    {welcome && <>
      <div className="mentor-shortcuts">
        {shortcuts.map(option=><button key={option.title} type="button" aria-expanded={panel===option}
          onClick={()=>togglePanel(option)}><option.icon/>{option.title}</button>)}
      </div>
      <div className="mentor-prompts">
        {starters.map((prompt,index)=>{
          const Icon=[Sparkles,BookOpen,Target,CheckCircle2][index]
          return <button key={prompt} type="button" disabled={!!input.trim()} onClick={()=>void send(prompt)}>
            <Icon size={18}/>{prompt}<ArrowUpRight size={16}/>
          </button>
        })}
      </div>
    </>}
  </div>
}
