'use client'
import { studyStorage } from '@/lib/study-cache'

import { useEffect,useRef,useState } from 'react'
import { ArrowLeft,ArrowRight,BookOpen,Check,CheckCircle2,ChevronRight,ClipboardList,ExternalLink,LoaderCircle,RotateCcw,Target,X } from 'lucide-react'
import { difficulties,enqueuePracticeResult,finishPractice,parsePracticeSeed,parseStoredSession,practiceCounts,practiceDisciplines,practiceScore,practiceSubjects,recordPracticeAnswer,RESULT_PREFIX,SESSION_PREFIX,savePracticeSnapshot,validatePracticeQuestions,validatePracticeSpec,type Difficulty,type PracticeSeed,type PracticeSession } from '@/lib/practice'
import { applyCursorPreference } from '@/lib/cursor'

const levels:Record<Difficulty,string>={basico:'Fundamentos',intermediario:'Intermediário',enem:'Estilo ENEM'}
const letters=['A','B','C','D','E']
const freshId=()=>crypto.randomUUID()
type Sync='queued'|'synced'|'error'|null
function initialQuestionIndex(session:PracticeSession){return Math.min(session.answers.length,session.questions.length-1)}

export default function PracticePage(){
  const [seed,setSeed]=useState<PracticeSeed|null>(null)
  const [session,setSession]=useState<PracticeSession|null>(null)
  const [theme,setTheme]=useState<'light'|'dark'>('light')
  const [index,setIndex]=useState(0)
  const [selected,setSelected]=useState<number|null>(null)
  const [loading,setLoading]=useState(false)
  const [error,setError]=useState('')
  const [sync,setSync]=useState<Sync>(null)
  const [review,setReview]=useState(false)
  const [confirmEnd,setConfirmEnd]=useState(false)
  const working=useRef(false)
  const heading=useRef<HTMLHeadingElement>(null)
  const sessionRef=useRef<PracticeSession|null>(null)

  function restore(next:PracticeSession){
    sessionRef.current=next;setSession(next);setIndex(initialQuestionIndex(next));setSelected(null)
    if(next.finishedDate)setSync(enqueuePracticeResult(studyStorage(),next))
  }

  useEffect(()=>{
    try{
      const settings=JSON.parse(studyStorage().getItem('planejamed.settings')||'{}')
      const dark=settings.theme==='dark'||(settings.theme!=='light'&&window.matchMedia('(prefers-color-scheme: dark)').matches)
      setTheme(dark?'dark':'light')
      applyCursorPreference(studyStorage())
      const params=new URLSearchParams(window.location.search)
      const next=parsePracticeSeed(params,freshId())
      if(!params.has('id')&&!params.has('disciplina')){
        for(let i=studyStorage().length-1;i>=0;i--){
          const key=studyStorage().key(i)
          if(!key?.startsWith(SESSION_PREFIX))continue
          const recent=parseStoredSession(studyStorage().getItem(key),key.slice(SESSION_PREFIX.length))
          if(recent&&!recent.finishedDate){Object.assign(next,recent.spec);break}
        }
      }
      if(params.get('id')!==next.id){params.set('id',next.id);window.history.replaceState(null,'','/questoes?'+params.toString())}
      setSeed(next)
      const raw=studyStorage().getItem(SESSION_PREFIX+next.id)
      if(raw){
        const saved=parseStoredSession(raw,next.id)
        if(saved)restore(saved);else setError('Não foi possível recuperar este teste. O registro anterior foi preservado; abra uma nova lista.')
      }
    }catch{setSeed({id:freshId(),discipline:'',topic:'',count:5,difficulty:'basico'});setError('O armazenamento do navegador está indisponível. Libere espaço ou habilite o armazenamento para garantir seu progresso.')}
  },[])

  useEffect(()=>{
    if(!seed)return
    function onStorage(event:StorageEvent){
      if(event.key===window.pmPrefix+SESSION_PREFIX+seed!.id&&event.newValue){
        const saved=parseStoredSession(event.newValue,seed!.id)
        if(saved&&JSON.stringify(saved)!==JSON.stringify(sessionRef.current)){
          restore(saved);setError('O progresso foi atualizado por outra aba.')
        }
      }
      if(event.key===window.pmPrefix+RESULT_PREFIX+seed!.id&&event.newValue){
        try{if(JSON.parse(event.newValue)?.synced===true)setSync('synced')}catch{}
      }
    }
    window.addEventListener('storage',onStorage)
    return()=>window.removeEventListener('storage',onStorage)
  },[seed?.id])

  function persist(next:PracticeSession,previous:PracticeSession|null){
    const status=savePracticeSnapshot(studyStorage(),next,previous)
    if(status==='saved'){sessionRef.current=next;setSession(next);return true}
    if(status==='conflict'){
      const latest=parseStoredSession(studyStorage().getItem(SESSION_PREFIX+next.spec.id),next.spec.id)
      if(latest)restore(latest)
      setError('Este teste mudou em outra aba. O progresso salvo foi mantido.')
    }else setError('Não consegui salvar seu progresso. Verifique o espaço do navegador e tente novamente.')
    return false
  }

  async function generate(){
    if(!seed||working.current||sessionRef.current)return
    const spec=validatePracticeSpec(seed)
    if(!spec){setError('Selecione uma disciplina e um assunto ou tema.');return}
    working.current=true;setLoading(true);setError('')
    try{
      // A geração só acontece após uma ação explícita, nunca ao abrir ou recarregar a aba.
      if(studyStorage().getItem(SESSION_PREFIX+spec.id)){const saved=parseStoredSession(studyStorage().getItem(SESSION_PREFIX+spec.id),spec.id);if(saved)restore(saved);else setError('Há um teste salvo que não pôde ser carregado. Abra uma nova lista.');return}
      const res=await fetch('/api/mentor/practice',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(spec)})
      const data=await res.json()
      if(!res.ok)throw Error(typeof data.error==='string'?data.error:'Não foi possível gerar as questões.')
      const questions=validatePracticeQuestions(data.questions,spec.count)
      if(!questions)throw Error('A lista recebida não é válida. Tente novamente.')
      const next:PracticeSession={version:1,spec,questions,answers:[],finishedDate:null}
      if(persist(next,null)){setIndex(0);setSelected(null)}
    }catch(e){setError(e instanceof Error?e.message:'Não consegui gerar as questões. Tente novamente.')}
    finally{working.current=false;setLoading(false)}
  }

  function confirmAnswer(){
    if(!session||selected===null)return
    const next=recordPracticeAnswer(session,index,selected)
    if(next){setError('');persist(next,session)}
  }

  function finish(){
    if(!session)return
    const next=finishPractice(session)
    if(!next)return
    setConfirmEnd(false);setError('')
    if(persist(next,session))setSync(enqueuePracticeResult(studyStorage(),next))
  }

  function startAnother(){
    const id=freshId()
    const source=session?.spec??seed
    if(!source)return
    const params=new URLSearchParams(window.location.search)
    params.set('id',id)
    params.set('disciplina',source.discipline??'')
    params.set('tema',source.topic??'')
    if(source.count)params.set('n',String(source.count))
    if(source.difficulty)params.set('nivel',source.difficulty)
    params.delete('assunto')
    if(source.subjectId!=null)params.set('assunto',String(source.subjectId))
    window.history.replaceState(null,'','/questoes?'+params.toString())
    sessionRef.current=null;setSession(null);setIndex(0);setSelected(null);setSync(null);setReview(false);setConfirmEnd(false);setError('');setSeed({...source,id})
  }

  useEffect(()=>{if(session)heading.current?.focus()},[index,session?.finishedDate,!!session])
  const score=session?practiceScore(session):null
  const question=session?.questions[index]
  const answered=session?index<session.answers.length:false
  const chosen=answered?session?.answers[index]:selected
  const optionsForDiscipline=seed?practiceSubjects.filter(s=>s.discipline===seed.discipline):[]

  return <main className="study-shell practice-shell" data-theme={theme}>
    <header className="practice-header">
      <div className="practice-header-brand"><strong>PlanejaMed</strong><span>ENEM 2026 · Medicina</span></div>
      <span className="practice-header-title"><ClipboardList size={17} aria-hidden="true"/> Questões</span>
      <a className="practice-return" href="/?view=performance"><ArrowLeft size={15} aria-hidden="true"/> Desempenho</a>
    </header>
    <div className="practice-wrap">
      {!seed?<section className="practice-panel practice-loading" role="status"><LoaderCircle className="practice-spin" size={24}/> Carregando seu teste…</section>:!session?
      <section className="practice-setup practice-panel">
        <span className="practice-section-icon"><BookOpen size={25}/></span>
        <h1>Vamos praticar?</h1>
        <p className="practice-muted">Resolva questões autorais geradas pelo Mentor sobre o conteúdo escolhido.</p>
        <form className="practice-form" onSubmit={e=>{e.preventDefault();void generate()}}>
          <label htmlFor="practice-discipline">Disciplina</label>
          <select id="practice-discipline" value={seed.discipline??''} disabled={loading} onChange={e=>setSeed({...seed,discipline:e.target.value,subjectId:null,topic:''})}><option value="">Selecione uma disciplina</option>{practiceDisciplines.map(d=><option key={d} value={d}>{d}</option>)}</select>
          <label htmlFor="practice-subject">Assunto do cronograma</label>
          <select id="practice-subject" value={seed.subjectId??''} disabled={loading||!seed.discipline} onChange={e=>{const subject=optionsForDiscipline.find(s=>s.id===Number(e.target.value));setSeed({...seed,subjectId:subject?.id??null,topic:subject?.name??''})}}><option value="">Tema livre</option>{optionsForDiscipline.map(s=><option key={s.id} value={s.id}>{s.name}{s.unit?' · '+s.unit:''}</option>)}</select>
          {seed.subjectId==null&&<><label htmlFor="practice-topic">Tema</label><input id="practice-topic" maxLength={400} disabled={loading} value={seed.topic??''} placeholder="Qual conteúdo você quer praticar?" onChange={e=>setSeed({...seed,topic:e.target.value})}/></>}
          <div className="practice-config-row">
            <fieldset disabled={loading}><legend>Quantidade</legend><div className="practice-segment">{practiceCounts.map(count=><button type="button" aria-pressed={seed.count===count} key={count} onClick={()=>setSeed({...seed,count})}>{count}</button>)}</div></fieldset>
            <fieldset disabled={loading}><legend>Nível</legend><div className="practice-segment">{difficulties.map(d=><button type="button" aria-pressed={seed.difficulty===d} key={d} onClick={()=>setSeed({...seed,difficulty:d})}>{levels[d]}</button>)}</div></fieldset>
          </div>
          <button className="practice-primary" disabled={loading||!validatePracticeSpec(seed)} type="submit">{loading?<><LoaderCircle size={17} className="practice-spin"/> Gerando questões…</>:<>Gerar e iniciar <ArrowRight size={17}/></>}</button>
          {loading&&<p className="practice-muted practice-center" role="status">Preparando enunciados, alternativas e explicações.</p>}
        </form>
        {error&&<div className="practice-alert" role="alert">{error}<button className="practice-text-button" onClick={startAnother} type="button">Configurar nova lista</button></div>}
      </section>:session.finishedDate&&score?
      <div className="practice-summary">
        <section className="practice-panel practice-result-panel">
          <span className="practice-result-icon"><CheckCircle2 size={28}/></span>
          <span className="practice-eyebrow">{session.spec.discipline} · {levels[session.spec.difficulty]}</span>
          <h1 tabIndex={-1} ref={heading}>Teste concluído</h1><p className="practice-muted">{session.spec.topic}</p>
          <div className="practice-score-number">{score.percent}<span>%</span></div><div className="practice-score-label">de aproveitamento</div>
          <div className="practice-result-metrics"><div><strong>{score.count}</strong><span>Resolvidas</span></div><div><strong className="practice-good">{score.hits}</strong><span>Acertos</span></div><div><strong className="practice-bad">{score.errors}</strong><span>Erros</span></div></div>
          <div className={`practice-sync ${sync==='error'?'practice-alert':''}`} role="status">{sync==='synced'?<><CheckCircle2 size={17}/> Resultado registrado no PlanejaMed.</>:sync==='error'?<>Não consegui confirmar o salvamento do resultado. <button type="button" className="practice-text-button" onClick={()=>setSync(enqueuePracticeResult(studyStorage(),session))}>Tentar novamente</button></>:<><CheckCircle2 size={17}/> Resultado guardado neste navegador. Volte à aba do PlanejaMed para sincronizar.</>}</div>
          <div className="practice-result-actions"><button type="button" className="practice-secondary" onClick={()=>setReview(v=>!v)}>{review?'Ocultar correções':'Ver correções'}</button><button type="button" className="practice-primary" onClick={startAnother}><RotateCcw size={16}/> Nova lista</button></div>
          <a className="practice-text-link" href="/?view=performance">Abrir Questões e Desempenho <ExternalLink size={14}/></a>
        </section>
        {review&&<section className="practice-panel practice-review"><h2>Correções da lista</h2>{session.answers.map((answer,i)=>{const q=session.questions[i];return <article key={i}><div className="practice-review-tag"><span>Questão {i+1}</span><span className={answer===q.correct?'practice-good':'practice-bad'}>{answer===q.correct?'Correta':'Incorreta'}</span></div><h3>{q.prompt}</h3><p>Sua resposta: {letters[answer]} · {q.options[answer]}</p>{answer!==q.correct&&<p><strong>Resposta correta: {letters[q.correct]} · {q.options[q.correct]}</strong></p>}<p className="practice-muted">{q.explanation}</p></article>})}</section>}
      </div>:question&&score?
      <div className="practice-workspace">
        <aside className="practice-panel practice-sidebar" aria-label="Progresso da lista">
          <span className="practice-eyebrow">{session.spec.discipline}</span><h2>{session.spec.topic}</h2><span className="practice-muted">{levels[session.spec.difficulty]} · {session.spec.count} questões</span>
          <div className="practice-progress-heading"><strong>{score.count} de {session.questions.length}</strong><span>resolvidas</span></div>
          <div className="practice-progress" role="progressbar" aria-label="Questões resolvidas" aria-valuemin={0} aria-valuemax={session.questions.length} aria-valuenow={score.count}><span style={{width:`${score.count/session.questions.length*100}%`}}/></div>
          <div className="practice-question-grid">{session.questions.map((_,i)=><button key={i} type="button" disabled={i>session.answers.length} aria-current={i===index?'step':undefined} aria-label={`Questão ${i+1}${i<session.answers.length?', resolvida':''}`} className={i===index?'current':i<session.answers.length?'done':''} onClick={()=>{setIndex(i);setSelected(null)}}>{i<session.answers.length&&i!==index?<Check size={16}/>:i+1}</button>)}</div>
          <div className="practice-small-metrics"><span className="practice-good"><CheckCircle2 size={15}/>{score.hits} acertos</span><span className="practice-bad"><X size={15}/>{score.errors} erros</span></div>
          {score.count>0?<button type="button" className="practice-text-button practice-end" onClick={()=>setConfirmEnd(true)}>Encerrar lista</button>:<button type="button" className="practice-text-button practice-end" onClick={startAnother}>Configurar nova lista</button>}
        </aside>
        <section className="practice-panel practice-main-question">
          <div className="practice-question-top"><span>Questão {index+1} de {session.questions.length}</span><span>Selecione uma alternativa</span></div>
          <h1 ref={heading} tabIndex={-1}>{question.prompt}</h1>
          <fieldset className="practice-alternatives" disabled={answered}><legend className="sr-only">Alternativas da questão {index+1}</legend>{question.options.map((value,i)=>{
            const correct=answered&&i===question.correct,wrong=answered&&chosen===i&&i!==question.correct
            return <label key={i} className={`practice-option ${chosen===i?'selected':''} ${correct?'correct':''} ${wrong?'wrong':''}`}><input type="radio" name={`q-${index}`} checked={chosen===i} value={i} onChange={()=>setSelected(i)}/><span className="practice-option-letter">{letters[i]}</span><span>{value}</span>{correct?<CheckCircle2 size={19} aria-label="Resposta correta"/>:wrong?<X size={19} aria-label="Resposta incorreta"/>:null}</label>
          })}</fieldset>
          {answered&&<div className={`practice-explanation ${chosen===question.correct?'correct':'wrong'}`} role="status"><strong>{chosen===question.correct?<CheckCircle2 size={19}/>:<Target size={19}/>} {chosen===question.correct?'Você acertou!':`Resposta correta: ${letters[question.correct]}`}</strong><p>{question.explanation}</p></div>}
          {error&&<div className="practice-alert" role="alert">{error}</div>}
          <div className="practice-question-actions"><button type="button" className="practice-secondary" disabled={index===0} onClick={()=>{setIndex(i=>i-1);setSelected(null)}}><ArrowLeft size={16}/> Anterior</button>
            {!answered?<button type="button" className="practice-primary" disabled={selected===null} onClick={confirmAnswer}>Confirmar resposta <Check size={16}/></button>:index===session.questions.length-1?<button type="button" className="practice-primary" onClick={finish}>Ver resultado <ArrowRight size={16}/></button>:<button type="button" className="practice-primary" onClick={()=>{setIndex(i=>i+1);setSelected(null)}}>Próxima questão <ChevronRight size={16}/></button>}
          </div>
          {confirmEnd&&<div className="practice-end-confirm" role="alert"><strong>Encerrar com {score.count} de {session.questions.length} questões resolvidas?</strong><p>Somente as questões que você respondeu serão registradas.</p><div><button className="practice-secondary" type="button" onClick={()=>setConfirmEnd(false)}>Continuar</button><button className="practice-primary" type="button" onClick={finish}>Encerrar e salvar</button></div></div>}
        </section>
      </div>:null}
      <footer className="practice-footer">Questões geradas por IA · não são questões oficiais do ENEM.</footer>
    </div>
  </main>
}
