'use client'
import { studyStorage } from '@/lib/study-cache'
import {useEffect,useState,useRef} from 'react'
import {FilePenLine,ListTree,MessagesSquare,CalendarDays,Calendar,Target,GraduationCap,BookOpen,BriefcaseBusiness,Clock,Shuffle,SlidersHorizontal,ClipboardList,Check,ChevronLeft,ChevronRight,Sun,Moon,Pencil,Info,type LucideProps} from 'lucide-react'
import {formSections,validateInitialApproval,ratings,monthLabel,periodBounds,periodStarts,formatPeriod,validPeriodStarts,datePlus,monthPlus,validateInitialRequest,type InitialPreferences,type StudyProfile} from '@/lib/mentor-onboarding'

const stages=['Disponibilidade','Matérias e nível','Ritmo','Redação e meta']
const routines=[
 ['Escola',GraduationCap],['Cursinho',BookOpen],['Trabalho',BriefcaseBusiness],
 ['Tempo integral',Clock],['Variável',Shuffle],['Rotina livre',CalendarDays],
] as const
const rhythms=[
 {value:'25 + 5',focus:25,detail:'25 min de foco e 5 de pausa'},
 {value:'50 + 10',focus:50,detail:'50 min de foco e 10 de pausa'},
 {value:'Sem preferência',focus:0,detail:'O Mentor sugere o ritmo'},
] as const

function FocusDial({minutes}:{minutes:number}){
 if(!minutes)return <SlidersHorizontal size={23} strokeWidth={1.8} aria-hidden="true"/>
 return <svg width="28" height="28" viewBox="0 0 32 32" fill="none" aria-hidden="true">
   <circle cx="16" cy="16" r="13" stroke="currentColor" strokeOpacity=".18" strokeWidth="3"/>
   <circle cx="16" cy="16" r="13" pathLength="60" strokeDasharray={minutes+' 60'} transform="rotate(-90 16 16)" stroke="currentColor" strokeWidth="3" strokeLinecap="round"/>
   <path d="M16 16V8" transform={'rotate('+minutes*6+' 16 16)'} stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
   <circle cx="16" cy="16" r="2" fill="currentColor"/>
 </svg>
}

const startingPoints=[
 {value:'iniciante',title:'Iniciante',description:'Vou começar do zero.'},
 {value:'parcial',title:'Tenho uma base',description:'Já estudei o básico.'},
 {value:'retomada',title:'Retomada',description:'Voltei depois de uma pausa.'},
] as const
const subjectColors:Record<string,string>={
 'Matemática':'#6366f1','Física':'#0ea5e9','Química':'#14b8a6','Biologia':'#22c55e',
 'História':'#f59e0b','Geografia':'#f97316','Filosofia':'#8b5cf6','Sociologia':'#a855f7',
 'Português':'#ec4899','Literatura':'#f43f5e','Língua estrangeira':'#06b6d4','Artes e Educação Física':'#84cc16'
}
const periods=['Manhã','Tarde','Noite','Livre']
function Afternoon({size, ...props}:LucideProps){
 return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" {...props}>
   <path d="M2 16h20M6 20h12M6 16a6 6 0 0 1 12 0M12 3v3M4 7l2 2M20 7l-2 2M2 12h1M21 12h1"/>
 </svg>
}
function FlexibleTime({size, ...props}:LucideProps){
 return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" {...props}>
   <path d="M12 3a9 9 0 1 0 9 9M12 8v4l3 2"/>
   <path d="M18.5 1q.5 4 4.5 4.5-4 .5-4.5 4.5Q18 6 14 5.5 18 5 18.5 1Z" fill="currentColor" strokeWidth="1"/>
 </svg>
}
const periodIcons=[Sun,Afternoon,Moon,FlexibleTime]
const days=['Seg','Ter','Qua','Qui','Sex','Sáb']
const initial:StudyProfile={sundayRecovery:false,periods:[0,0,0,0,0,0],hours:[0,0,0,0,0,0],priorities:[],levels:{},routine:'Variável',rhythm:'50 + 10',writing:'Começar do zero',goal:'Medicina'}
function StartDateField({today,value,change}:{today:string;value:string;change:(iso:string)=>void}){
 const picker=useRef<HTMLInputElement>(null)
 const [text,setText]=useState(()=>value.split('-').reverse().join('/'))
 const last=datePlus(today,30)
 function typeDate(raw:string){
   const digits=raw.replace(/[^0-9]/g,'').slice(0,8)
   const day=digits.slice(0,2),month=digits.slice(2,4),year=digits.slice(4)
   setText([day,month,year].filter(Boolean).join('/'))
   const iso=year+'-'+month+'-'+day
   change(digits.length===8&&+month>=1&&+month<=12&&+day>=1&&+day<=31&&iso>=today&&iso<=last&&datePlus(iso,0)===iso?iso:'')
 }
 return <div className="start-date-field">
   <label><span className="plan-caption"><Calendar/>Começar em</span>
     <input type="text" inputMode="numeric" placeholder="dd/mm/aaaa" value={text} aria-invalid={!value}
       onChange={e=>typeDate(e.currentTarget.value)}/>
   </label>
   <input className="date-picker" type="date" ref={picker} min={today} max={last} value={value}
     tabIndex={-1} aria-hidden="true" onChange={e=>{
       setText(e.currentTarget.value.split('-').reverse().join('/'))
       change(e.currentTarget.value)
     }}/>
   <button type="button" aria-label="Abrir calendário de início" onClick={()=>{
     const input=picker.current
     if(input?.showPicker)input.showPicker()
     else input?.click()
   }}><Calendar size={17} aria-hidden="true"/></button>
 </div>
}

function TimeOptions({index}:{index:number}){
 const [min,max]=periodBounds[index]
 return <>{Array.from({length:(max-min)/15+1},(_,i)=>{
   const time=min+15*i
   return <option key={time} value={time}>{formatPeriod(time)}</option>
 })}</>
}

function PeriodHeading({index,time,change}:{index:number;time:number;change:(value:number)=>void}){
 const [open,setOpen]=useState(false)
 const box=useRef<HTMLDivElement>(null)
 const trigger=useRef<HTMLButtonElement>(null)
 const label=periods[index]
 const Icon=periodIcons[index]
 useEffect(()=>{
   if(!open)return
   function outside(e:PointerEvent){
     if(!box.current?.contains(e.target as Node))setOpen(false)
   }
   function escape(e:KeyboardEvent){
     if(e.key==='Escape'){setOpen(false);trigger.current?.focus()}
   }
   document.addEventListener('pointerdown',outside,true)
   document.addEventListener('keydown',escape)
   return ()=>{
     document.removeEventListener('pointerdown',outside,true)
     document.removeEventListener('keydown',escape)
   }
 },[open])
 return <div ref={box} className="period-heading">
   <button type="button" ref={trigger} aria-expanded={open} aria-label={label+' às '+formatPeriod(time)+', alterar horário'}
     onClick={()=>setOpen(true)}>
     <span className="period-label"><Icon size={17} strokeWidth={1.7} aria-hidden="true"/>{label}</span>
     <span className="period-time">{formatPeriod(time)}</span>
   </button>
   {open&&<div className="period-popover" data-column={index}>
     <label><span><Icon size={17} aria-hidden="true"/>Início · {label}</span>
       <select value={time} onChange={e=>change(+e.currentTarget.value)}><TimeOptions index={index}/></select>
     </label>
     <p>Vale para todos os dias marcados nesta coluna.</p>
   </div>}
 </div>
}

function Snooze(){
 return <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
   <path d="M3 16h4l-4 5h4 M7 10h5l-5 6h5 M13 3h8l-8 9h8"/>
 </svg>
}

function SundayChoice({enabled,disabled,onToggle}:{enabled:boolean;disabled:boolean;onToggle:()=>void}){
 const [help,setHelp]=useState(false)
 const box=useRef<HTMLDivElement>(null)
 useEffect(()=>{
   if(!help)return
   function dismiss(event:PointerEvent){
     if(!box.current?.contains(event.target as Node))setHelp(false)
   }
   function escape(event:KeyboardEvent){if(event.key==='Escape')setHelp(false)}
   document.addEventListener('pointerdown',dismiss)
   document.addEventListener('keydown',escape)
   return ()=>{
     document.removeEventListener('pointerdown',dismiss)
     document.removeEventListener('keydown',escape)
   }
 },[help])
 return <div className="sunday-choice">
   <button type="button" className="sunday-switch" role="switch" aria-label="Permitir recuperação no domingo"
     aria-checked={enabled} aria-describedby="sunday-help" disabled={disabled} onClick={onToggle}>
     {enabled?<Pencil size={17} aria-hidden="true"/>:<Snooze/>}
     {enabled?'Estudar se precisar':'Descansar'}
   </button>
   <div className="sunday-info" ref={box}
     onPointerEnter={e=>{if(e.pointerType==='mouse')setHelp(true)}}
     onPointerLeave={e=>{if(e.pointerType==='mouse')setHelp(false)}}>
     <button type="button" className="sunday-info-button" aria-label="Como funciona o domingo?"
       aria-expanded={help} aria-controls="sunday-help" aria-describedby="sunday-help"
       onFocus={e=>{if(e.currentTarget.matches(':focus-visible'))setHelp(true)}}
       onBlur={()=>setHelp(false)}
       onClick={e=>{if(e.detail===0 || e.currentTarget.matches(':hover')&&window.matchMedia('(hover: hover)').matches)setHelp(true);else setHelp(v=>!v)}}>
       <Info size={15} aria-hidden="true"/>
     </button>
     <div id="sunday-help" role="tooltip" hidden={!help}>
       <p><Snooze/><span><b>Descansar</b> mantém o domingo livre.</span></p>
       <p><Pencil size={16} aria-hidden="true"/><span><b>Estudar se precisar</b> permite ao Mentor sugerir uma aula atrasada se não houver outra vaga. Você confirma antes de agendar.</span></p>
     </div>
   </div>
 </div>
}

const writingOptions=[
 {title:'Começar do zero',description:'Aprender a escrever minha primeira redação.',Icon:FilePenLine},
 {title:'Melhorar a estrutura',description:'Organizar as ideias e ligar os argumentos.',Icon:ListTree},
 {title:'Treinar temas',description:'Praticar com propostas no estilo do ENEM.',Icon:MessagesSquare},
] as const

export function MentorFormCard({id,today,names,disabled,submit}:{id:string;today:string;names:string[];disabled:boolean;submit:(text:string,p:InitialPreferences)=>void}){
 const draftKey='planejamed:form:v2:'+id
 const panel=useRef<HTMLElement>(null)
 const [open,setOpen]=useState(true)
 const [warning,warn]=useState('')
 const [draft,set]=useState({stage:0,fast:false,profile:initial,startDate:today,targetMonth:monthPlus(today.slice(0,7),9),startHour:8,level:'iniciante' as InitialPreferences['level']})
 useEffect(()=>{try{const saved=JSON.parse(studyStorage().getItem(draftKey)||'null')
 if(saved&&stages[saved.stage]&&Array.isArray(saved.profile?.hours)&&[6,7].includes(saved.profile.hours.length)&&Array.isArray(saved.profile.periods)&&saved.profile.periods.length===saved.profile.hours.length&&Array.isArray(saved.profile.priorities)&&saved.profile.levels){
   // Old Sunday study hours do not imply permission to schedule recovery.
   if(saved.profile.hours[6])saved.stage=0
   saved.profile.hours=saved.profile.hours.slice(0,6)
   saved.profile.periods=saved.profile.periods.slice(0,6)
   saved.profile.sundayRecovery=saved.profile.sundayRecovery===true
   if(!validPeriodStarts(saved.profile.periodStarts))delete saved.profile.periodStarts
   set(saved);setOpen(saved.resume!==false)
 }
 }catch{warn('Não foi possível recuperar o rascunho.')}},[])
 const {profile:f,stage,fast}=draft

 useEffect(()=>{if(open)panel.current?.closest('article')?.scrollIntoView({block:'start'})},[open,stage])
 function update(patch:Partial<typeof draft>){
   const next={...draft,...patch};set(next)
   try{studyStorage().setItem(draftKey,JSON.stringify({...next,resume:true}))}catch{warn('Rascunho disponível apenas nesta sessão.')}
 }
 function edit(patch:Partial<StudyProfile>){update({profile:{...f,...patch}})}
 const hours=f.hours.reduce((n,h)=>n+h,0)

 const starts=periodStarts(draft)
 function setPeriodTime(index:number,minutes:number){
   const times=starts.slice()
   times[index]=minutes
   update({profile:{...f,periodStarts:times},startHour:Math.floor(times[3]/60)})
 }
 function toggle(day:number,bit:number){
   const masks=[...f.periods!]
   masks[day]=bit===8?(masks[day]===8?0:8):(masks[day]&7)^bit
   edit({periods:masks,hours:masks.map(mask=>mask===8?4:2*[1,2,4].filter(b=>mask&b).length)})
 }
 const startDate=Array.from({length:7},(_,i)=>datePlus(today,i)).find(d=>f.hours[(new Date(d+'T12:00Z').getUTCDay()+6)%7])||today
 const prefs=validateInitialRequest({...draft,startDate:stage<2?startDate:draft.startDate,dailyMinutes:Math.max(...f.hours)*60},today)
 const last=stage===3
 const valid=!!prefs
 function close(){
   setOpen(false)
   try{studyStorage().setItem(draftKey,JSON.stringify({...draft,resume:false}))}catch{warn('Rascunho disponível apenas nesta sessão.')}
 }
 function finish(){
   if(!prefs)return

   const text='Monte minha proposta de estudos com as respostas do formulário.'
   submit(text,prefs)
 }
 if(!open)return <button type="button" className="lesson-secondary" onClick={()=>{update({});setOpen(true)}}>Retomar formulário</button>
 return <section ref={panel} className="guide" aria-label="Planejamento guiado">
 <header><ClipboardList size={20}/><strong>Vamos montar seu plano de estudo</strong><small>Etapa {stage+1} de 4</small></header>
 <div className="guide-track"><progress aria-label="Progresso do formulário" value={stage+1} max={4}/><span style={{left:((stage+1)*25)+'%'}}/></div>
 <div className="period-steps">{stages.map((label,i)=><span key={label} aria-current={stage===i?'step':undefined}>{label}</span>)}</div>
 {stage===0&&<>
 <div><h3>Em quais dias você pode estudar<br/>e em quais períodos?</h3><p>Toque no período para ajustar o início. Cada período reserva 2h e Livre reserva 4h.</p></div>
 <div className="period-grid"><span/>{periods.map((label,i)=>
   <PeriodHeading key={label} index={i} time={starts[i]} change={minutes=>setPeriodTime(i,minutes)}/>
 )}
 {days.map((day,i)=><div className="period-row" key={day}><strong>{day}</strong>{periods.map((v,j)=>{
   const selected=!!(f.periods![i]&(1<<j))
   return <button key={v} aria-label={day+' · '+v} aria-pressed={selected} onClick={()=>toggle(i,1<<j)}>{selected&&<Check size={16} strokeWidth={3}/>}</button>
 })}</div>)}
 <strong>Dom</strong>
 <SundayChoice enabled={!!f.sundayRecovery} disabled={disabled} onToggle={()=>edit({sundayRecovery:!f.sundayRecovery})}/>
 </div>
 <p aria-live="polite">{!hours?'Selecione pelo menos um dia.':!valid?'Sábado é reservado para redação. Selecione também outro dia.':hours+'h disponíveis por semana'}</p>
 </>}
 {stage===1&&<>
   <fieldset className="guide-start">
     <legend>De onde você está partindo?</legend>
     <div className="start-options">
       {startingPoints.map(({value,title,description})=>
         <label key={value}>
           <input type="radio" name={'start-'+id} value={value} checked={draft.level===value} onChange={()=>update({level:value})}/>
           <span className="start-mark">{draft.level===value&&<Check size={13} strokeWidth={3} aria-hidden="true"/>}</span>
           <strong>{title}</strong><span>{description}</span>
         </label>)}
     </div>
   </fieldset>
   <div className="guide-priorities" role="group" aria-label="Matérias prioritárias">
     <h3>Quais matérias mais preocupam você?</h3>
     <div className="priority-hint">
       <p>{f.priorities.length===3?'Desmarque uma matéria para escolher outra.':'Escolha até três para estudar primeiro.'}</p>
       <span role="status">{f.priorities.length} de 3</span>
     </div>
     <div className="priority-options">
       {names.filter(n=>n!=='Redação').map(n=>{
         const chosen=f.priorities.includes(n)
         return <button key={n} type="button" aria-pressed={chosen} disabled={!chosen&&f.priorities.length>=3}
           onClick={()=>edit({priorities:chosen?f.priorities.filter(x=>x!==n):[...f.priorities,n]})}>
           <span aria-hidden="true">{chosen?<Check size={14} strokeWidth={3}/>:<i style={{background:subjectColors[n]||'currentColor'}}/>}</span>{n}
         </button>
       })}
     </div>
   </div>
   <details className="guide-assessment">
     <summary><ChevronRight size={16} aria-hidden="true"/>Indicar meu nível por matéria <span>(opcional)</span></summary>
     <p className="rating-help">Arraste ou toque na barra. Volte ao início para remover a avaliação.</p>
     {names.map(name=>{
       const level=f.levels[name]||0
       return <label className="guide-level" key={name} data-rated={level>0}>
         <span className="rating-name">{name}</span>
         <span className="rating-control">
           <span className="rating-track" aria-hidden="true">
             <span style={{width:(level/(ratings.length-1)*100)+'%'}}/>
             {ratings.map((text,i)=><i key={text} data-filled={i<=level}/>)}
           </span>
           <input type="range" min={0} max={ratings.length-1} step={1} value={level}
             aria-label={name} aria-valuetext={ratings[level]}
             onChange={e=>{
               const levels={...f.levels}
               const value=e.currentTarget.valueAsNumber
               if(value)levels[name]=value
               else delete levels[name]
               edit({levels})
             }}/>
         </span>
         <span className="rating-value" aria-hidden="true">{ratings[level]}</span>
       </label>
     })}
   </details>
 </>}

 {stage===2&&<div className="guide-step rhythm-step">
   <fieldset>
     <legend>Como é a sua rotina?</legend>
     <div className="routine-options">
       {routines.map(([name,Icon])=><label key={name} className={name==='Rotina livre'?'free-routine':undefined}>
         <input type="radio" name={'routine-'+id} value={name} checked={f.routine===name} onChange={()=>edit({routine:name})}/>
         <Icon size={18} aria-hidden="true"/>{name}
       </label>)}
     </div>
   </fieldset>
   <fieldset>
     <legend>Que ritmo ajuda você a manter o foco?</legend>
     <p>O Mentor usa esse ritmo nas sugestões. O cronômetro mantém a duração da aula.</p>
     <div className="focus-options">
       {rhythms.map(({value,focus,detail})=><label key={value}>
         <input type="radio" name={'rhythm-'+id} value={value} checked={f.rhythm===value} onChange={()=>edit({rhythm:value})}/>
         <span className="focus-dial"><FocusDial minutes={focus}/></span>
         <strong>{value}</strong><small>{detail}</small>
         {f.rhythm===value&&<Check className="focus-check" size={16} strokeWidth={3} aria-hidden="true"/>}
       </label>)}
     </div>
   </fieldset>
   <div className="guide-row plan-dates" lang="pt-BR">
     <StartDateField today={today} value={draft.startDate} change={startDate=>update({startDate})}/>
     <label><span className="plan-caption"><Target/>Estudar até</span>
       <select value={draft.targetMonth} onChange={e=>update({targetMonth:e.target.value})}>
         {Array.from({length:24},(_,i)=>monthPlus(today.slice(0,7),i)).map(month=>
           <option key={month} value={month} disabled={month<draft.startDate.slice(0,7)}>{monthLabel(month)}</option>)}
       </select>
       <Calendar aria-hidden="true"/>
     </label>
   </div>
   <p className="rhythm-note"><Sun size={16} aria-hidden="true"/><span>Manhã às {formatPeriod(starts[0])}, tarde às {formatPeriod(starts[1])} e noite às {formatPeriod(starts[2])}. {f.sundayRecovery?'Domingo só para recuperar atrasos com sua confirmação.':'Domingo livre.'}</span></p></div>}
 {last&&<div className="guide-step writing-step">
   <fieldset>
     <legend>O que você quer trabalhar na redação?</legend>
     <div className="writing-options">
       {writingOptions.map(({title,description,Icon})=>
         <label key={title}>
           <input type="radio" name={'writing-'+id} value={title} checked={f.writing===title} onChange={()=>edit({writing:title})}/>
           <Icon size={21} strokeWidth={1.8} aria-hidden="true"/>
           <strong>{title}</strong>
           <span>{description}</span>
           {f.writing===title&&<Check className="writing-check" size={16} strokeWidth={3} aria-hidden="true"/>}
         </label>)}
     </div>
   </fieldset>
   <label className="course-field">
     <span className="plan-caption"><GraduationCap aria-hidden="true"/>Curso desejado</span>
     <input value={f.goal} maxLength={50} placeholder="Ex. Medicina" onChange={e=>edit({goal:e.target.value})}/>
   </label>
   <div className="plan-recap">
     <dl>
       <div><dt><Clock/>Por semana</dt><dd>{hours} h</dd></div>
       <div><dt><Calendar/>Início</dt><dd>{draft.startDate.split('-').reverse().join('/')}</dd></div>
       <div><dt><Target/>Estudar até</dt><dd>{draft.targetMonth&&monthLabel(draft.targetMonth)}</dd></div>
     </dl>
     <p>O Mentor vai preparar sua primeira semana.{!f.hours[5]&&' A redação fica no último dia disponível.'}</p>
   </div>
 </div>}
 {!valid&&stage>0&&<p role="alert">Confira a data de início em um dia disponível, o mês final e o curso.</p>}
 {warning&&<p role="alert">{warning}</p>}
 <footer><button className="lesson-secondary" onClick={()=>stage?update({stage:stage-1}):close()}><ChevronLeft size={14} aria-hidden="true"/>Voltar</button><small>O plano só muda com seu OK.</small><button className="lesson-primary" disabled={disabled||!valid} onClick={()=>last?finish():update({stage:stage+1,...(stage===0?{startDate}:{})})}>{last?'Enviar ao Mentor':'Continuar'}<ChevronRight size={14}/></button></footer>
 </section>
}

export function FormReceipt({metadata,fallback}:{metadata:unknown;fallback:string}){
 const [expanded,setExpanded]=useState(false)
 const raw=(metadata as {formPlan?:unknown}|undefined)?.formPlan
 if(!raw)return <span>{fallback}</span>
 let plan
 try{plan=validateInitialApproval(raw)}catch{return <span>{fallback}</span>}
 if(!plan?.profile?.periods)return <span>{fallback}</span>
 const icons=[CalendarDays,BookOpen,Clock,Target]
 return <div className="form-receipt">
   <table>
     <caption>Meu plano de estudos</caption>
     {formSections(plan).map(({title,summary,details},index)=>{
       const Icon=icons[index]
       return <tbody key={title}>
         <tr><th scope="row"><span><Icon size={16} aria-hidden="true"/>{title}</span></th><td>{summary}</td></tr>
         {expanded&&details.map(([key,value],i)=>
           <tr key={i} className="receipt-detail"><th scope="row">{key}</th><td>{value}</td></tr>)}
       </tbody>
     })}
   </table>
   <button type="button" aria-expanded={expanded} onClick={()=>setExpanded(v=>!v)}>
     {expanded?'Recolher detalhes':'Ver todas as respostas'}<ChevronRight size={16} aria-hidden="true"/>
   </button>
 </div>
}
