import type { UIMessage } from 'ai'

export type SaveResult = { state: 'pending' | 'success' | 'error'; message: string }
export type Conversation = { id: string; title: string; updatedAt: number; messages: UIMessage[] }
export type MentorHistory = { importedStandalone?: boolean; version: 1; activeId: string | null; conversations: Conversation[]; saveResults: Record<string, SaveResult> }
export const HISTORY_KEY = 'planejamed:mentor-history:v1'
export function emptyHistory(): MentorHistory { return { version: 1, activeId: null, conversations: [], saveResults: {} } }
export function conversationTitle(messages: UIMessage[]) {
  const first = messages.find(m => m.role === 'user')
  const text = first?.parts.filter(p => p.type === 'text').map(p => p.text).join(' ').trim().replace(/\s+/g, ' ') || 'Conversa sem título'
  return text.length > 62 ? `${text.slice(0, 59).trim()}…` : text
}
export function upsertConversation(history: MentorHistory, id: string, messages: UIMessage[], now = Date.now()): MentorHistory {
  if (!messages.length) return history
  const previous = history.conversations.find(c => c.id === id)
  if (previous && JSON.stringify(previous.messages) === JSON.stringify(messages)) return history
  return { ...history, activeId:id, conversations:[{id,title:conversationTitle(messages),updatedAt:now,messages:JSON.parse(JSON.stringify(messages)) as UIMessage[]},...history.conversations.filter(c => c.id !== id)] }
}
export function removeConversation(history: MentorHistory, id: string, emptyId: string): MentorHistory {
  const conversations = history.conversations.filter(c => c.id !== id)
  return { ...history, conversations, activeId: history.activeId === id ? emptyId : history.activeId }
}

export function parseHistory(raw: string | null): MentorHistory {
  if (!raw) return emptyHistory()
  const value = JSON.parse(raw) as MentorHistory
  if (value?.version !== 1 || !Array.isArray(value.conversations) || !value.saveResults || typeof value.saveResults !== 'object') throw new Error('Histórico inválido')
  const conversations = value.conversations.filter(c => c && typeof c.id === 'string' && typeof c.title === 'string' && Number.isFinite(c.updatedAt) && Array.isArray(c.messages) && c.messages.every(m => m && typeof m.id === 'string' && (m.role === 'user' || m.role === 'assistant') && Array.isArray(m.parts) && m.parts.every(p => p && typeof p.type === 'string')))
  const activeId = conversations.some(c => c.id === value.activeId) ? value.activeId : conversations[0]?.id ?? null
  const saveResults = Object.fromEntries(Object.entries(value.saveResults).filter(([,r]) => r && (r.state === 'success' || r.state === 'error') && typeof r.message === 'string'))
  return {version:1,activeId,conversations,saveResults, ...(value.importedStandalone ? {importedStandalone:true} : {})}
}

export type PendingTest = {id:string;topic:string;discipline:string;date:string;subjectId?:number|null}
export function pendingTestFrom(message:UIMessage):PendingTest|null {
  const test = (message.metadata as {test?:PendingTest}|undefined)?.test
  return test && message.id==='lesson-followup:'+test.id && typeof test.topic==='string' ? test : null
}

export function appendLessonFollowUp(messages:UIMessage[], lesson:{id:string;subject:string|null;discipline:string;date:string;subjectId?:number|null}, success:boolean):UIMessage[] {
  const id = 'lesson-followup:' + lesson.id
  if (!success || messages.some(message=>message.id===id)) return messages
  const topic = lesson.subject || lesson.discipline
  const text = `Vi que você concluiu a aula de ${topic}! Que tal testar o que aprendeu?`
  const test:PendingTest = {id:lesson.id,topic,discipline:lesson.discipline,date:lesson.date,subjectId:lesson.subjectId??null}
  return [...messages,{id,role:'assistant',metadata:{test},parts:[{type:'text',text}]}]
}

// O balão e a tela grande da edição estática gravavam históricos independentes.
export function restorePlannerHistory(storage: Storage): MentorHistory {
  const history = parseHistory(storage.getItem(HISTORY_KEY))
  if (history.importedStandalone) return history
  const read = (key:string) => {
    try { return JSON.parse(storage.getItem(key) || 'null') }
    catch { return null }
  }
  const threads = read('planejamed.mentorThreads')?.threads
  const compact = read('planejamed.mentorChat')
  const sources = Array.isArray(threads) ? threads.slice(0,30) : []
  if (compact) sources.push(compact)
  for (const source of sources) {
    if (!Array.isArray(source?.messages)) continue
    const messages:UIMessage[] = []
    for (const m of source.messages.slice(-60)) {
      if (!['user','assistant'].includes(m?.role) || typeof m.content !== 'string' || !m.content.trim()) continue
      messages.push({id:crypto.randomUUID(),role:m.role,parts:[{type:'text',text:m.content}]})
    }
    if (!messages.length) continue
    const title = typeof source.title === 'string' && source.title.trim() ? source.title.slice(0,120) : conversationTitle(messages)
    history.conversations.push({id:crypto.randomUUID(),title,updatedAt:Date.parse(source.updatedAt)||Date.now(),messages})
  }
  history.activeId ??= history.conversations[0]?.id ?? null
  return {...history,importedStandalone:true}
}
