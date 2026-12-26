'use client'
import {useEffect,useRef} from 'react'
import {ArrowUpRight,CalendarDays,ChartNoAxesColumn,ChevronDown,RotateCcw,X} from 'lucide-react'
import type {MentorContext} from '@/lib/mentor-context'
import {formatPeriod,requiresInitialPlan} from '@/lib/mentor-onboarding'

export const shortcuts=[
  {title:'Cronograma',icon:CalendarDays,route:'planejamed:open-schedule'},
  {title:'Revisões',icon:RotateCcw,route:'planejamed:open-reviews'},
  {title:'Desempenho',icon:ChartNoAxesColumn,route:'planejamed:open-questions'}
] as const
export type Shortcut=typeof shortcuts[number]
export type ReviewPreview={date:string;subject:string;discipline:string}

const dateLabel=(date:string)=>date.slice(5).split('-').reverse().join('/')
function Week({context,items}:{context:MentorContext;items:ReviewPreview[]}){
  if(requiresInitialPlan(context))return <><p>Monte seu plano com o Mentor. Assim que você aprovar a proposta, as aulas aparecem aqui.</p><h3 className="week-reviews">Revisões</h3><Reviews context={context} items={items}/></>
  const {week,date:today}=context
  return <>
    <h3>Semana de {dateLabel(week[0].date)} a {dateLabel(week[6].date)}</h3>
    {week.map(({date,blocks})=>{
      const active=blocks.filter(b=>!b.skip)
      const day=new Date(date+'T12:00Z').toLocaleDateString('pt-BR',{weekday:'long',timeZone:'UTC'})
      return <details key={date} open={date===today} className="preview-day">
        <summary><span>{date===today?'Hoje':day} · {dateLabel(date)}</span>
          <small>{active.length?active.filter(b=>b.done).length+' de '+active.length:'—'}</small><ChevronDown size={15}/></summary>
        {active.length?active.map(b=><div className="preview-line" key={b.index}>
          <time>{formatPeriod(b.start)}</time><div><strong>{b.discipline}</strong>
          <p>{b.subject||b.minutes+' min'}{b.done?' · Concluído':''}</p></div>
        </div>):<p>Sem aulas programadas.</p>}
      </details>
    })}
    <h3 className="week-reviews">Revisões</h3>
    <Reviews context={context} items={items}/>
  </>
}

function Reviews({context,items}:{context:MentorContext;items:ReviewPreview[]}){
  const {late,today,upcoming}=context.reviews
  return <>
    <dl><div><dt>Atrasadas</dt><dd>{late}</dd></div><div><dt>Hoje</dt><dd>{today}</dd></div><div><dt>Futuras</dt><dd>{upcoming}</dd></div></dl>
    {items.length===0?<p>Você não tem revisões pendentes. Ao concluir um assunto, as próximas revisões aparecem aqui.</p>:
      items.map(({date,subject,discipline},i)=><div className="preview-line" key={i}>
        <time dateTime={date} className={date<context.date?'late':''}>{date===context.date?'Hoje':dateLabel(date)}</time>
        <div><strong>{discipline}</strong><p>{subject}{date<context.date?' · Atrasada':''}</p></div>
      </div>)}
    {late+today+upcoming>items.length&&<p>Mostrando as primeiras {items.length} revisões por data.</p>}
  </>
}

function Performance({context}:{context:MentorContext}){
  const {questions,hits,accuracy}=context.totals
  const rows=context.disciplines.filter(d=>d.questions>0)
  return <>
    <dl><div><dt>Questões</dt><dd>{questions}</dd></div><div><dt>Acertos</dt><dd>{hits}</dd></div><div><dt>Taxa</dt><dd>{accuracy==null?'—':accuracy+'%'}</dd></div></dl>
    {rows.length?<h3>Acertos por matéria</h3>:<p>Informe ao Mentor quantas questões você resolveu e quantas acertou para acompanhar seu desempenho.</p>}
    {rows.map(d=><div className="preview-score" key={d.name}>
      <strong>{d.name}</strong><small>{d.hits}/{d.questions} · {Math.round(100*d.hits/d.questions)}%</small>
      <progress aria-label={d.name} max={d.questions} value={d.hits}/>
    </div>)}
  </>
}

export function MentorSidePanel({section,context,items,close,expand}:{
  section:Shortcut;context:MentorContext;items:ReviewPreview[];close:()=>void;expand:()=>void
}){
  const ref=useRef<HTMLDialogElement>(null)
  useEffect(()=>{
    const panel=ref.current!
    const narrow=window.matchMedia('(max-width: 960px)')
    function display(){
      panel.close()
      if(narrow.matches)panel.showModal()
      else panel.show()
    }
    display()
    narrow.addEventListener('change',display)
    return ()=>{narrow.removeEventListener('change',display);panel.close()}
  },[])
  useEffect(()=>{
    function escape(e:KeyboardEvent){if(e.key==='Escape'&&!document.querySelector('dialog.mentor-history[open]'))close()}
    document.addEventListener('keydown',escape)
    return ()=>document.removeEventListener('keydown',escape)
  },[close])
  const Icon=section.icon
  return <dialog className="mentor-side-panel" ref={ref} aria-label={section.title}
    onCancel={e=>{e.preventDefault();close()}} onClick={e=>{if(e.clientX<e.currentTarget.getBoundingClientRect().left)close()}}>
    <header><Icon size={19}/><h2>{section.title}</h2><button type="button" aria-label="Fechar painel" onClick={close}><X size={19}/></button></header>
    <div key={section.title} className="preview-body">
      {section.title==='Cronograma'?<Week context={context} items={items}/>:section.title==='Revisões'?<Reviews context={context} items={items}/>:<Performance context={context}/>}
    </div>
    <button type="button" className="preview-expand" onClick={expand}>Abrir página completa <ArrowUpRight size={16}/></button>
  </dialog>
}
