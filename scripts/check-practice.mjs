import assert from 'node:assert/strict'
import vm from 'node:vm'
import {readFileSync} from 'node:fs'
import {validatePracticeSpec,practiceHref,parsePracticeSeed,validatePracticeQuestions,recordPracticeAnswer,practiceScore,finishPractice,resultFromPractice,parseStoredSession,savePracticeSnapshot,enqueuePracticeResult,localStudyDate,RESULT_PREFIX,SESSION_PREFIX} from '../lib/practice.ts'

const spec=validatePracticeSpec({id:'practice-fixture',discipline:'Matemática',subjectId:1,topic:'wrong name',count:3,difficulty:'basico'})
assert.equal(spec.topic,'As quatro operações e Expressões numéricas')
assert.equal(validatePracticeSpec({...spec,discipline:'Biologia'}),null)
assert.equal(validatePracticeSpec({...spec,count:99}),null)
assert.equal(validatePracticeSpec({...spec,id:'../bad'}),null)
assert.equal(parsePracticeSeed(new URLSearchParams(practiceHref({id:'practice-old',discipline:spec.discipline,topic:spec.topic}).split('?')[1]),'fallback').subjectId,1)
assert.equal(parsePracticeSeed(new URLSearchParams('disciplina=Revisões'), 'fallback').discipline,'')
const qs=[
  {prompt:'Calcule 2 + 3.',options:['3','5','6','7','8'],correct:1,explanation:'2 + 3 = 5.'},
  {prompt:'Calcule 6 × 2.',options:['8','10','11','12','13'],correct:3,explanation:'6 vezes 2 é 12.'},
  {prompt:'Calcule 9 − 4.',options:['5','4','3','2','1'],correct:0,explanation:'9 menos 4 é 5.'},
]
assert.deepEqual(validatePracticeQuestions(qs,3),qs)
assert.equal(validatePracticeQuestions([...qs.slice(0,2),qs[0]],3),null)
assert.equal(validatePracticeQuestions([{...qs[0],correct:5},...qs.slice(1)],3),null)
assert.equal(validatePracticeQuestions([{...qs[0],options:['A','A','B','C','D']},...qs.slice(1)],3),null)
console.log('✓ Validação dos assuntos, links de nova aba, quantidade e estrutura de questão')

localStorage.clear()
let session={version:1,spec,questions:qs,answers:[],finishedDate:null}
assert.equal(savePracticeSnapshot(localStorage,session,null),'saved')
assert.equal(savePracticeSnapshot(localStorage,session,null),'conflict')
assert.equal(recordPracticeAnswer(session,1,0),null)
assert.equal(finishPractice(session),null)
const original=session
session=recordPracticeAnswer(session,0,1)
assert.equal(savePracticeSnapshot(localStorage,session,original),'saved')
assert.equal(recordPracticeAnswer(session,0,2),null)
assert.deepEqual(parseStoredSession(localStorage.getItem(SESSION_PREFIX+spec.id),spec.id),session)
const beforeSecond=session
session=recordPracticeAnswer(session,1,0)
assert.equal(savePracticeSnapshot(localStorage,session,beforeSecond),'saved')
assert.deepEqual(practiceScore(session),{count:2,hits:1,errors:1,percent:50})
assert.equal(savePracticeSnapshot(localStorage,beforeSecond,original),'conflict')
const beforeFinish=session
session=finishPractice(session)
assert.equal(savePracticeSnapshot(localStorage,session,beforeFinish),'saved')
assert.equal(recordPracticeAnswer(session,2,0),null)
assert.equal(resultFromPractice(session).count,2)
assert.equal(enqueuePracticeResult(localStorage,session),'queued')
assert.equal(enqueuePracticeResult(localStorage,session),'queued')
console.log('✓ Progresso persistente, correção, retomada, finalização parcial, conflito e resultado idempotente')

// Run the existing planner's real storage and performance functions.
const html=readFileSync(new URL('../public/planejamed.html',import.meta.url),'utf8')
const scripts=[...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)].map(x=>x[1])
globalThis.window=globalThis;globalThis.self=globalThis
for(const script of scripts)new vm.Script(script)
vm.runInThisContext(scripts[0]);vm.runInThisContext(scripts[1]);vm.runInThisContext(scripts[2].slice(0,scripts[2].indexOf('/* ---------- montagem ---------- */')))
const run=source=>vm.runInThisContext('(()=>{'+source+'})()')
assert.equal(run('return deferTest('+JSON.stringify({id:spec.id,date:localStudyDate(),topic:spec.topic,discipline:spec.discipline,subjectId:spec.subjectId})+')'),true)
assert.equal(run('return syncPracticeResultsNow()'),1)
assert.equal(run('return syncPracticeResultsNow()'),0)
assert.equal(run('return getState().questions.length'),1)
assert.equal(run('return getState().pendingTests.length'),0)
assert.equal(run('return getState().subjects[1].questions'),2)
assert.equal(run('return getState().subjects[1].hits'),1)
assert.equal(run('return buildMentorContext(getState()).totals.questions'),2)
assert.equal(enqueuePracticeResult(localStorage,session),'synced')
assert.equal(run('return deferTest('+JSON.stringify({id:spec.id,date:localStudyDate(),topic:spec.topic,discipline:spec.discipline})+')'),true)
assert.equal(run('return getState().pendingTests.length'),0)
console.log('✓ Sincronização real com desempenho, contexto do Mentor, pendências e recibo sem duplicar')

// A fabricated result or altered gabarito count cannot be imported.
localStorage.setItem(RESULT_PREFIX+'bad',JSON.stringify({...resultFromPractice(session),id:'bad',hits:8}))
assert.equal(run('return syncPracticeResultsNow()'),0)
const wrong={...resultFromPractice(session),id:'wrong',hits:2}
localStorage.setItem(RESULT_PREFIX+'wrong',JSON.stringify(wrong))
localStorage.setItem(SESSION_PREFIX+'wrong',JSON.stringify({...session,spec:{...spec,id:'wrong'}}))
assert.equal(run('return syncPracticeResultsNow()'),0)
assert.equal(run('return getState().questions.length'),1)
console.log('✓ Resultados inválidos ou incompatíveis com as respostas são rejeitados')
