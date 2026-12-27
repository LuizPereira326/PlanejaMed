import './check-visual-flashcards.mjs'
import assert from 'node:assert/strict'
import vm from 'node:vm'

const run = code => vm.runInThisContext(code)
const titles = run(`DISC.flatMap(d => {
  const classify = buildSubjectClassifier(d, [])
  return SUBJECTS.filter(s => s.discipline === d).map(s => ({
    expected: s.id, actual: classify({front:s.name, back:''}), discipline:d, name:s.name,
  }))
})`)
assert.ok(titles.every(t => t.actual === t.expected || t.actual === null))
console.log('Títulos reconhecidos sem exemplos:', titles.filter(t => t.actual === t.expected).length, '/', titles.length)

const math = 'Matemática'
const bio = 'Biologia'
const add = run('addCard')
const cards = run('() => getState().flashcards')
const settle = () => new Promise(resolve => setTimeout(resolve, 20))
assert.ok(add('O que é + na matemática?', 'Adição', math, null))
assert.ok(add('Qual é o papel do denominador?', 'Indica as partes iguais da fração.', math, null))
assert.ok(add('O que é mitose?', 'Divisão celular', bio, null))
assert.ok(add('Mitose ou meiose?', 'Compare as duas.', bio, null))
assert.ok(add('Explique a mitose', 'Resposta', math, null))
assert.ok(add('Qual é a fórmula de Bhaskara?', 'Teste de prioridade', math, 1))
assert.ok(add('Fotossíntese', 'Teste de exclusão', bio, null))
run('deleteCard(getState().flashcards.at(-1).id)')
run('reviewCard(getState().flashcards[0].id, true)')
await settle()
assert.deepEqual(cards().map(c => c.subjectId), [1,2,85,null,null,1])
assert.equal(cards()[0].box, 2)
assert.ok(run("addCards([{front:'Pitágoras',back:'Hipotenusa'}, {front:'Como calcular 30%?',back:'Percentual'}], 'Matemática', null)"))
await settle()
assert.deepEqual(cards().slice(-2).map(c => c.subjectId), [36,15])
assert.deepEqual(run("JSON.parse(localStorage.getItem(LS_PREFIX+'flashcards'))"), cards())
console.log('✓ Assuntos, ambiguidade, disciplina, prioridade manual, exclusão, revisão, lote e persistência')

const infer = run('inferFlashcardFields')
const blank = {front:'',back:'',discipline:'',subjectId:''}
const examples = []
const inferred = infer({...blank,front:'O que é mitose?'},examples)
assert.equal(inferred.discipline, bio)
assert.equal(inferred.subjectId,85)
assert.equal(inferred.autoSubject,true)
assert.equal(infer({...inferred,front:'Qual a fórmula de Bhaskara?'},examples).subjectId,10)
assert.equal(infer({...inferred,front:''},examples).discipline,'')
assert.equal(infer({...blank,topic:'Leis de Newton'},examples).subjectId,251)
assert.equal(infer({...blank,back:'Fotossíntese'},examples).subjectId,80)
assert.equal(infer({...blank,front:'Guerra Fria'},examples).subjectId,'')
const chosen = {...blank,discipline:math,front:'Mitose'}
assert.equal(infer(chosen,examples),chosen)
assert.equal(infer({...chosen,subjectId:1},examples).subjectId,1)
console.log('✓ Sugestão de disciplina e assunto, edição, campos vazios, ambiguidade e escolha manual')

for (const discipline of ['', 'Matemática', 'Química']) {
  for (const topic of ['quero gerar imagens do experimento de lavousier', 'Experimento de Lavoisier', 'Lei da conservação das massas', 'Lei de Proust']) {
    const result = infer({discipline,subjectId:'',topic},examples)
    assert.equal(result.discipline,'Química')
    assert.equal(result.subjectId,193)
  }
}
assert.equal(infer({...blank,topic:'quero gerar imagens'},examples).subjectId,'')
assert.equal(infer({...blank,topic:'experimento de Rutherfrd'},examples).subjectId,166)
assert.equal(infer({...blank,topic:'fotossintese'},examples).subjectId,80)
assert.equal(infer({...blank,topic:'Lavoisier',discipline:math,pinnedDiscipline:math},examples).discipline,math)
assert.equal(infer({...blank,topic:'Lavoisier',discipline:math,subjectId:10},examples).subjectId,10)
console.log('✓ Pedidos de imagem, grafia aproximada, disciplina prévia e correção manual')

const queryFor = run('flashcardQuery')
const decode = run('decodeSuggestion')
const gravity = {...blank,topic:'quero gerar flashcard do efeito da gravidade na terra'}
const query = queryFor(gravity,examples)
assert.ok(query.ids.includes(266) && query.ids.length <= 6)
assert.equal(decode({subjectId:266},query,examples).discipline,'Física')
assert.equal(decode({discipline:'Física',term:'Lei da Gravitação Universal'},{scope:'',ids:[]},examples).id,266)
assert.equal(decode({subjectId:null},query,examples),null)
assert.throws(() => decode({subjectId:9999},query,examples))
assert.equal(queryFor({...gravity,subjectId:1},examples),null)
assert.equal(queryFor({...blank,topic:'quero gerar imagens'},examples),null)
assert.equal(queryFor({...gravity,pinnedDiscipline:math},examples).ids.includes(266),false)
assert.ok(queryFor({...blank,front:'a'.repeat(900),back:'b'.repeat(900)},examples).text.length <= 320)
run('suggestionCache').set(JSON.stringify(query),run('SUBJECT_BY_ID[266]'))
assert.equal((await run('suggestFlashcard')(gravity,examples,new AbortController())).subjectId,266)
console.log('✓ Gravidade, busca sem candidatos, limite de texto, cache e validação de IDs')
assert.equal(infer({...blank,topic:'como as plantas produzem seu próprio alimento usando luz solar?'},examples).subjectId,80)
