/** Tests the actual planner state and proposal validator, without invoking paid AI. */
import assert from 'node:assert/strict'
import vm from 'node:vm'
import { readFileSync } from 'node:fs'
import { validateMentorContext } from '../lib/mentor-context.ts'
import { hasOverdueReminder, suggestOverdueRecovery } from '../lib/mentor-schedule.ts'

const html=readFileSync(new URL('../public/planejamed.html',import.meta.url),'utf8')
const curriculum=JSON.parse(readFileSync(new URL('../public/cronograma-planejativo.json',import.meta.url),'utf8'))
const scripts=[...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)].map(x=>x[1])
assert.equal(localStorage.length,0)
globalThis.window=globalThis;globalThis.self=globalThis
for(const script of scripts)new vm.Script(script)
vm.runInThisContext(scripts[0]);vm.runInThisContext(scripts[1]);vm.runInThisContext(scripts[2].slice(0,scripts[2].indexOf('/* ---------- montagem ---------- */')))
const run=source=>vm.runInThisContext('(()=>{'+source+'})()')
const validate=raw=>validateMentorContext(raw,curriculum.subjects,curriculum.disciplines.map(d=>d.name))
const ctx=()=>validate(run('return buildMentorContext(state)'))
const reset=()=>run('localStorage.clear(); state=defaults(); setState(state);')
const apply=p=>run('return applyScheduleProposal('+JSON.stringify(p)+')')
const reminder=()=>hasOverdueReminder(ctx().schedule)
const proposal=(id='schedule-test-reminder')=>suggestOverdueRecovery(ctx().schedule,id)
const seed=()=>run(`
  const today=todayISO();let d=addDays(today,-1);
  while(dow(d)===0||dow(d)===6)d=addDays(d,-1);
  const b=buildDay(state,d).items.find(x=>x.kind==='disciplina');
  setState({meta:{...state.meta,scheduleStart:d},plan:{[d]:{materialized:true,subj:{[b.idx]:b.subjectId}}}});
  return {date:d,id:b.subjectId,index:b.idx};
`)
reset()
let c=ctx()
assert.equal(c.schedule.startedAt,null)
assert.equal(reminder(),false)
assert.equal(proposal(),null)
assert.equal(run('return reorgBannerVisible(state)'),false)
assert.ok(c.week.filter(d=>d.date<c.date).every(d=>d.blocks.length===0))
// Even if a stale client sends historical template blocks, the server will discard them.
const raw=run('return buildMentorContext(state)')
const active=raw.week.find(d=>d.blocks.length)
for(const day of raw.week)if(day.date<raw.date)day.blocks=active?.blocks||[]
assert.ok(validate(raw).week.filter(d=>d.date<raw.date).every(d=>d.blocks.length===0))
console.log('✓ Antes de iniciar não há atraso; o servidor ignora blocos históricos fictícios')

reset()
const old=seed();c=ctx()
assert.equal(c.schedule.pendingCount,1)
assert.equal(c.schedule.needsRecovery,false)
assert.equal(reminder(),true)
assert.equal(run('return reorgBannerVisible(state)'),true)
const before=run('return JSON.stringify([state.plan,state.subjects,state.sessions])')
const p=proposal()
assert.ok(p);assert.equal(p.archive,false);assert.equal(p.rows.length,1)
assert.equal(p.rows[0].from,old.date)
assert.ok(p.rows[0].subject);assert.ok(p.rows[0].discipline)
assert.equal(p.rows[0].sunday,false)
assert.equal(run('return JSON.stringify([state.plan,state.subjects,state.sessions])'),before)
assert.equal(apply(p).ok,true)
assert.equal(reminder(),false)
assert.equal(proposal(),null)
assert.equal(run(`return state.plan['${old.date}'].moved[${old.index}].date`),p.rows[0].date)
assert.equal(run(`return subjState(state,${old.id}).status`),'nao_iniciado')
assert.equal(run('return undoScheduleProposal()'),true)
assert.equal(reminder(),true)
assert.notEqual(proposal('schedule-test-new-reminder').actionId,p.actionId)
console.log('✓ Uma aula atrasada gera proposta; confirmação move sem concluir; desfazer permite nova proposta')

reset()
const complete=seed()
run(`setState({subjects:{[${complete.id}]:{...defaultSubject(),status:'concluido',startedAt:'${complete.date}',completedAt:'${complete.date}'}}})`)
assert.equal(reminder(),false);assert.equal(proposal(),null)
console.log('✓ Assunto já concluído não reaparece como atraso')

reset();seed();run('startTimer(SUBJECTS[0].id,"Aula atual")')
assert.equal(ctx().schedule.blocked,true)
assert.equal(reminder(),true)
assert.equal(proposal(),null)
console.log('✓ Aula ativa bloqueia reagendamento, sem ocultar o aviso')

reset();seed();run('setState({settings:{...state.settings,examDate:todayISO()}})')
assert.equal(reminder(),true);assert.equal(proposal(),null)
console.log('✓ Sem vagas: pendência permanece e nenhuma data é inventada')

reset();run("const d=addDays(todayISO(),-30);setState({sessions:[{id:'old',date:d,seconds:60,discipline:'Geral',subjectId:null}]})")
assert.equal(reminder(),true);assert.equal(ctx().schedule.pendingCount,0)
const gap=proposal('schedule-test-gap');assert.ok(gap);assert.equal(gap.archive,true);assert.equal(gap.rows.length,0)
assert.equal(apply(gap).ok,true);assert.equal(reminder(),false)
console.log('✓ Pausa longa sem aulas identificadas propõe retomada sem inventar histórico')

reset();run(`let missed=addDays(todayISO(),-1);while(dow(missed)===0)missed=addDays(missed,-1);const d=addDays(missed,-1);setState({sessions:[{id:'short-gap',date:d,seconds:60,discipline:'Geral',subjectId:null}]})`)
const short=ctx().schedule
assert.ok(short.unrecordedDays>0);assert.equal(short.pendingCount,0);assert.equal(reminder(),true);assert.equal(proposal(),null)
console.log('✓ Breve ausência sem aulas identificadas não fabrica assuntos ou propostas')

// Test the matching contract directly, including a regular collision and a Sunday fallback.
const opt=(id,date,index,sunday=false)=>({id,date,index,capacity:1,used:0,sunday})
const a=opt('a','2026-12-21',0),b=opt('b','2026-12-22',0),sun=opt('s','2026-12-20',0,true)
const task=(id,index,options)=>({id:'study-'+id,kind:'study',subjectId:id,subject:'Assunto '+id,discipline:'Matemática',from:'2026-12-18',index,minutes:60,accuracy:null,options})
const fixture={startedAt:'2026-12-18',gapDays:1,missedDays:0,pendingCount:3,needsRecovery:false,blocked:false,token:'abc-1',tasks:[task(1,0,[a,b,sun]),task(2,1,[a,sun]),task(3,2,[a,sun])]}
const matched=suggestOverdueRecovery(fixture,'schedule-test-matching')
assert.equal(matched.rows.length,3);assert.equal(matched.choices.find(x=>x.taskId==='study-1').optionId,'b')
assert.equal(matched.rows.filter(x=>x.sunday).length,1)
assert.equal(new Set(matched.choices.map(x=>x.optionId)).size,3)
console.log('✓ Vagas regulares têm prioridade; domingo só entra quando necessário, sem conflito')
