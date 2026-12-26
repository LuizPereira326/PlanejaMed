/**
 * Exercita a lógica do planejador original, com o armazenamento nativo do Node.
 * Execute com Node 24+: node --experimental-webstorage --localstorage-file=/caminho/novo/check.db scripts/check-planner.mjs
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'
import { validateMentorContext, describeMentorContext } from '../lib/mentor-context.ts'
import { emptyHistory, upsertConversation, parseHistory } from '../lib/mentor-history.ts'

const html = readFileSync(new URL('../public/planejamed.html', import.meta.url), 'utf8')
const scripts = [...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)].map(match => match[1])
assert.equal(scripts.length, 5)
for (const script of scripts) new vm.Script(script)

if (typeof localStorage === 'undefined') {
  throw new Error('Execute com Node 24+ e --experimental-webstorage.')
}
// Isolate the planner from any other storage, including existing local progress.
if (localStorage.length !== 0) throw new Error('Use um armazenamento de teste vazio.')
globalThis.window = globalThis
globalThis.self = globalThis
vm.runInThisContext(scripts[0], { filename: 'curriculum.js' })
vm.runInThisContext(scripts[1], { filename: 'react-htm.js' })
const mount = scripts[2].indexOf('/* ---------- montagem ---------- */')
assert.ok(mount > 0)
vm.runInThisContext(scripts[2].slice(0, mount), { filename: 'planejamed-core.js' })

const curriculum = JSON.parse(readFileSync(new URL('../public/cronograma-planejativo.json', import.meta.url), 'utf8'))
assert.deepEqual(globalThis.__PM_DATA__.subjects, curriculum.subjects)
assert.equal(curriculum.subjects.length, 568)
assert.equal(curriculum.essayThemes.length, 30)
console.log('✓ Conteúdo do cronograma preservado')

vm.runInThisContext(`
  let routeTest = '';
  const goTest = route => { routeTest = route; };
  const firstTest = SUBJECTS[0];
  const secondTest = SUBJECTS[1];
  openStudyBlock({ kind: 'disciplina', subjectId: firstTest.id }, goTest);
  if (routeTest !== '/cronometro' || !getState().timer.running || getState().timer.subjectId !== firstTest.id) throw Error('O botão não iniciou a sessão.');
  if (subjState(getState(), firstTest.id).status !== 'em_andamento') throw Error('Status do assunto incorreto.');
  const originalTimer = JSON.stringify(getState().timer);
  openStudyBlock({ kind: 'disciplina', subjectId: secondTest.id }, goTest);
  if (JSON.stringify(getState().timer) !== originalTimer) throw Error('Sessão anterior sobrescrita.');
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 20);
  pauseTimer();
  const paused = JSON.stringify(getState().timer);
  openStudyBlock({ kind: 'disciplina', subjectId: secondTest.id }, goTest);
  if (getState().timer.accMs <= 0 || JSON.stringify(getState().timer) !== paused) throw Error('Sessão pausada sobrescrita.');
  discardTimer();
  openStudyBlock({ kind: 'revisao' }, goTest);
  if (routeTest !== '/revisoes') throw Error('Rota de revisão incorreta.');
  openStudyBlock({ kind: 'redacao' }, goTest);
  if (routeTest !== '/redacao') throw Error('Rota de redação incorreta.');
  openStudyBlock({ kind: 'disciplina', subjectId: null }, goTest);
  if (routeTest !== '/biblioteca') throw Error('Rota alternativa incorreta.');
  const summaryTest = getDailyStudyProgress([
    { idx: 0, done: true, skip: false },
    { idx: 1, done: false, skip: true },
    { idx: 2, done: false, skip: false },
  ]);
  if (summaryTest.percent !== 50 || summaryTest.total !== 2 || summaryTest.done !== 1 || summaryTest.nextIndex !== 2) throw Error('O percentual ou próximo bloco não corresponde à agenda.');
  const allDoneTest = getDailyStudyProgress([{ idx: 0, done: true, skip: false }]);
  if (allDoneTest.percent !== 100 || allDoneTest.nextIndex !== null) throw Error('O dia concluído não foi reconhecido.');
  const emptyDayTest = getDailyStudyProgress([]);
  if (emptyDayTest.percent !== 0 || emptyDayTest.nextIndex !== null) throw Error('O estado sem atividades não foi reconhecido.');
  const skippedDayTest = getDailyStudyProgress([{ idx: 0, done: false, skip: true }]);
  if (skippedDayTest.total !== 0 || skippedDayTest.nextIndex !== null || skippedDayTest.percent !== 0) throw Error('O dia com blocos pulados está incorreto.');
  const weeklyDays = Array.from({ length: 7 }, (_, i) => buildDay(getState(), addDays('2026-12-14', i)));
  if (weeklyDays.some(day => day.items.some(item => !item.label))) throw Error('O cronograma contém uma disciplina sem rótulo.');
  const thursday = weeklyDays[3].items.map(item => item.label);
  if (JSON.stringify(thursday) !== JSON.stringify(['Química', 'Português', 'Revisões', 'Física', 'Sociologia'])) throw Error('Prescrição de quinta-feira incorreta.');
  if (weeklyDays[3].items[3].minutes !== BLOCK_MIN.disciplina || !weeklyDays[3].items[3].subjectId) throw Error('O bloco de Física perdeu duração ou sugestão de conteúdo.');
  if (weeklyDays[5].items.length !== 5 || weeklyDays[5].items.some(item => item.kind !== 'redacao')) throw Error('Os cinco blocos de redação não foram preservados.');
  if (weeklyDays[6].items.length !== 0) throw Error('O descanso de domingo foi alterado.');
  const mathTest = SUBJECTS.find(s => s.discipline === 'Matemática');
  const entryTest = { date: 'today', discipline: mathTest.discipline, subjectId: mathTest.id, count: 20, hits: 15 };
  const mentorTest = saveMentorQuestions('test-mentor-1', [entryTest]);
  if (!mentorTest.ok || globalStats(getState()).questions !== 20 || globalStats(getState()).acc !== 75) throw Error('Registro do Mentor não atualizou métricas.');
  if (subjState(getState(), mathTest.id).questions !== 20 || loadAll().questions.length !== 1) throw Error('Registro do Mentor não foi associado e persistido.');
  if (!saveMentorQuestions('test-mentor-1', [entryTest]).ok || getState().questions.length !== 1) throw Error('O Mentor duplicou o mesmo pedido.');
  if (saveMentorQuestions('invalid-hits', [{ ...entryTest, hits: 21 }]).ok || saveMentorQuestions('invalid-date', [{ ...entryTest, date: '2026-02-30' }]).ok || saveMentorQuestions('invalid-subject', [{ ...entryTest, discipline: 'Física' }]).ok || saveMentorQuestions('invalid-future', [{ ...entryTest, date: addDays(todayISO(), 1) }]).ok) throw Error('O Mentor aceitou dados inválidos.');
  if (!saveMentorQuestions('test-mentor-2', [{ ...entryTest, subjectId: null, count: 10, hits: 0 }]).ok || discStats(getState()).Matemática.questions !== 30 || globalStats(getState()).acc !== 50) throw Error('Registro por disciplina não atualizou o aproveitamento.');
  const linkedQuestion = getState().questions.find(q => q.mentorActionId === 'test-mentor-1');
  deleteQuestion(linkedQuestion.id);
  if (globalStats(getState()).questions !== 10 || subjState(getState(), mathTest.id).questions !== 0) throw Error('Excluir registro do Mentor não ajustou métricas.');
  if (saveMentorQuestions('test-mentor-1', [entryTest]).ok || getState().questions.length !== 1) throw Error('Tentativa antiga recriou registro excluído.');
  const sampleCards = [{ front: 'Quanto é 2 + 2?', back: '4' }, { front: 'Quanto é 3 + 3?', back: '6' }, { front: 'Quanto é 4 + 4?', back: '8' }];
  const emptyDiscSelector = DiscSelect({ value: '', onChange: () => {} });
  if (emptyDiscSelector.props.value !== '' || emptyDiscSelector.props.children[0].props.value !== '' || !emptyDiscSelector.props.children[0].props.disabled) throw Error('Seleção inicial de disciplina exibe um valor inexistente.');
  const allDiscSelector = DiscSelect({ value: '', allowAll: true, onChange: () => {} });
  if (allDiscSelector.props.children[0].props.disabled) throw Error('Filtro de todas as disciplinas deixou de funcionar.');
  const generationBase = { discipline: mathTest.discipline, subjectId: String(mathTest.id), topic: '  ', count: 1 };
  const singleCardRequest = flashcardGenerationRequest(generationBase).request;
  if (!singleCardRequest || singleCardRequest.count !== 1 || singleCardRequest.subjectId !== mathTest.id || singleCardRequest.topic !== '') throw Error('Geração de um cartão por assunto falhou.');
  if (!flashcardGenerationRequest({ ...generationBase, subjectId: '', topic: 'Expressões numéricas', count: 5 }).request) throw Error('Geração por tema sem assunto falhou.');
  if (![ { ...generationBase, discipline: '' }, { ...generationBase, discipline: 'Física' }, { ...generationBase, subjectId: '' }, { ...generationBase, count: 2 } ].every(request => flashcardGenerationRequest(request).error)) throw Error('Validação de geração aceitou um pedido inválido.');
  if (!addCards(sampleCards, mathTest.discipline, mathTest.id) || loadAll().flashcards.length !== 3 || new Set(getState().flashcards.map(c => c.id)).size !== 3) throw Error('Lote de flashcards não foi salvo corretamente.');
  if (addCards([{ front: '', back: 'resposta' }], mathTest.discipline, mathTest.id) || addCards(sampleCards, 'Física', mathTest.id)) throw Error('Lote inválido foi salvo.');
  if (!addCard('Teste manual', 'Resposta manual', mathTest.discipline, mathTest.id) || getState().flashcards.length !== 4) throw Error('Modo manual não foi preservado.');
  const reviewedCard = getState().flashcards[0];
  reviewCard(reviewedCard.id, true);
  if (getState().flashcards[0].box !== 2 || getState().flashcards[0].nextReview !== addDays(todayISO(), 2)) throw Error('A revisão Leitner deixou de funcionar.');
  const fridayTest = '2026-12-18';
  const blockTest = buildDay(getState(), fridayTest).items[0];
  togglePlanSkip(fridayTest, blockTest.idx);
  if (!buildDay(getState(), fridayTest).items[0].skip) throw Error('Bloco não pulado.');
  togglePlanSkip(fridayTest, blockTest.idx);
  if (buildDay(getState(), fridayTest).items[0].skip) throw Error('Bloco não restaurado.');
  togglePlanDone(fridayTest, blockTest.idx);
  if (!buildDay(getState(), fridayTest).items[0].done) throw Error('Bloco não concluído.');
  togglePlanDone(fridayTest, blockTest.idx);
  if (buildDay(getState(), fridayTest).items[0].done) throw Error('Conclusão não desfeita.');
  completeSubject(firstTest.id);
  if (Object.values(getState().reviews).filter(r => r.subjectId === firstTest.id).length !== getState().settings.intervals.length) throw Error('Revisões não programadas.');
  if (loadAll().subjects[firstTest.id].status !== 'concluido') throw Error('Progresso não persistiu.');
  const contextTest = buildMentorContext(getState());
  if (contextTest.date !== todayISO() || contextTest.week.length !== 7 || !contextTest.week.some(d => d.date === todayISO())) throw Error('Contexto não contém o cronograma da semana.');
  if (contextTest.totals.questions !== 10 || contextTest.totals.hits !== 0 || contextTest.totals.accuracy !== 0) throw Error('Contexto não contém o desempenho real.');
  if (contextTest.subjects.find(s => s.id === firstTest.id)?.status !== 'concluido' || contextTest.flashcards.total !== 4 || contextTest.reviews.upcoming < 1) throw Error('Contexto perdeu progresso, flashcards ou revisões.');
  if (JSON.stringify(contextTest).includes('Teste manual')) throw Error('Contexto vazou texto de flashcard.');
  globalThis.__mentorContextTest = contextTest;

`, { filename: 'planner-checks.js' })
console.log('✓ Mentor: validação, resultados, persistência, deduplicação, registro por disciplina e exclusão')
console.log('✓ Flashcards: salvamento em lote, IDs únicos, modo manual e revisão Leitner')
console.log('✓ Cronograma semanal: rótulos, Física, cinco redações e descanso preservados')
console.log('✓ Início, proteção da sessão, rotas, pular/restaurar, concluir/desfazer, revisões, progresso diário, próximo bloco e persistência')

const realContext = validateMentorContext(globalThis.__mentorContextTest, curriculum.subjects, curriculum.disciplines.map(d=>d.name));
assert.ok(describeMentorContext(realContext,curriculum.subjects).includes('Dados reais do painel'));
assert.throws(()=>validateMentorContext({...realContext,totals:{...realContext.totals,hits:100}},curriculum.subjects,curriculum.disciplines.map(d=>d.name)));
assert.throws(()=>validateMentorContext({...realContext,week:[]},curriculum.subjects,curriculum.disciplines.map(d=>d.name)));
const msg1=[{id:'m1',role:'user',parts:[{type:'text',text:'Como começamos hoje?'}]}];
const msg2=[{id:'m2',role:'user',parts:[{type:'text',text:'Revisões de química'}]}];
let history=upsertConversation(emptyHistory(),'c1',msg1,10);
history=upsertConversation(history,'c2',msg2,20);
history=upsertConversation(history,'c1',[...msg1,{id:'m3',role:'assistant',parts:[{type:'text',text:'Vamos retomar matemática.'}]}],30);
const roundtrip=parseHistory(JSON.stringify(history));
assert.equal(roundtrip.conversations.length,2);
assert.equal(roundtrip.activeId,'c1');
assert.equal(roundtrip.conversations[0].messages.length,2);
assert.equal(roundtrip.conversations[1].title,'Revisões de química');
assert.equal(upsertConversation(roundtrip,'c1',roundtrip.conversations[0].messages),roundtrip);
console.log('✓ Contexto real: plano, status, questões, revisões e flashcards; validação e histórico persistente de conversas');

// Run the production lesson state machine with deterministic timestamps, not simulated browser UI.
vm.runInThisContext(`
  const lessonDay = todayISO();
  const lessonNow = new Date(lessonDay+'T08:00:00').getTime();
  const lessonBlock = buildDay(getState(), lessonDay).items.find(b=>b.kind==='disciplina' && b.subjectId && !b.done && !b.skip);
  // On a rest day, use a deterministic weekday.
  const guidedDate = lessonBlock ? lessonDay : '2026-12-18';
  const guidedStart = new Date(guidedDate+'T08:00:00').getTime();
  const guidedBlock = buildDay(getState(),guidedDate).items.find(b=>b.kind==='disciplina' && b.subjectId && !b.done && !b.skip);
  const guidedRef = {action:'start',date:guidedDate,index:guidedBlock.idx,subjectId:guidedBlock.subjectId};
  if (mentorLessonCommand({...guidedRef,subjectId:999999},guidedStart).ok) throw Error('Card inválido aceito.');
  if (!mentorLessonCommand(guidedRef,guidedStart).ok) throw Error('Aula guiada não iniciou.');
  const lessonId = lessonSnapshot().id;
  if (mentorLessonCommand(guidedRef,guidedStart).ok || startTimer(secondTest.id,'Outra sessão')) throw Error('Aula guiada sobrescrita.');
  for(let step=1;step<=30;step++) advanceMentorLesson(guidedStart+step*1000);
  pauseMentorLesson(guidedStart+30000);
  if (lessonSnapshot().elapsedSeconds!==30 || lessonSnapshot().status!=='paused' || loadAll().timer.accMs!==30000) throw Error('Pausa ou persistência incorreta.');
  const nextDay = guidedStart+86400000;
  state=loadAll();
  if (!mentorLessonCommand({action:'resume',id:lessonId},nextDay).ok) throw Error('Não retomou dia seguinte.');
  advanceMentorLesson(nextDay+3600000);
  if (lessonSnapshot().elapsedSeconds!==30 || lessonSnapshot().status!=='paused') throw Error('Tempo de suspensão contado.');
  if (!mentorLessonCommand({action:'resume',id:lessonId},nextDay+3600000).ok) throw Error('Não retomou após suspensão.');
  const duration=guidedBlock.minutes*60;
  for(let step=1;step<=duration-30;step++) advanceMentorLesson(nextDay+3600000+step*1000);
  if (lessonSnapshot().elapsedSeconds!==duration || lessonSnapshot().status!=='checkpoint' || buildDay(getState(),guidedDate).items[guidedBlock.idx].done) throw Error('Checkpoint não pausou exatamente ou concluiu sem confirmação.');
  if (mentorLessonCommand({action:'resume',id:lessonId},nextDay+7200000).ok) throw Error('Retomada burlou checkpoint.');
  const extendStart=nextDay+7200000;
  if (!mentorLessonCommand({action:'extend',id:lessonId},extendStart).ok || lessonSnapshot().targetSeconds!==duration+900) throw Error('Extensão incorreta.');
  for(let step=1;step<=900;step++) advanceMentorLesson(extendStart+step*1000);
  if(lessonSnapshot().status!=='checkpoint' || lessonSnapshot().elapsedSeconds!==duration+900) throw Error('Segundo checkpoint incorreto.');
  globalThis.__guidedContext = buildMentorContext(getState());
  if (mentorLessonCommand({action:'finish',id:'wrong'},extendStart+900000).ok) throw Error('ID de aula errado aceito.');
  const beforeCount=getState().sessions.length;
  const beforeSeconds=subjState(getState(),guidedBlock.subjectId).seconds;
  if (!mentorLessonCommand({action:'finish',id:lessonId},extendStart+900000).ok || lessonSnapshot()!==null) throw Error('Conclusão não encerrou cronômetro.');
  if (!buildDay(getState(),guidedDate).items[guidedBlock.idx].done || subjState(getState(),guidedBlock.subjectId).status!=='concluido') throw Error('Progresso não refletiu conclusão.');
  if (getState().sessions.length!==beforeCount+2 || subjState(getState(),guidedBlock.subjectId).seconds!==beforeSeconds+duration+900) throw Error('Tempo real entre dias incorreto.');
  if (!mentorLessonCommand({action:'finish',id:lessonId},extendStart+900001).ok || getState().sessions.length!==beforeCount+2) throw Error('Conclusão duplicada.');
  if (loadAll().timer.lesson || !loadAll().meta.finishedLessons.includes(lessonId)) throw Error('Conclusão não persistiu.');
  if (mentorLessonCommand(guidedRef, guidedStart).ok) throw Error('Card concluído iniciado novamente.');
  const rev=buildDay(getState(),guidedDate).items.find(b=>b.kind==='revisao' && !b.done && !b.skip);
  if (rev) {
    const revisionRef={action:'start',date:guidedDate,index:rev.idx,subjectId:null};
    if (!mentorLessonCommand(revisionRef,guidedStart).ok || lessonSnapshot().targetSeconds!==rev.minutes*60) throw Error('Duração real de revisão não usada.');
    const revId=lessonSnapshot().id;
    if (!mentorLessonCommand({action:'discard',id:revId},guidedStart).ok || lessonSnapshot()) throw Error('Descarte não liberou sessão.');
  }
`, {filename:'lesson-checks.js'})
console.log('✓ Aulas guiadas: início seguro, pausa, persistência, retomada entre dias, suspensão, checkpoint, extensão de 15 min, conclusão, registro por dia e deduplicação')

const validatedGuidedContext=validateMentorContext(globalThis.__guidedContext,curriculum.subjects,curriculum.disciplines.map(d=>d.name));
assert.equal(validatedGuidedContext.lesson?.status,'checkpoint');
assert.equal(validatedGuidedContext.lesson?.elapsedSeconds,validatedGuidedContext.lesson?.targetSeconds);
const {selectStudyCards,reportsLessonCompletion}=await import('../lib/mentor-lessons.ts')
const cardDay=realContext.week.find(d=>d.date===realContext.date)
const selectable=cardDay.blocks.filter(b=>!b.skip&&!b.done&&(b.kind!=='disciplina'||b.subjectId!==null))
if(selectable.length) {
  assert.equal(selectStudyCards(realContext,[selectable[0].index]).length,1)
  assert.equal(selectStudyCards(realContext,selectable.map(b=>b.index)).length,selectable.length)
  assert.equal(selectStudyCards(realContext,[selectable[0].index])[0].minutes,selectable[0].minutes)
  assert.equal(selectStudyCards(realContext,[selectable[0].index,selectable[0].index]).length,1)
}
assert.deepEqual(selectStudyCards(realContext,[999]),[])
assert.deepEqual(selectStudyCards(null,[0]),[])
assert.ok(reportsLessonCompletion('Terminei de estudar Matemática.'))
assert.ok(reportsLessonCompletion('Sim, concluí.'))
assert.equal(reportsLessonCompletion('Ainda não terminei.'),false)
assert.equal(reportsLessonCompletion('E se eu terminei?'),false)
assert.equal(reportsLessonCompletion('Vou estudar'),false)
console.log('✓ Seleção de cards por bloco real (um, vários, nenhum) e confirmação textual explícita')

const {appendLessonFollowUp}=await import('../lib/mentor-history.ts')
const {studyTime}=await import('../lib/mentor-context.ts')
const completedLesson=validatedGuidedContext.lesson
const afterLesson=appendLessonFollowUp([],completedLesson,true)
assert.equal(afterLesson.length,1)
assert.ok(afterLesson[0].parts[0].text.includes(completedLesson.subject||completedLesson.discipline))
assert.deepEqual(appendLessonFollowUp([],completedLesson,false),[])
const restored=parseHistory(JSON.stringify(upsertConversation(emptyHistory(),'test',afterLesson)))
assert.equal(appendLessonFollowUp(restored.conversations[0].messages,completedLesson,true).length,1)
assert.equal(studyTime(480),'08:00')
assert.equal(studyTime(540),'09:00')
assert.equal(studyTime(1445),'00:05 (dia seguinte)')
assert.match(describeMentorContext(realContext,curriculum.subjects),/"start":"\d\d:\d\d/)
console.log('✓ Balão após conclusão, falha, histórico, deduplicação e horários')

const {pendingTestFrom}=await import('../lib/mentor-history.ts')
const pending=pendingTestFrom(restored.conversations[0].messages[0])
assert.equal(pending.id,completedLesson.id)
assert.equal(pending.date,completedLesson.date)
assert.equal(pendingTestFrom({id:'old'}),null)
assert.equal(deferTest(null),false)
assert.equal(deferTest(pending),true)
assert.equal(deferTest(pending),true)
assert.deepEqual(loadAll().pendingTests,[pending])
assert.equal(storePendingTests([]),true)
assert.deepEqual(loadAll().pendingTests,[])
console.log('✓ Testes pendentes preservam o assunto e a data, sem duplicação')

// Carrega o componente real sem iniciar o monitor de abas no Node.
const focusSource = readFileSync(new URL('../public/study-focus.js', import.meta.url), 'utf8')
const reportStart = focusSource.indexOf('function FocusReport(')
assert.ok(reportStart >= 0)
vm.runInThisContext(focusSource.slice(reportStart), {filename:'study-focus.js'})

vm.runInThisContext(`
  const blankQuestions = JSON.stringify(renderQuestions(defaults(), navigate));
  if (!blankQuestions.includes('Seu primeiro resultado') || blankQuestions.includes('question-chart-grid')) throw Error('Página inicial de questões incorreta');
  const practice = {id:'practice',date:todayISO(),topic:mathTest.name,discipline:mathTest.discipline};
  if(!deferTest(practice)) throw Error('Teste não salvo');
  const pendingRows = JSON.stringify(PendingTests({tests:loadAll().pendingTests}));
  if(!pendingRows.includes('Iniciar teste') || !pendingRows.includes(mathTest.name)) throw Error('Lista de testes incompleta');
  if (!saveMentorQuestions('test-mentor-chart',[entryTest]).ok) throw Error('Resultado não registrado');
  const renderedQuestions = JSON.stringify(renderQuestions(loadAll(),navigate));
  for (const label of ['Questões por dia','Aproveitamento por disciplina','Últimos registros']) {
    if(!renderedQuestions.includes(label)) throw Error('Falta '+label);
  }
`,{filename:'questions-view.js'})
console.log('✓ Componentes de questões sem dados, com pendências e com resultados')

vm.runInThisContext(`
  const emptyQuestions = getQuestionPerformance(defaults());
  if(emptyQuestions.tot.c!==0 || emptyQuestions.acc!==null || emptyQuestions.days14.length!==14 || emptyQuestions.total14!==0 || emptyQuestions.accBars.length || emptyQuestions.logs.length) throw Error('Estado vazio incorreto.');
  const beforeQuestions = getQuestionPerformance(getState());
  const historyTestDay = addDays(todayISO(),-8);
  const newQuestionsRecord = {date:historyTestDay,discipline:mathTest.discipline,subjectId:mathTest.id,count:18,hits:12};
  if(!saveMentorQuestions('question-layout-test',[newQuestionsRecord]).ok) throw Error('Falha ao registrar resultado real para o teste.');
  const afterQuestions=getQuestionPerformance(getState());
  if(afterQuestions.tot.c!==beforeQuestions.tot.c+18 || afterQuestions.tot.h!==beforeQuestions.tot.h+12 || afterQuestions.total14!==beforeQuestions.total14+18 || afterQuestions.weekQ!==beforeQuestions.weekQ) throw Error('Período, acertos ou total incorreto.');
  if(afterQuestions.days14.find(d=>d.date===historyTestDay)?.value!==(beforeQuestions.days14.find(d=>d.date===historyTestDay)?.value||0)+18 || afterQuestions.accBars.find(d=>d.label===mathTest.discipline)?.count!==beforeQuestions.accBars.find(d=>d.label===mathTest.discipline)?.count+18) throw Error('Gráficos incoerentes com o registro.');
  const chartNode = QuestionVolumeChart({ data: afterQuestions.days14 });
  if (chartNode.props['aria-label'] !== 'Gráfico de questões por dia') throw Error('Rótulo de acessibilidade do gráfico ausente.');
  const addedQuestion = getState().questions.find(q=>q.mentorActionId==='question-layout-test');
  deleteQuestion(addedQuestion.id);
  const restoredQuestions = getQuestionPerformance(getState());
  if (JSON.stringify(restoredQuestions)!==JSON.stringify(beforeQuestions)) throw Error('Exclusão não atualizou o painel.');
`, {filename:'questions-performance-checks.js'})
console.log('✓ Questões e Desempenho: estado vazio, períodos, acertos, gráficos, histórico, persistência e atualização após exclusão')
