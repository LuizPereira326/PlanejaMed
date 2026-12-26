export const periodBounds=[[300,600],[720,960],[1080,1320],[360,1065]] as const
export function periodStarts(plan:Pick<InitialPreferences,'startHour'|'profile'>){
  return plan.profile?.periodStarts??[480,840,1140,plan.startHour*60]
}
export function formatPeriod(minutes:number){
  return String(Math.floor(minutes/60)).padStart(2,'0')+':'+String(minutes%60).padStart(2,'0')
}
export function validPeriodStarts(values:unknown):values is number[]{
  return Array.isArray(values)&&values.length===4&&periodBounds.every(([min,max],i)=>
    Number.isInteger(values[i])&&values[i]>=min&&values[i]<=max&&values[i]%15===0)
}

export type StudyProfile = {
  sundayRecovery?:boolean
  periods?:number[]
  periodStarts?:number[]
  hours:number[]
  priorities:string[]
  levels:Record<string,number>
  routine:string
  rhythm:string
  writing:string
  goal:string
}
export type InitialPreferences = {
  profile?:StudyProfile
  startDate: string
  targetMonth: string
  dailyMinutes: number
  startHour: number
  level: 'iniciante' | 'parcial' | 'retomada'
}
export type InitialApproval = InitialPreferences
export type InitialDay = {date:string;blocks:{index:number;discipline:string;subject:string|null;subjectId:number|null;kind:string;minutes:number;start:number;end:number}[]}
export type InitialProposal = {token:string;preferences:InitialPreferences;days:InitialDay[];intervals:number[]}
export type InitialPlanResponse = {ok:boolean;message:string;proposal?:InitialProposal}
export function validDate(value:unknown):value is string {
  return typeof value==='string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0,10)===value
}
export function datePlus(date:string,days:number) {
  const d=new Date(date+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+days);return d.toISOString().slice(0,10)
}
export function monthPlus(month:string,count:number) {
  const d=new Date(month+'-01T00:00:00Z');d.setUTCMonth(d.getUTCMonth()+count);return d.toISOString().slice(0,7)
}
export function validateInitialApproval(raw:unknown):InitialApproval|null {
  if(raw==null)return null
  if(typeof raw!=='object')throw Error('Plano inicial inválido')
  const p=raw as Record<string,unknown>
  if(!validDate(p.startDate)||typeof p.targetMonth!=='string'||!validDate(p.targetMonth+'-01')||p.targetMonth<p.startDate.slice(0,7)||p.targetMonth>monthPlus(p.startDate.slice(0,7),23)||typeof p.dailyMinutes!=='number'||![120,180,240,300,360].includes(p.dailyMinutes)||typeof p.startHour!=='number'||!Number.isInteger(p.startHour)||p.startHour<6||p.startHour>17||typeof p.level!=='string'||!['iniciante','parcial','retomada'].includes(p.level))throw Error('Plano inicial inválido')
  if(p.profile!==undefined){
    const f=p.profile as StudyProfile
    if(!f||!Array.isArray(f.hours)||
      (f.periodStarts!==undefined&&(!validPeriodStarts(f.periodStarts)||Math.floor(f.periodStarts[3]/60)!==p.startHour))||
      (f.sundayRecovery!==undefined&&(typeof f.sundayRecovery!=='boolean'||!!f.hours[6]))||
      (f.periods!==undefined&&(!Array.isArray(f.periods)||f.periods.length!==f.hours.length||!f.periods.every((m,i)=>Number.isInteger(m)&&m>=0&&m<=8&&f.hours[i]===(m===8?4:2*[1,2,4].filter(bit=>bit&m).length))))||![6,7].includes(f.hours.length)||!f.hours.every(n=>[0,2,3,4,5,6].includes(n))||
      !(f.hours.slice(0,5).some(Boolean)||f.hours[6])||!f.hours[(new Date(p.startDate+'T12:00:00Z').getUTCDay()+6)%7]||
      !Array.isArray(f.priorities)||f.priorities.length>3||!f.levels||typeof f.levels!=='object'||Array.isArray(f.levels)||
      Object.keys(f.levels).length>20||!Object.values(f.levels).every(n=>[1,2,3,4].includes(n))||
      ![...f.priorities,...Object.keys(f.levels),f.routine,f.rhythm,f.writing,f.goal].every(v=>typeof v==='string'&&/^[a-zA-ZÀ-ÿ0-9 +.,()-]{1,50}$/.test(v)))throw Error('Perfil inválido')
  }
  return {...(p.profile?{profile:p.profile as StudyProfile}:{}),startDate:p.startDate,targetMonth:p.targetMonth,dailyMinutes:p.dailyMinutes,startHour:p.startHour,level:p.level as InitialPreferences['level']}
}
export function requiresInitialPlan(context:{date:string;schedule?:{startedAt:string|null}|null;onboarding?:InitialApproval|null}|null|undefined) {
  return !!context?.schedule && !context.schedule.startedAt && (!context.onboarding || context.onboarding.startDate<context.date)
}
export function monthlyRoadmap(preferences:InitialPreferences) {
  const result:{month:string;phase:string}[]=[]
  for(let month=preferences.startDate.slice(0,7);month<=preferences.targetMonth&&result.length<24;month=monthPlus(month,1))result.push({month,phase:''})
  return result.map((row,index)=>{
    const progress=index/Math.max(1,result.length-1)
    const phase=result.length===1?'Prioridades, fundamentos e questões':index===0?(preferences.level==='iniciante'?'Fundamentos e adaptação':'Diagnóstico e consolidação da base'):progress>=.85?'Revisão geral e simulados':progress>=.65?'Aprofundamento e provas anteriores':'Avanço nos conteúdos e questões'
    return {...row,phase}
  })
}

/** Same date and availability constraints as the local planner. No plan is saved here. */
export function validateInitialRequest(raw:unknown,today:string):InitialPreferences|null {
  try {
    if(!validDate(today))return null
    const prefs=validateInitialApproval(raw)
    if(!prefs||prefs.startDate<today||prefs.startDate>datePlus(today,30)||
      (!prefs.profile && new Date(prefs.startDate+'T00:00:00Z').getUTCDay()===0)||
      prefs.targetMonth+'-01'>datePlus(today,740))return null
    return prefs
  }catch{return null}
}

export type InitialPlanAction = {actionId:string;preferences:InitialPreferences}
export function readInitialPlanAction(part:unknown):InitialPlanAction|null {
  if(!part||typeof part!=='object')return null
  const p=part as {type?:string;state?:string;output?:{ok?:boolean;actionId?:string;preferences?:unknown}}
  if(p.type!=='tool-proposeInitialPlan'||p.state!=='output-available'||p.output?.ok!==true||
    typeof p.output.actionId!=='string'||!/^initial-[a-zA-Z0-9_:-]{1,150}$/.test(p.output.actionId))return null
  try{
    const preferences=validateInitialApproval(p.output.preferences)
    return preferences?{actionId:p.output.actionId,preferences}:null
  }catch{return null}
}

type ConversationPlan=InitialPreferences & Partial<Omit<StudyProfile,'levels'>> & {levels?:{name:string;value:number}[]}
export function planFromConversation(input:ConversationPlan,previous:InitialPreferences|undefined,today:string){
  const old=previous?.profile
  if(!old&&input.sundayRecovery===undefined&&!input.hours&&!input.priorities?.length&&!input.levels?.length&&!input.routine&&!input.rhythm&&!input.writing&&!input.goal)return validateInitialRequest(input,today)
  const hours=input.hours??old?.hours.map(h=>h&&input.dailyMinutes!==previous?.dailyMinutes?input.dailyMinutes/60:h)??Array(6).fill(input.dailyMinutes/60)
  const levels={...old?.levels,...Object.fromEntries((input.levels??[]).map(l=>[l.name,l.value]))}
  const clean=(v:string|undefined)=>v?.replace(/[^a-zA-ZÀ-ÿ0-9 +.,()-]/g,' ').trim().slice(0,50)
  const sundayRecovery=input.sundayRecovery??old?.sundayRecovery
  const starts=old?.periodStarts?.slice()
  if(starts&&input.startHour!==previous?.startHour)starts[3]=input.startHour*60
  const profile={...(starts?{periodStarts:starts}:{}),...(sundayRecovery!==undefined?{sundayRecovery}:{}),...(old?.periods&&hours.every((h:number,i:number)=>h===(old.hours[i]??0))?{periods:hours.map((_,i)=>old.periods?.[i]??0)}:{}),hours,levels,priorities:input.priorities??old?.priorities??[],routine:clean(input.routine)||old?.routine||'Variável',
    rhythm:clean(input.rhythm)||old?.rhythm||'Sem preferência',writing:clean(input.writing)||old?.writing||'Não informado',goal:clean(input.goal)||old?.goal||'Medicina'}
  return validateInitialRequest({...input,dailyMinutes:Math.max(...hours)*60,profile},today)
}

export const ratings=['Sem avaliação','Muito baixo','Baixo','Médio','Alto']

const monthName=new Intl.DateTimeFormat('pt-BR',{month:'long',year:'numeric',timeZone:'UTC'})
export function monthLabel(month:string){
 const text=monthName.format(new Date(month+'-01T00:00:00Z'))
 return text.charAt(0).toUpperCase()+text.slice(1)
}


type FormRow=[string,string]
type FormSection={title:string;summary:string;details:FormRow[]}

export function formSections(plan:InitialPreferences):FormSection[]{
  const profile=plan.profile
  if(!profile?.periods)return []
  const {hours,periods,priorities,levels,routine,rhythm,writing,goal,sundayRecovery}=profile
  const days=['Seg','Ter','Qua','Qui','Sex','Sáb','Dom']
  const starts=periodStarts(plan)
  const labels=['Manhã','Tarde','Noite','Livre']
  const groups=new Map<number,string[]>()
  periods.slice(0,6).forEach((mask,i)=>{
    if(!groups.has(mask))groups.set(mask,[])
    groups.get(mask)!.push(days[i])
  })
  const schedule:FormRow[]=Array.from(groups,([mask,names])=>[
    names.join(', '),labels.filter((_,i)=>mask&(1<<i)).join(' · ')||'Folga'
  ])
  const level={iniciante:'Iniciante',parcial:'Tenho uma base',retomada:'Retomada'}[plan.level]
  const assessed=Object.entries(levels)
  const rhythmLabel=rhythm==='Sem preferência'?rhythm:rhythm.replace(' + ',' min de foco + ')+' min de pausa'
  return [
    {title:'Disponibilidade',summary:hours.reduce((sum,h)=>sum+h,0)+' h por semana',details:[
      ...schedule,['Domingo',sundayRecovery?'Recuperação com confirmação':'Descanso'],
      ['Horários',labels.map((label,i)=>label+' '+formatPeriod(starts[i])).join(' · ')]
    ]},
    {title:'Matérias e nível',summary:level,details:[
      ['Prioridades',priorities.join(', ')||'Sem prioridades'],
      ...(assessed.length?assessed.map(([subject,n]):FormRow=>[subject,ratings[n]]):[['Nível por matéria','Sem avaliação'] as FormRow])
    ]},
    {title:'Ritmo',summary:rhythmLabel,details:[
      ['Rotina',routine],['Início',plan.startDate.split('-').reverse().join('/')],['Estudar até',monthLabel(plan.targetMonth)]
    ]},
    {title:'Redação e meta',summary:goal,details:[['Redação',writing]]}
  ]
}
