import { requiresInitialPlan } from './mentor-onboarding.ts'
import type { MentorContext } from './mentor-context'
import type { ResourceSource } from './study-resources'

export type StudyCardData = {
  date:string; index:number; discipline:string; kind:string; subjectId:number|null;
  subject:string|null; unit:string|null; start:number; end:number; minutes:number; sources?:ResourceSource[];
}
export type LessonCommand =
  | { action:'start';date:string;index:number;subjectId:number|null }
  | { action:'pause'|'resume'|'extend'|'finish'|'discard';id:string }
export type LessonResult = { ok:boolean;message:string }

export function selectStudyCards(context: MentorContext | null, indexes: unknown): StudyCardData[] {
  if (!context || requiresInitialPlan(context) || !Array.isArray(indexes) || !indexes.length || indexes.length > 7 || indexes.some(index => !Number.isInteger(index))) return []
  const day = context.week.find(d => d.date === context.date)
  if (!day) return []
  const unique = [...new Set(indexes as number[])]
  const blocks = unique.map(index => day.blocks.find(b => b.index === index && !b.done && !b.skip && (b.kind !== 'disciplina' || b.subjectId !== null) && (b.kind !== 'revisao' || !context.onboarding || context.reviews.due.length>0)))
  if (blocks.some(b => !b)) return []
  return blocks.map(b => ({
    date:day.date,index:b!.index,discipline:b!.discipline,kind:String(b!.kind),subjectId:b!.subjectId,
    subject:b!.subject ?? null,unit:b!.unit ?? null,start:b!.start,end:b!.end,minutes:b!.minutes,
  }))
}

// A ferramenta só pode encerrar depois de um relato explícito, não de uma previsão ou pergunta.
export function reportsLessonCompletion(message:string) {
  const normalized = message.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim()
  if (/\?|\b(nao|quase|quando|se|ainda|talvez|vou|pretendo|preciso|devo|poderia)\b/.test(normalized)) return false
  return /\b(terminei|conclui|finalizei|acabei|completei)\b/.test(normalized)
}

export const followUpChoices = [
  ['Tirar dúvidas','Pergunte qual é minha dúvida sobre a aula que acabei de concluir e aguarde minha resposta.'],
  ['Próxima aula','Consulte meu cronograma e mostre o card da próxima aula pendente de hoje. Se não houver mais aulas hoje, avise.'],
] as const
