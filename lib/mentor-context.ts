import { validateInitialApproval } from './mentor-onboarding.ts'
import { validateScheduleContext } from './mentor-schedule.ts'
/** A leitura do navegador é validada e limitada antes de entrar no contexto do modelo. */
type Subject = { id: number; discipline: string; name: string; unit: string | null }
type RecordValue = Record<string, unknown>
const obj = (value: unknown): RecordValue => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Contexto inválido')
  return value as RecordValue
}
const num = (v: unknown, max = 10_000_000): number => {
  if (typeof v !== 'number' || !Number.isSafeInteger(v) || v < 0 || v > max) throw new Error('Número inválido')
  return v
}
const date = (v: unknown): string => {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v) || !Number.isFinite(Date.parse(v)) || new Date(v).toISOString().slice(0,10) !== v) throw new Error('Data inválida')
  return v
}
const flags = (v: unknown): boolean => { if (typeof v !== 'boolean') throw new Error('Estado inválido'); return v }
const list = (v: unknown, max: number): unknown[] => { if (!Array.isArray(v) || v.length > max) throw new Error('Lista inválida'); return v }
const status = (v: unknown): string => { if (typeof v !== 'string' || !['nao_iniciado','em_andamento','concluido'].includes(v)) throw new Error('Status inválido'); return v }
const countFields = <K extends string>(v: RecordValue, keys: K[]) => Object.fromEntries(keys.map(k => [k, num(v[k])])) as Record<K, number>

export function validateMentorContext(raw: unknown, subjects: Subject[], disciplines: string[]) {
  const v = obj(raw)
  if (v.version !== 1) throw new Error('Versão de contexto inválida')
  const currentDate = date(v.date)
  const subjectById = new Map(subjects.map(s => [s.id,s]))
  const discipline = (d: unknown, extra: string[] = []) => { if (typeof d !== 'string' || ![...disciplines,...extra].includes(d)) throw new Error('Disciplina inválida'); return d }
  const subjectId = (id: unknown, d?: string) => {
    if (id === null) return null
    const s = subjectById.get(num(id)); if (!s || (d && s.discipline !== d)) throw new Error('Assunto inválido'); return s.id
  }
  const totalsRaw = obj(v.totals)
  const totals = { ...countFields(totalsRaw,['todayMinutes','totalMinutes','goalMinutes','subjectsDone','subjectsStarted','subjectsPending','questions','hits','streak','essaysDone','essaysTotal']), accuracy: totalsRaw.accuracy === null ? null : num(totalsRaw.accuracy,100) }
  if (totals.hits > totals.questions || totals.subjectsDone + totals.subjectsStarted + totals.subjectsPending !== subjects.length || totals.essaysDone > totals.essaysTotal) throw new Error('Totais inconsistentes')
  let week = list(v.week,7).map(rawDay => {
    const day = obj(rawDay)
    return { date: date(day.date), blocks: list(day.blocks,8).map(rawBlock => {
      const b = obj(rawBlock), d = discipline(b.discipline,['Revisões','Redação'])
      if (!['disciplina','revisao','redacao'].includes(String(b.kind))) throw new Error('Bloco inválido')
      const id = subjectId(b.subjectId,d), start = num(b.start,1800), end = num(b.end,2160), minutes = num(b.minutes,300)
      if (end-start !== minutes) throw new Error('Horário inválido')
      return { index:num(b.index,8), discipline:d, kind:b.kind, subjectId:id, subject: id ? subjectById.get(id)?.name ?? null : null, unit: id ? subjectById.get(id)?.unit ?? null : null, start,end,minutes,done:flags(b.done),skip:flags(b.skip),subjectStatus:b.subjectStatus === null ? null : status(b.subjectStatus) }
    }) }
  })
  if (week.length !== 7 || new Set(week.map(d => d.date)).size !== 7 || !week.some(d => d.date === currentDate)) throw new Error('Semana inválida')
  const progress = list(v.subjects,subjects.length).map(rawSubject => {
    const st = obj(rawSubject), id = subjectId(st.id)
    if (id === null) throw new Error('Assunto inválido')
    return { id,status:status(st.status),minutes:num(st.minutes),questions:num(st.questions),hits:num(st.hits) }
  })
  const disciplineProgress = list(v.disciplines,disciplines.length).map(value => { const d=obj(value); return { name:discipline(d.name),...countFields(d,['total','done','doing','minutes','questions','hits']) } })
  const review = obj(v.reviews), flash = obj(v.flashcards)
  const reviews = { ...countFields(review,['today','late','upcoming','done','omitted']), due:list(review.due,30).map(value => { const r=obj(value);return { subjectId:subjectId(r.subjectId),due:date(r.due) } }) }
  const flashcards = { ...countFields(flash,['total','due']), disciplines:list(flash.disciplines,disciplines.length).map(value => { const d=obj(value);return { name:discipline(d.name),...countFields(d,['total','due']) } }) }
  const recentQuestions = list(v.recentQuestions,20).map(value => { const q=obj(value), d=discipline(q.discipline); const count=num(q.count), hits=num(q.hits); if (hits>count) throw new Error('Questões inválidas'); return {date:date(q.date),discipline:d,subjectId:subjectId(q.subjectId,d),count,hits} })
  const recentSessions = list(v.recentSessions,20).map(value => { const s=obj(value),d=discipline(s.discipline,['Geral']); return {date:date(s.date),discipline:d,subjectId:subjectId(s.subjectId,d),minutes:num(s.minutes)} })
  let timer: { subjectId:number|null; state:string; minutes:number } | null = null
  if (v.timer !== null) { const t=obj(v.timer); if (t.state !== 'running' && t.state !== 'paused') throw new Error('Cronômetro inválido');timer={subjectId:subjectId(t.subjectId),state:t.state,minutes:num(t.minutes)} }
  let lesson: MentorLesson | null = null
  if (v.lesson != null) {
    const l = obj(v.lesson), d = discipline(l.discipline,['Revisões','Redação'])
    const id = subjectId(l.subjectId,d), lessonDate = date(l.date)
    const plannedMinutes = num(l.plannedMinutes,300), targetSeconds = num(l.targetSeconds,86400), elapsedSeconds = num(l.elapsedSeconds,86400)
    if (typeof l.id !== 'string' || !/^[a-zA-Z0-9-]{1,100}$/.test(l.id) || typeof l.kind !== 'string' || !['disciplina','revisao','redacao'].includes(l.kind) || typeof l.status !== 'string' || !['running','paused','checkpoint'].includes(l.status) || lessonDate > currentDate || !plannedMinutes || targetSeconds < plannedMinutes*60 || elapsedSeconds > targetSeconds || (l.status === 'checkpoint' && elapsedSeconds !== targetSeconds) || (l.kind === 'disciplina' && id === null)) throw new Error('Aula inválida')
    lesson = { id:l.id,date:lessonDate,index:num(l.index,7),subjectId:id,discipline:d,kind:l.kind as MentorLesson['kind'],subject:id ? subjectById.get(id)?.name ?? null : null,unit:id ? subjectById.get(id)?.unit ?? null : null,plannedMinutes,targetSeconds,elapsedSeconds,status:l.status as MentorLesson['status'] }
  }
  const schedule=validateScheduleContext(v.schedule,subjects,currentDate)
  // Never allow a reference week to introduce historical lessons before the learner actually started.
  if(schedule) week=week.map(day=>day.date<currentDate && (!schedule.startedAt || day.date<schedule.startedAt)?{...day,blocks:[]}:day)
  const onboarding=validateInitialApproval(v.onboarding)
  const reviewIntervals=v.reviewIntervals==null?null:list(v.reviewIntervals,20).map(n=>num(n,3650))
  if(reviewIntervals?.some(n=>n===0))throw Error('Intervalo inválido')
  const preferredStartHour=v.preferredStartHour==null?8:num(v.preferredStartHour,23)
  return {version:1,date:currentDate,week,schedule,onboarding,reviewIntervals,preferredStartHour,totals,disciplines:disciplineProgress,subjects:progress,reviews,flashcards,recentQuestions,recentSessions,timer,lesson}
}
export type MentorLesson = { id:string;date:string;index:number;subjectId:number|null;discipline:string;kind:'disciplina'|'revisao'|'redacao';subject:string|null;unit:string|null;plannedMinutes:number;targetSeconds:number;elapsedSeconds:number;status:'running'|'paused'|'checkpoint' }
export type MentorContext = ReturnType<typeof validateMentorContext>

export function studyTime(minutes:number) {
  const time = [Math.floor(minutes/60)%24,minutes%60].map(n=>String(n).padStart(2,'0')).join(':')
  return minutes >= 1440 ? time+' (dia seguinte)' : time
}

export function describeMentorContext(context: MentorContext | null, subjects: Subject[]) {
  if (!context) return 'Não há dados de progresso disponíveis nesta requisição. Não invente dados, horários ou status; explique que não foi possível consultar o cronograma atual.'
  const dictionary = new Map(subjects.map(s => [s.id,s]))
  const names = new Set<number>()
  for (const day of context.week) for (const block of day.blocks) if (block.subjectId) names.add(block.subjectId)
  for (const st of context.subjects) names.add(st.id)
  for (const r of context.reviews.due) if (r.subjectId) names.add(r.subjectId)
  for (const r of [...context.recentQuestions,...context.recentSessions]) if (r.subjectId) names.add(r.subjectId)
  if (context.lesson?.subjectId) names.add(context.lesson.subjectId)
  if (context.timer?.subjectId) names.add(context.timer.subjectId)
  const known = [...names].map(id => { const s=dictionary.get(id)!;return [id,s.discipline,s.unit,s.name] })
  return `Dados reais do painel no momento do envio. schedule.startedAt nulo significa que os estudos ainda não começaram e não há atraso. onboarding indica se existe um plano inicial aceito; sem aprovação válida os blocos são somente referência. Com aprovação válida, a data do plano não é data de estudo; só a primeira atividade real inicia os estudos. A data atual e o início real deste contexto prevalecem sobre mensagens antigas. Nunca trate datas anteriores ao início como aulas atrasadas. schedule.pendingCount é a quantidade de aulas de disciplina atrasadas identificadas (assuntos únicos); missedDays é apenas dias sem registro; unrecordedDays conta dias recentes sem assuntos específicos identificados. Para estes, sugira retomar o plano atual sem inventar aulas. Aulas movidas ou concluídas não contam novamente. Não conte pendências a partir de week, que também inclui prescrição futura. schedule.tasks são tarefas reais identificadas e suas vagas disponíveis; missedDays conta dias sem registro após o início, não assuntos inventados. schedule.token identifica a proposta atual. O prazo original das revisões é preservado; o campo from das tarefas review é esse prazo. Não confunda um dia sem registro com fracasso do estudante. Se schedule.blocked, nenhuma proposta aplicável pode ser criada até encerrar ou descartar o cronômetro. Use horários locais no formato HH:MM para start/end e minutos para a duração dos blocos. "subjects" contém TODOS os assuntos com alguma atividade ou status diferente de nao_iniciado; os IDs ausentes estão não iniciados. "done" é conclusão do bloco; não confunda com a conclusão do assunto. "skip" é bloco pulado, não acumula automaticamente. O cronômetro em andamento é separado do tempo já registrado. lesson descreve a aula guiada ativa (pode ser de dias anteriores); checkpoint significa que atingiu a duração prevista e aguarda confirmação, NÃO conclusão. Retome uma aula ativa antes de sugerir iniciar outra. Listas recentes têm até 20 registros e não substituem os totais; due contém até 30 revisões vencidas/hoje e omitted informa o restante. Não há texto de anotações ou conteúdo de cartões neste resumo. Priorize o primeiro bloco disponível do dia e o progresso real, sem sugerir reiniciar temas concluídos. Se hoje for domingo sem aulas confirmadas ou não houver blocos restantes, diga isso.\n${JSON.stringify(context,(key,value)=> (key==='start'||key==='end') && typeof value==='number' ? studyTime(value) : value)}\nDicionário de assuntos associados [id, disciplina, unidade, título]:\n${JSON.stringify(known)}`
}
