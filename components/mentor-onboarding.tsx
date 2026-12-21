'use client'

import {useEffect,useState} from 'react'
import {CalendarDays,CheckCircle2,ChevronDown} from 'lucide-react'
import {datePlus,type InitialPlanAction,type InitialPlanResponse,type InitialPreferences,type InitialProposal} from '@/lib/mentor-onboarding'
import {type SaveResult} from '@/lib/mentor-history'
import {studyTime} from '@/lib/mentor-context'

const dayLabel=(date:string)=>new Date(date+'T12:00:00Z').toLocaleDateString('pt-BR',{weekday:'short',day:'2-digit',month:'2-digit',timeZone:'UTC'})
const shortDate=(date:string)=>date.split('-').reverse().join('/')
const hours=(minutes:number)=>minutes<60?minutes+' min':minutes%60?Math.floor(minutes/60)+'h '+minutes%60+'min':minutes/60+'h'

/** The assistant's tool suggests preferences. The planner, not the model, resolves actual blocks. */
export function InitialPlanCard({remaining,action,active,busy,result,preview,onAccept,onAdjust,onOpen,onReady}:{remaining:number;action:InitialPlanAction;active:boolean;busy:boolean;result?:SaveResult;preview:(p:InitialPreferences)=>Promise<InitialPlanResponse>;onAccept:(proposal:InitialProposal)=>void;onAdjust:()=>void;onOpen:()=>void;onReady:()=>void}){
  const [proposal,setProposal]=useState<InitialProposal|null>(null)
  const [loading,setLoading]=useState(false)
  const [error,setError]=useState('')
  const [attempt,setAttempt]=useState(0)
  const confirmed=result?.state==='success'
  useEffect(()=>{
    if(!active||confirmed)return
    let current=true
    setLoading(true);setError('');setProposal(null)
    void preview(action.preferences).then(response=>{
      if(!current)return
      if(response.ok&&response.proposal)setProposal(response.proposal)
      else setError(response.message)
    }).catch(()=>{if(current)setError('Não consegui calcular a semana. Tente novamente.')}).finally(()=>{if(current)setLoading(false)})
    return ()=>{current=false}
  },[active,confirmed,action.actionId,preview,attempt])
  useEffect(()=>{if(proposal||error)onReady()},[proposal,error,onReady])
  const availability=proposal?.preferences.profile?.hours
  const weekly=availability?availability.filter((_,index)=>index!==5).reduce((n,h)=>n+Math.max(0,h-1),0)-(availability[5]?0:availability.filter(Boolean).at(-1)===2?0.5:1):0
  const end=weekly>0&&remaining>0?datePlus(action.preferences.startDate,Math.ceil(remaining/weekly)*7-1):null
  const locked=busy||loading||!proposal||!active||result?.state==='pending'
  return <section className="mentor-schedule-proposal onboarding-week" aria-label="Primeira semana proposta">
    <header><CalendarDays size={20} aria-hidden="true"/><div><strong>{confirmed?'Cronograma inicial confirmado':'Proposta da primeira semana'}</strong><small>Início: {shortDate(action.preferences.startDate)} · até {hours(action.preferences.dailyMinutes)} por dia</small></div>{confirmed?<CheckCircle2 size={20} className="onboarding-confirmed" aria-label="Confirmado"/>:<span className="onboarding-draft">Proposta</span>}</header>
    {proposal&&<p className="guide-summary"><strong>{hours(proposal.days.flatMap(d=>d.blocks).reduce((n,b)=>n+b.minutes,0))} na primeira semana</strong> · {proposal.days.filter(d=>d.blocks.length).length} dias de estudo · sem contar pausas{proposal.preferences.profile?.priorities.length?' · Foco em '+proposal.preferences.profile.priorities.join(', '):''}</p>}
    {proposal?.preferences.profile&&!proposal.preferences.profile.hours[5]&&<p className="proposal-note">Sábado livre. Redação passa para o último dia disponível, em semanas alternadas se houver só 2h nesse dia.</p>}
    {end&&<details className="guide-estimate"><summary>Estimativa de conteúdo até {shortDate(end)}{end.slice(0,7)>action.preferences.targetMonth?' · além da meta':''}</summary><p>Referência de {weekly.toLocaleString('pt-BR')} aulas por semana para {remaining} assuntos, considerando um assunto por aula e frequência integral. Redação e revisões ficam à parte. O prazo varia com o seu ritmo.</p></details>}
    {proposal&&<div className="onboarding-day-list">{proposal.days.map(day=><details className="onboarding-day" key={day.date}>
      <summary><span className="onboarding-day-label">{dayLabel(day.date)}<small>{day.blocks.length?day.blocks.map(b=>b.discipline).join(' · '):'Descanso'}</small></span><span className="onboarding-day-time">{day.blocks.length?hours(day.blocks.reduce((sum,b)=>sum+b.minutes,0)):''}<ChevronDown size={14} aria-hidden="true"/></span></summary>
      {day.blocks.length?day.blocks.map(b=><div key={b.index} className="onboarding-block"><small>{studyTime(b.start)}–{studyTime(b.end)}</small><div><strong>{b.discipline}</strong><span>{b.subject||(b.kind==='revisao'?'Reserva de revisão, se houver conteúdo concluído':b.kind==='redacao'?'Treino de redação':'Assunto a definir')}</span></div><small>{b.minutes} min</small></div>):<p className="proposal-note">Dia livre de aulas.</p>}
    </details>)}</div>}
    {loading&&active&&<p className="proposal-note" role="status">Calculando a semana com seu cronograma…</p>}
    {error&&active&&<p className="mentor-error" role="alert">{error}</p>}
    {result&&<p className="proposal-note" role="status">{result.message}</p>}
    {confirmed?<div className="onboarding-actions"><button type="button" className="lesson-secondary" onClick={onOpen}>Ver cronograma</button></div>:active?<div className="onboarding-actions">
      <button className="lesson-secondary" type="button" disabled={busy||loading} onClick={onAdjust}>Solicitar ajustes</button>
      {error?<button type="button" className="lesson-primary" disabled={busy} onClick={()=>setAttempt(a=>a+1)}>Tentar novamente</button>:<button className="lesson-primary" type="button" disabled={locked} onClick={()=>{if(proposal)onAccept(proposal)}}>{result?.state==='pending'?'Confirmando…':'Aceitar cronograma'}<CheckCircle2 size={16}/></button>}
    </div>:<p className="proposal-note">Peça uma nova proposta na conversa para atualizar ou confirmar o planejamento.</p>}
  </section>
}
