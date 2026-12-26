'use client'

import { BookOpen, CheckCircle2, Clock, Pause, Play, Timer, Trash2 } from 'lucide-react'
import { studyTime as timeLabel, type MentorContext, type MentorLesson } from '@/lib/mentor-context'
import { requiresInitialPlan } from '@/lib/mentor-onboarding'
import type { LessonCommand, StudyCardData } from '@/lib/mentor-lessons'
import { StudyResourceLinks } from '@/components/mentor-study-resources'

const clock = (seconds:number) => [Math.floor(seconds/3600),Math.floor(seconds/60)%60,seconds%60].map(n=>String(n).padStart(2,'0')).slice(seconds >= 3600 ? 0 : 1).join(':')
const topic = (card:{kind:string;subject:string|null}) => card.subject || (card.kind==='revisao'?'Revisões espaçadas do dia':'Treino semanal de redação')
const formatDate = (date:string) => date.split('-').slice(1).reverse().join('/')

type Action = (command:LessonCommand)=>void
export function StudyBlockCard({card,context,lesson,disabled,onCommand}:{card:StudyCardData;context:MentorContext|null;lesson:MentorLesson|null;disabled:boolean;onCommand:Action}) {
  const current = context?.week.find(d=>d.date===card.date)?.blocks.find(b=>b.index===card.index)
  const matching = lesson?.date===card.date && lesson.index===card.index && lesson.subjectId===card.subjectId
  const completed = current?.done && current.subjectId===card.subjectId
  const reviewAvailable=card.kind!=='revisao'||!context?.onboarding||context.reviews.due.length>0
  const available = !!context && !requiresInitialPlan(context) && reviewAvailable && card.date===context.date && current && !current.done && !current.skip && current.subjectId===card.subjectId && !lesson && !context.timer
  const label = !reviewAvailable ? 'Nenhum conteúdo para revisar' : matching ? 'Aula ativa' : completed ? 'Concluído' : card.date!==context?.date ? 'Card de outro dia' : lesson || context?.timer ? 'Outra sessão ativa' : !available ? 'Bloco indisponível' : null
  return <section className="mentor-study-card" aria-label={`Bloco de ${card.discipline}`}>
    <div className="study-card-identity"><span className="study-card-icon"><BookOpen size={18} aria-hidden="true"/></span><span>{card.discipline}</span><span className="study-card-duration"><Clock size={14} aria-hidden="true"/>{card.minutes} min</span></div>
    <h3>{topic(card)}</h3>{card.unit && <p>{card.unit}</p>}
    <StudyResourceLinks subjectId={card.subjectId} discipline={card.discipline} sources={card.sources}/>
    <div className="study-card-bottom"><span>{formatDate(card.date)} · {timeLabel(card.start)}–{timeLabel(card.end)}</span>
      {label ? <span className="study-card-status">{completed && <CheckCircle2 size={15} aria-hidden="true"/>}{label}</span> : <button className="lesson-primary" type="button" disabled={disabled || !available} onClick={()=>onCommand({action:'start',date:card.date,index:card.index,subjectId:card.subjectId})}><Play size={15} aria-hidden="true"/>{card.kind==='revisao'?'Iniciar revisão':card.kind==='redacao'?'Iniciar redação':'Iniciar aula'}</button>}
    </div>
  </section>
}

export function ActiveLessonCard({lesson,disabled,onCommand,sources,expanded}:{sources?:unknown;expanded:boolean;lesson:MentorLesson;disabled:boolean;onCommand:Action}) {
  const checkpoint = lesson.status==='checkpoint'
  const paused = lesson.status==='paused'
  const remaining = Math.max(0,lesson.targetSeconds-lesson.elapsedSeconds)
  const remainingLabel = remaining >= 60 ? `${Math.floor(remaining/60)} min ${String(remaining%60).padStart(2,'0')} s` : `${remaining} s`
  const percent = Math.min(100,Math.floor(lesson.elapsedSeconds/lesson.targetSeconds*100))
  const state = checkpoint ? 'Tempo concluído' : paused ? 'Pausado' : 'Em andamento'
  const action = (value:'pause'|'resume'|'extend'|'finish'|'discard')=>onCommand({action:value,id:lesson.id})
  return <section className={`mentor-active-lesson ${checkpoint?'lesson-checkpoint':''}`} data-state={lesson.status} aria-label={`Aula de ${lesson.discipline}`}>
    <header className="lesson-header">
      <span className="lesson-kicker"><Timer size={16} aria-hidden="true"/>{lesson.discipline} <span>· {formatDate(lesson.date)}</span></span>
      <span className="lesson-state" role="status">{paused ? <Pause size={13} aria-hidden="true"/> : checkpoint ? <CheckCircle2 size={14} aria-hidden="true"/> : null}{state}</span>
    </header>
    <div className="lesson-timer-heading">
      <h2>{topic(lesson)}</h2>
      <div className="lesson-timer-reading">
        <span className="lesson-clock" role="timer" aria-label={`Tempo estudado: ${clock(lesson.elapsedSeconds)}`}>{clock(lesson.elapsedSeconds)}</span>
        <span>de {Math.floor(lesson.targetSeconds/60)} min</span>
      </div>
    </div>
    <div className="lesson-progress-label">
      <span>{remaining ? `${remainingLabel} ${remaining===1?'restante':'restantes'}` : 'Tempo previsto atingido'}</span>
      <strong>{percent}%</strong>
    </div>
    <div className="lesson-progress" role="progressbar" aria-label="Tempo do bloco" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}><span style={{width:`${percent}%`}}/></div>
    <StudyResourceLinks subjectId={lesson.subjectId} discipline={lesson.discipline} sources={sources} officialOnly={!expanded}/>
    {checkpoint ? <div className="lesson-checkpoint-actions"><div role="status"><strong>Você terminou de estudar?</strong><span>O cronômetro está pausado até sua confirmação.</span></div><div className="lesson-buttons"><button type="button" className="lesson-primary" disabled={disabled} onClick={()=>action('finish')}><CheckCircle2 size={15} aria-hidden="true"/>Sim, terminei</button><button type="button" className="lesson-secondary" disabled={disabled || lesson.targetSeconds>=86400} onClick={()=>action('extend')}>Ainda não · +15 min</button></div></div>
      : <div className="lesson-control-row">
        {paused && <button className="lesson-quiet" type="button" disabled={disabled} onClick={()=>{if(window.confirm('Descartar esta aula e o tempo ainda não registrado?')) action('discard')}}><Trash2 size={15} aria-hidden="true"/>Descartar</button>}
        <div className="lesson-buttons">
          {paused
            ? <button className="lesson-primary" disabled={disabled} type="button" onClick={()=>action('resume')}><Play size={16} aria-hidden="true"/>Retomar</button>
            : <button className="lesson-secondary" disabled={disabled} type="button" onClick={()=>action('pause')}><Pause size={16} aria-hidden="true"/>Pausar</button>}
          <button className={paused?'lesson-secondary':'lesson-primary'} type="button" disabled={disabled} onClick={()=>action('finish')}><CheckCircle2 size={16} aria-hidden="true"/>Concluir aula</button>
        </div>
      </div>}
  </section>
}
