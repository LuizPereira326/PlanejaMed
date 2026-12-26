type Subject = { id:number; discipline:string; name:string }
type Row = Record<string,unknown>
export type ScheduleOption = { id:string; date:string; index:number; capacity:number; used:number; sunday:boolean }
export type ScheduleTask = { id:string; kind:'study'|'review'; subjectId:number; subject:string; discipline:string; from:string; index:number|null; minutes:number; accuracy:number|null; options:ScheduleOption[] }
export type ScheduleContext = { startedAt:string|null; gapDays:number; missedDays:number; unrecordedDays:number; pendingCount:number; needsRecovery:boolean; blocked:boolean; token:string; tasks:ScheduleTask[] }
export type ScheduleChoice = {taskId:string;optionId:string}
export type ScheduleProposal = {actionId:string;token:string;archive:boolean;choices:ScheduleChoice[];missedDays:number;pendingCount:number;rows:{taskId:string;kind:'study'|'review';subject:string;discipline:string;from:string;date:string;minutes:number;sunday:boolean;accuracy:number|null}[]}
const asObject=(x:unknown):Row=>{if(!x||typeof x!=='object'||Array.isArray(x))throw Error('Proposta inválida');return x as Row}
const int=(x:unknown,max:number)=>{if(typeof x!=='number'||!Number.isSafeInteger(x)||x<0||x>max)throw Error('Número inválido');return x}
const bool=(x:unknown)=>{if(typeof x!=='boolean')throw Error('Estado inválido');return x}
const date=(x:unknown)=>{if(typeof x!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(x)||!Number.isFinite(Date.parse(x))||new Date(x).toISOString().slice(0,10)!==x)throw Error('Data inválida');return x}
const days=(a:string,b:string)=>(Date.parse(b)-Date.parse(a))/86400000
const array=(x:unknown,max:number)=>{if(!Array.isArray(x)||x.length>max)throw Error('Lista inválida');return x}
const dow=(d:string)=>new Date(d+'T00:00:00Z').getUTCDay()

// The browser is the source of truth for slots; the API accepts only bounded canonical options.
export function validateScheduleContext(raw:unknown,subjects:Subject[],today:string):ScheduleContext|null {
  if(raw==null)return null
  const c=asObject(raw),startedAt=c.startedAt===null?null:date(c.startedAt)
  if(startedAt && startedAt>today)throw Error('Início inválido')
  const gapDays=int(c.gapDays,100000),missedDays=int(c.missedDays,100000),pendingCount=int(c.pendingCount,subjects.length)
  const blocked=bool(c.blocked),needsRecovery=bool(c.needsRecovery),unrecordedDays=int(c.unrecordedDays??0,missedDays)
  if(typeof c.token!=='string'||!/^[a-z0-9]+-\d{1,12}$/.test(c.token))throw Error('Versão inválida')
  const taskIds=new Set<string>()
  const tasks=array(c.tasks,14).map(value=>{
    const t=asObject(value),subjectId=int(t.subjectId,100000),subject=subjects.find(s=>s.id===subjectId)
    if(!subject||(t.kind!=='study'&&t.kind!=='review')||typeof t.id!=='string'||taskIds.has(t.id))throw Error('Tarefa inválida')
    const kind=t.kind as 'study'|'review'
    if(kind==='study'?t.id!=='study-'+subjectId:!new RegExp('^review-'+subjectId+'-\\d{1,2}$').test(t.id))throw Error('Referência inválida')
    taskIds.add(t.id)
    const from=date(t.from),index=t.index===null?null:int(t.index,7),minutes=int(t.minutes,60),accuracy=t.accuracy===null?null:int(t.accuracy,100)
    if(kind==='study'?(!startedAt||from<startedAt||from>=today||index===null||minutes!==60):(index!==null||minutes!==20||days(today,from)>7))throw Error('Origem inválida')
    const optionIds=new Set<string>()
    const options=array(t.options,5).map(value=>{
      const o=asObject(value),d=date(o.date),index=int(o.index,7),capacity=int(o.capacity,2),used=int(o.used,2),sunday=bool(o.sunday)
      if(o.id!==d+':'+index||optionIds.has(o.id as string)||d<today||days(today,d)>21||!capacity||used>=capacity||sunday!==(dow(d)===0)||dow(d)===6)throw Error('Vaga inválida')
      if(kind==='study'&&(capacity!==1||used!==0||sunday&&index!==0)||kind==='review'&&(sunday||d<from))throw Error('Vaga incompatível')
      optionIds.add(o.id as string)
      return {id:o.id as string,date:d,index,capacity,used,sunday}
    })
    if(!options.length)throw Error('Sem opções')
    return {id:t.id,kind,subjectId,subject:subject.name,discipline:subject.discipline,from,index,minutes,accuracy,options}
  })
  if((!startedAt&&(gapDays||missedDays||unrecordedDays||pendingCount||needsRecovery||tasks.length))||(blocked&&tasks.length))throw Error('Contexto inconsistente')
  return {startedAt,gapDays,missedDays,unrecordedDays,pendingCount,needsRecovery,blocked,token:c.token,tasks}
}

export function prepareScheduleProposal(context:ScheduleContext|null,choices:unknown,archive:unknown,actionId:string):ScheduleProposal|null {
  if(!context?.startedAt||context.blocked||typeof archive!=='boolean'||archive&&!context.needsRecovery||!Array.isArray(choices)||choices.length>14||(!choices.length&&!archive))return null
  const seen=new Set<string>(),counts=new Map<string,number>(),rows:ScheduleProposal['rows']=[],selected:ScheduleChoice[]=[]
  for(const choice of choices){
    if(!choice||typeof choice.taskId!=='string'||typeof choice.optionId!=='string'||seen.has(choice.taskId))return null
    const task=context.tasks.find(t=>t.id===choice.taskId),option=task?.options.find(o=>o.id===choice.optionId)
    if(!task||!option)return null
    const count=(counts.get(option.id)||0)+1
    if(count+option.used>option.capacity)return null
    counts.set(option.id,count);seen.add(task.id)
    selected.push({taskId:task.id,optionId:option.id})
    rows.push({taskId:task.id,kind:task.kind,subject:task.subject,discipline:task.discipline,from:task.from,date:option.date,minutes:task.minutes,sunday:option.sunday,accuracy:task.accuracy})
  }
  // Keep Sunday free when the same lesson still fits an unused regular slot.
  for(const row of rows){
    if(row.sunday && context.tasks.find(task=>task.id===row.taskId)?.options.some(o=>!o.sunday&&!counts.has(o.id)))return null
  }
  return {actionId,token:context.token,archive,choices:selected,missedDays:context.missedDays,pendingCount:context.pendingCount,rows}
}

/** The reminder also works without the AI Gateway; only confirmed plans modify storage. */
export function hasOverdueReminder(context:ScheduleContext|null|undefined) {
  return !!context?.startedAt && (context.pendingCount>0 || context.needsRecovery || context.unrecordedDays>0)
}

export function suggestOverdueRecovery(context:ScheduleContext|null|undefined,actionId:string):ScheduleProposal|null {
  if(!context || !hasOverdueReminder(context) || context.blocked) return null
  const tasks=context.tasks.filter(t=>t.kind==='study').sort((a,b)=>a.from.localeCompare(b.from)||(a.index??0)-(b.index??0))
  const owners=new Map<string,ScheduleTask>(), chosen=new Map<string,ScheduleOption>()
  // Match weekday vacancies first, moving an earlier assignment only to another valid vacancy.
  function assignWeekday(task:ScheduleTask,visited:Set<string>):boolean {
    for(const option of task.options.filter(o=>!o.sunday).sort((a,b)=>a.date.localeCompare(b.date)||a.index-b.index)) {
      if(visited.has(option.id)) continue
      visited.add(option.id)
      const owner=owners.get(option.id)
      if(!owner || assignWeekday(owner,visited)) {
        owners.set(option.id,task);chosen.set(task.id,option);return true
      }
    }
    return false
  }
  for(const task of tasks) assignWeekday(task,new Set())
  for(const task of tasks) {
    if(chosen.has(task.id)) continue
    const option=task.options.filter(o=>o.sunday).sort((a,b)=>a.date.localeCompare(b.date)).find(o=>!owners.has(o.id))
    if(option) {owners.set(option.id,task);chosen.set(task.id,option)}
  }
  const choices=tasks.flatMap(t=>{const o=chosen.get(t.id);return o?[{taskId:t.id,optionId:o.id}]:[]})
  const archive=context.needsRecovery && ((context.gapDays>=7 && context.missedDays>0)||context.missedDays>=6)
  return prepareScheduleProposal(context,choices,archive,actionId)
}
