/** Regressão de início real e recuperação confirmada. Usa as funções reais do planejador e o validador do servidor. */
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import vm from 'node:vm'
import {validateMentorContext} from '../lib/mentor-context.ts'
import {prepareScheduleProposal} from '../lib/mentor-schedule.ts'
const html=readFileSync(new URL('../public/planejamed.html',import.meta.url),'utf8')
const curriculum=JSON.parse(readFileSync(new URL('../public/cronograma-planejativo.json',import.meta.url),'utf8'))
const scripts=[...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)].map(m=>m[1])
assert.equal(scripts.length,3)
for(const script of scripts)new vm.Script(script)
assert.equal(localStorage.length,0,'Use armazenamento de teste vazio')
globalThis.window=globalThis;globalThis.self=globalThis
vm.runInThisContext(scripts[0]);vm.runInThisContext(scripts[1]);vm.runInThisContext(scripts[2].slice(0,scripts[2].indexOf('/* ---------- montagem ---------- */')))
const run=code=>vm.runInThisContext('(()=>{'+code+'})()')
const reset=()=>run('localStorage.clear(); state=defaults(); setState(state);')
const ctx=()=>validateMentorContext(run('return buildMentorContext(state)'),curriculum.subjects,curriculum.disciplines.map(d=>d.name))
const apply=proposal=>run('return applyScheduleProposal('+JSON.stringify(proposal)+')')
const test=(title,fn)=>{reset();fn();console.log('✓ '+title)}

test('Conta nova não tem data de início, atraso, revisão ou datas de redação',()=>{
  const out=run("state.settings.startDate='2026-01-05'; return {start:scheduleStartOf(state),report:inactivityReport(state),banner:reorgBannerVisible(state),essay:essayPlanned(0),ctx:recoveryContext(state)}")
  assert.equal(out.start,null);assert.equal(out.report,null);assert.equal(out.banner,false);assert.equal(out.essay,null)
  assert.equal(out.ctx.missedDays,0);assert.equal(out.ctx.tasks.length,0);assert.equal(ctx().schedule.startedAt,null)
  assert.equal(prepareScheduleProposal(ctx().schedule,[],true,'schedule-new'),null)
})
test('Primeiro estudo ancora a data real e congela a semana; escolher/pular assunto não inicia',()=>{
  const o=run(`
    const today=todayISO(), item=buildDay(state,today).items.find(b=>b.kind==='disciplina');
    if(item){setPlanSubject(today,item.idx,item.subjectId);togglePlanSkip(today,item.idx);togglePlanSkip(today,item.idx);}
    const before=scheduleStartOf(state);
    const id=SUBJECTS[0].id;startSubject(id);
    const now=scheduleStartOf(state);
    const plan=state.plan[today];
    return {before,now,today,stored:loadAll().meta.scheduleStart,materialized:!item||!!plan.materialized,day:calendarDay(state,addDays(today,-1)),reviews:Object.keys(state.reviews).length};
  `)
  assert.equal(o.before,null);assert.equal(o.now,o.today);assert.equal(o.stored,o.today);assert.equal(o.materialized,true);assert.equal(o.day.beforeStart,true);assert.equal(o.reviews,0)
})
test('Migração usa sessões e assuntos reais, ignora data padrão, notas, escolhas e atividades decorativas',()=>{
  const o=run(`
    const real=addDays(todayISO(),-40), first=SUBJECTS[0].id, fake=addDays(real,-14);
    setState({settings:{...state.settings,startDate:fake},sessions:[{id:'real',date:real,seconds:600,discipline:'Matemática',subjectId:first}],plan:{[fake]:{subj:{0:first},skip:{0:true}}},notes:[{title:'Rascunho'}],activity:[{ts:fake+'T00:00:00Z',type:'flashcards'}]});
    return {start:scheduleStartOf(state),real,report:inactivityReport(state),history:calendarDay(state,real),earlier:calendarDay(state,fake)};
  `)
  assert.equal(o.start,o.real);assert.equal(o.report.needsRecovery,true);assert.equal(o.report.stale,0);assert.equal(o.earlier.beforeStart,true)
  assert.ok(o.history.items.every(b=>b.kind!=='disciplina'||b.subjectId===null))
})
function seed(){
  return run(`
    const today=todayISO(), old=addDays(weekStart(today),-7), geo=SUBJECTS.find(x=>x.discipline==='Geografia'), math=SUBJECTS.find(x=>x.discipline==='Matemática');
    const wed=addDays(old,2), completed=addDays(old,0);
    const existing={...defaultSubject(),status:'concluido',startedAt:completed,completedAt:completed,questions:20,hits:6,seconds:3600};
    setState({meta:{...state.meta,scheduleStart:old},subjects:{[math.id]:existing},sessions:[{id:'old',date:completed,seconds:3600,discipline:'Matemática',subjectId:math.id}],plan:{[completed]:{done:{0:true},subj:{0:math.id},materialized:true},[wed]:{subj:{0:geo.id},materialized:true}},reviews:{[math.id+'-0']:{subjectId:math.id,stage:0,label:'24h',due:addDays(old,1),status:'pendente',doneAt:null,createdAt:completed}}});
    return {today,old,wed,geo:geo.id,math:math.id};
  `)
}
test('Domingo permanece livre até escolha explícita; proposta recusada não muda nada',()=>{
  const {old,wed}=seed()
  assert.ok(ctx().schedule.tasks.every(t=>t.options.every(o=>!o.sunday)))
  const setRecovery=enabled=>run(`
    const profile={hours:[2,0,0,0,0,0],periods:[1,0,0,0,0,0],sundayRecovery:${enabled},
      priorities:['Matemática'],levels:{},routine:'Variável',rhythm:'50 + 10',writing:'Treinar temas',goal:'Medicina'};
    const initialPlan={profile,startDate:'${old}',targetMonth:'${old.slice(0,7)}',dailyMinutes:120,startHour:8,level:'iniciante'};
    const geography=Object.keys(GRID_LABEL).find(code=>GRID_LABEL[code]==='Geografia');
    setState({meta:{...state.meta,initialPlan},plan:{...state.plan,['${wed}']:{...state.plan['${wed}'],codes:[geography],initialPlan:true}}});
  `)
  setRecovery(false)
  assert.ok(ctx().schedule.tasks.every(t=>t.options.every(o=>!o.sunday)))
  setRecovery(true)
  const c=ctx().schedule, task=c.tasks.find(t=>t.kind==='study'), sunday=task.options.find(o=>o.sunday)
  assert.ok(sunday)
  assert.equal(run(`return buildDay(state,'${sunday.date}').items.length`),0)
  assert.equal(prepareScheduleProposal(c,[{taskId:task.id,optionId:'invented'}],false,'schedule-invalid'),null)
  const proposal=prepareScheduleProposal(c,[{taskId:task.id,optionId:sunday.id}],false,'schedule-sunday')
  assert.ok(proposal.rows[0].sunday);assert.equal(run(`return buildDay(state,'${sunday.date}').items.length`),0)
  setRecovery(false)
  assert.equal(apply(proposal).ok,false)
  assert.equal(apply({...proposal,token:ctx().schedule.token}).ok,false)
  setRecovery(true)
  assert.equal(apply(proposal).ok,true)
  assert.equal(run(`return buildDay(state,'${sunday.date}').items[0].subjectId`),task.subjectId)
})
test('Pausa longa conta apenas assuntos conhecidos; o mesmo assunto em dias antigos não vira duplicatas',()=>{
  const seeded=seed()
  const out=run(`
    const t=pendingStudyBlocks(state)[0], second=addDays(t.from,2);
    patchPlan(second,{subj:{1:t.subjectId},materialized:true});
    return {report:inactivityReport(state),ids:pendingStudyBlocks(state).map(t=>t.subjectId)};
  `)
  assert.equal(out.report.needsRecovery,true)
  assert.deepEqual(out.ids,[seeded.geo])
  assert.ok(out.report.missedDays>=6)
})
test('Proposta da IA tem dados reais, não salva antes da confirmação e preserva histórico/duração',()=>{
  const seedData=seed(), before=run('return JSON.stringify([state.plan,state.reviews,state.subjects,state.sessions])'), c=ctx().schedule
  assert.ok(c.needsRecovery)
  const lesson=c.tasks.find(t=>t.kind==='study'), review=c.tasks.find(t=>t.kind==='review')
  assert.equal(lesson.subjectId,seedData.geo);assert.equal(review.subjectId,seedData.math);assert.equal(review.accuracy,30)
  const option=lesson.options.find(o=>!o.sunday), rev=review.options[0]
  assert.ok(option&&rev);assert.equal(lesson.minutes,60);assert.equal(review.minutes,20)
  const proposal=prepareScheduleProposal(c,[{taskId:lesson.id,optionId:option.id},{taskId:review.id,optionId:rev.id}],true,'schedule-valid')
  assert.ok(proposal);assert.equal(run('return JSON.stringify([state.plan,state.reviews,state.subjects,state.sessions])'),before)
  assert.equal(apply(proposal).ok,true)
  const result=run(`return {old:state.plan['${seedData.old}'],moved:state.plan['${seedData.wed}'].moved[0],target:state.plan['${option.date}'].subj[${option.index}],review:state.reviews['${seedData.math}-0'],max:buildDay(state,'${rev.date}').items.filter(b=>!b.skip).reduce((n,b)=>n+b.minutes,0),stored:loadAll().meta.scheduleReceipts,report:inactivityReport(state),session:state.sessions[0]}`)
  assert.equal(result.old.subj[0],seedData.math);assert.equal(result.old.done[0],true)
  assert.equal(result.moved.date,option.date);assert.equal(result.target,seedData.geo)
  assert.equal(result.review.scheduled,rev.date);assert.equal(result.review.due,review.from);assert.equal(result.review.status,'pendente')
  assert.ok(result.max<=300);assert.equal(result.session.id,'old');assert.ok(result.stored.includes(proposal.actionId))
  assert.equal(apply(proposal).ok,true);assert.equal(run('return state.meta.scheduleReceipts.length'),1)
})
test('Revisões têm capacidade de 2 por dia, não são marcadas concluídas e não recebem domingo',()=>{
  seed();run(`
    const subjects={...state.subjects},reviews={...state.reviews};
    for (const x of SUBJECTS.slice(1,5)) {subjects[x.id]={...defaultSubject(),status:'concluido',startedAt:addDays(todayISO(),-15),completedAt:addDays(todayISO(),-10),questions:20,hits:5};reviews[x.id+'-0']={subjectId:x.id,stage:0,label:'24h',due:addDays(todayISO(),-9),status:'pendente',doneAt:null};}
    setState({subjects,reviews});
  `)
  const c=ctx().schedule, reviews=c.tasks.filter(t=>t.kind==='review')
  assert.ok(reviews.length>=3)
  for(const t of reviews)for(const o of t.options){assert.ok(!o.sunday);assert.equal(o.capacity,2)}
  const first=reviews[0].options[0]
  const collision=reviews.slice(0,3).map(t=>({taskId:t.id,optionId:first.id}))
  assert.equal(prepareScheduleProposal(c,collision,false,'schedule-over'),null)
  const choices=reviews.slice(0,2).map(t=>({taskId:t.id,optionId:first.id}))
  const p=prepareScheduleProposal(c,choices,false,'schedule-two')
  assert.ok(p);assert.equal(apply(p).ok,true)
  assert.equal(run(`return scheduledReviewsOn(state,'${first.date}').length`),2)
  assert.equal(run(`return scheduledReviewsOn(state,'${first.date}').every(r=>r.status==='pendente')`),true)
})
test('Proposta antiga, aula em andamento e conflito em outra aba são recusados',()=>{
  seed();let c=ctx().schedule, t=c.tasks.find(t=>t.kind==='study'), o=t.options[0], p=prepareScheduleProposal(c,[{taskId:t.id,optionId:o.id}],false,'schedule-stale')
  run('setState({settings:{...state.settings,dailyGoalMin:360}})')
  assert.equal(apply(p).ok,false)
  c=ctx().schedule;t=c.tasks.find(t=>t.kind==='study');o=t.options[0];p=prepareScheduleProposal(c,[{taskId:t.id,optionId:o.id}],false,'schedule-active')
  run("startTimer(SUBJECTS[0].id,'Aula atual')")
  assert.equal(apply(p).ok,false);assert.equal(ctx().schedule.blocked,true)
  run('discardTimer()')
  c=ctx().schedule;t=c.tasks.find(t=>t.kind==='study');o=t.options[0];p=prepareScheduleProposal(c,[{taskId:t.id,optionId:o.id}],false,'schedule-other-tab')
  localStorage.setItem('planejamed.plan',JSON.stringify({different:{}}))
  assert.equal(apply(p).ok,false)
})
test('Fluxo real do Mentor aceita revisão após descartar cronômetro e recarregar os dados',()=>{
  run(`startTimer(SUBJECTS[0].id,'Aula de teste');discardTimer();completeSubject(SUBJECTS[0].id);`)
  const c=ctx().schedule,t=c.tasks.find(t=>t.kind==='review');assert.ok(t)
  const p=prepareScheduleProposal(c,[{taskId:t.id,optionId:t.options[0].id}],false,'schedule-timer-discard')
  assert.ok(p);assert.equal(run('return scheduleStateMatchesStorage(state)'),true)
  run('state=loadAll()')
  assert.equal(ctx().schedule.token,c.token);assert.equal(apply(p).ok,true)
  assert.equal(run(`return state.reviews['${t.id.slice(7)}'].scheduled`),t.options[0].date)
})
test('Desfazer funciona antes de novos estudos, mas não apaga conclusão posterior',()=>{
  seed();const before=run('return JSON.stringify([state.plan,state.reviews])')
  let c=ctx().schedule,t=c.tasks.find(t=>t.kind==='review'),p=prepareScheduleProposal(c,[{taskId:t.id,optionId:t.options[0].id}],false,'schedule-undo')
  assert.equal(apply(p).ok,true);assert.equal(run('return undoScheduleProposal()'),true)
  assert.equal(run('return JSON.stringify([state.plan,state.reviews])'),before)
  assert.equal(apply(p).ok,false)
  c=ctx().schedule;t=c.tasks.find(t=>t.kind==='review');p=prepareScheduleProposal(c,[{taskId:t.id,optionId:t.options[0].id}],false,'schedule-undo-new')
  assert.equal(apply(p).ok,true)
  run(`completeReview('${t.id.slice(7)}')`)
  assert.equal(run('return undoScheduleProposal()'),false)
  assert.equal(run(`return state.reviews['${t.id.slice(7)}'].status`),'concluida')
})
test('Recuperação sem assuntos identificados permite retomar sem inventar aulas antigas',()=>{
  run(`const d=addDays(todayISO(),-35);setState({sessions:[{id:'old',date:d,seconds:60,discipline:'Geral',subjectId:null}]});`)
  const c=ctx().schedule;assert.equal(c.pendingCount,0);assert.ok(c.needsRecovery)
  const p=prepareScheduleProposal(c,[],true,'schedule-resume')
  assert.ok(p);assert.equal(apply(p).ok,true);assert.equal(run('return inactivityReport(state).needsRecovery'),false);assert.equal(run('return Object.keys(state.plan).length'),0)
})
test('Conclusão no dia de hoje e registro de assunto são preservados',()=>{
  const o=run(`
    const d=todayISO(),b=buildDay(state,d).items.find(x=>x.kind==='disciplina');
    if(!b)return {skip:true};
    setPlanSubject(d,b.idx,b.subjectId);togglePlanDone(d,b.idx);completeSubject(b.subjectId);
    return {skip:false,before:b.subjectId,after:buildDay(state,d).items.find(x=>x.idx===b.idx).subjectId,done:state.plan[d].done[b.idx]};
  `)
  if(!o.skip){assert.equal(o.after,o.before);assert.equal(o.done,true)}
})
console.log('Todos os testes de recuperação passaram.')
