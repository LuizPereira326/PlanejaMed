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
