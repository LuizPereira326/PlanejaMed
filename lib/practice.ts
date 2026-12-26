import curriculum from '../public/cronograma-planejativo.json' with { type: 'json' }

export type Difficulty = 'basico'|'intermediario'|'enem'
export const practiceCounts = [3,5,10] as const
export const difficulties:Difficulty[] = ['basico','intermediario','enem']
export const practiceDisciplines=curriculum.disciplines.map(d=>d.name)
export const practiceSubjects=curriculum.subjects
export const SESSION_PREFIX='planejamed:practice-session:v1:'
export const RESULT_PREFIX='planejamed:practice-result:v1:'
export type PracticeSpec={id:string;discipline:string;subjectId:number|null;topic:string;count:number;difficulty:Difficulty}
export type PracticeSeed={id:string;discipline?:string;subjectId?:number|null;topic?:string;count?:number;difficulty?:Difficulty}
export type PracticeQuestion={prompt:string;options:string[];correct:number;explanation:string}
export type PracticeSession={version:1;spec:PracticeSpec;questions:PracticeQuestion[];answers:number[];finishedDate:string|null}
export type PracticeResult={version:1;id:string;date:string;discipline:string;subjectId:number|null;count:number;hits:number;synced:boolean}
const validId=(id:unknown):id is string=>typeof id==='string'&&/^[a-zA-Z0-9-]{1,110}$/.test(id)
const clean=(s:unknown,max:number)=>typeof s==='string'&&s.trim().length>0&&s.trim().length<=max?s.trim():null
const normalize=(s:string)=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim()
export function validatePracticeSpec(value:unknown):PracticeSpec|null {
  if(!value||typeof value!=='object')return null
  const v=value as Partial<PracticeSpec>
  if(!validId(v.id)||typeof v.discipline!=='string'||!practiceDisciplines.includes(v.discipline)||!practiceCounts.includes(v.count as 3|5|10)||!difficulties.includes(v.difficulty as Difficulty))return null
  const subject=v.subjectId==null?null:practiceSubjects.find(s=>s.id===v.subjectId&&s.discipline===v.discipline)
  if(v.subjectId!=null&&!subject)return null
  const topic=subject?.name??clean(v.topic,400)
  if(!topic)return null
  return {id:v.id,discipline:v.discipline,subjectId:subject?.id??null,topic,count:v.count!,difficulty:v.difficulty!}
}
export function resolvePracticeSubject(discipline:string,subjectId:number|null|undefined,topic:string) {
  if(subjectId!=null)return practiceSubjects.find(s=>s.id===subjectId&&s.discipline===discipline)?.id??null
  const matches=practiceSubjects.filter(s=>s.discipline===discipline&&normalize(s.name)===normalize(topic))
  return matches.length===1?matches[0].id:null
}
export function practiceHref(seed:PracticeSeed) {
  if(!validId(seed.id))return '/questoes'
  const q=new URLSearchParams({id:seed.id})
  if(seed.discipline)q.set('disciplina',seed.discipline)
  const subjectId=resolvePracticeSubject(seed.discipline??'',seed.subjectId,seed.topic??'')
  if(subjectId!==null)q.set('assunto',String(subjectId))
  if(seed.topic)q.set('tema',seed.topic.slice(0,400))
  if(seed.count&&practiceCounts.includes(seed.count as 3|5|10))q.set('n',String(seed.count))
  if(seed.difficulty&&difficulties.includes(seed.difficulty))q.set('nivel',seed.difficulty)
  return '/questoes?'+q.toString()
}
export function parsePracticeSeed(params:URLSearchParams, fallbackId:string):PracticeSeed {
  const id=params.get('id'), discipline=params.get('disciplina')??'', topic=(params.get('tema')??'').slice(0,400)
  const count=Number(params.get('n')), difficulty=params.get('nivel') as Difficulty
  const subjectId=params.has('assunto')?Number(params.get('assunto')):null
  const actual=practiceDisciplines.includes(discipline)?discipline:''
  return {id:validId(id)?id:fallbackId,discipline:actual,subjectId:resolvePracticeSubject(actual,subjectId,topic),topic,count:practiceCounts.includes(count as 3|5|10)?count:5,difficulty:difficulties.includes(difficulty)?difficulty:'basico'}
}
export function validatePracticeQuestions(value:unknown,count:number):PracticeQuestion[]|null {
  if(!Array.isArray(value)||value.length!==count)return null
  const validated:PracticeQuestion[]=[]
  for(const q of value){
    if(!q||typeof q!=='object'||!clean(q.prompt,1800)||!clean(q.explanation,1800)||!Array.isArray(q.options)||q.options.length!==5||!Number.isInteger(q.correct)||q.correct<0||q.correct>4)return null
    const options=q.options.map((o:unknown)=>clean(o,500))
    if(options.some((o:unknown)=>o===null)||new Set(options.map((o:string)=>normalize(o))).size!==5)return null
    validated.push({prompt:q.prompt.trim(),options,correct:q.correct,explanation:q.explanation.trim()})
  }
  if(new Set(validated.map(q=>normalize(q.prompt))).size!==count)return null
  return validated
}
export function validatePracticeSession(value:unknown,id:string):PracticeSession|null {
  if(!value||typeof value!=='object')return null
  const v=value as Partial<PracticeSession>
  const spec=validatePracticeSpec(v.spec)
  if(v.version!==1||!spec||spec.id!==id)return null
  const questions=validatePracticeQuestions(v.questions,spec.count)
  if(!questions||!Array.isArray(v.answers)||v.answers.length>questions.length||v.answers.some(x=>!Number.isInteger(x)||x<0||x>4))return null
  if(v.finishedDate!==null&&(!validLocalDate(v.finishedDate)||!v.answers.length))return null
  return {version:1,spec,questions,answers:v.answers,finishedDate:v.finishedDate}
}
export function recordPracticeAnswer(session:PracticeSession,index:number,answer:number):PracticeSession|null {
  if(session.finishedDate!==null||index!==session.answers.length||index>=session.questions.length||!Number.isInteger(answer)||answer<0||answer>4)return null
  return {...session,answers:[...session.answers,answer]}
}
export function practiceScore(session:PracticeSession) {
  const count=session.answers.length,hits=session.answers.reduce((n,answer,i)=>n+Number(answer===session.questions[i].correct),0)
  return {count,hits,errors:count-hits,percent:count?Math.round(hits*100/count):0}
}
export function localStudyDate(date=new Date()) {
  return [date.getFullYear(),String(date.getMonth()+1).padStart(2,'0'),String(date.getDate()).padStart(2,'0')].join('-')
}
function validLocalDate(date:unknown):date is string {
  if(typeof date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(date))return false
  const parsed=new Date(date+'T12:00:00')
  return Number.isFinite(parsed.getTime())&&localStudyDate(parsed)===date
}
export function finishPractice(session:PracticeSession,date=localStudyDate()):PracticeSession|null {
  if(!session.answers.length||!validLocalDate(date)||date>localStudyDate())return null
  return session.finishedDate?session:{...session,finishedDate:date}
}
export function resultFromPractice(session:PracticeSession):PracticeResult|null {
  if(!session.finishedDate||!session.answers.length)return null
  const {count,hits}=practiceScore(session)
  return {version:1,id:session.spec.id,date:session.finishedDate,discipline:session.spec.discipline,subjectId:session.spec.subjectId,count,hits,synced:false}
}
export function parseStoredSession(raw:string|null,id:string):PracticeSession|null {
  if(!raw)return null
  try{return validatePracticeSession(JSON.parse(raw),id)}catch{return null}
}

type PracticeStorage=Pick<Storage,'getItem'|'setItem'>
export function savePracticeSnapshot(storage:PracticeStorage,next:PracticeSession,previous:PracticeSession|null):'saved'|'conflict'|'error' {
  try{
    const key=SESSION_PREFIX+next.spec.id
    const raw=storage.getItem(key)
    if(raw!==null){
      const current=parseStoredSession(raw,next.spec.id)
      if(!current||!previous||JSON.stringify(current)!==JSON.stringify(previous))return 'conflict'
    }else if(previous)return 'conflict'
    const encoded=JSON.stringify(next)
    storage.setItem(key,encoded)
    return storage.getItem(key)===encoded?'saved':'error'
  }catch{return 'error'}
}
export function enqueuePracticeResult(storage:PracticeStorage,session:PracticeSession):'queued'|'synced'|'error' {
  const result=resultFromPractice(session)
  if(!result)return 'error'
  try{
    const key=RESULT_PREFIX+result.id, raw=storage.getItem(key)
    if(raw){
      const existing=JSON.parse(raw)
      if(existing?.version!==1||existing.id!==result.id||existing.date!==result.date||existing.discipline!==result.discipline||existing.subjectId!==result.subjectId||existing.count!==result.count||existing.hits!==result.hits||typeof existing.synced!=='boolean')return 'error'
      return existing.synced?'synced':'queued'
    }
    const encoded=JSON.stringify(result)
    storage.setItem(key,encoded)
    return storage.getItem(key)===encoded?'queued':'error'
  }catch{return 'error'}
}
