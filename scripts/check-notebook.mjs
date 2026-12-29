// node --experimental-webstorage --localstorage-file=/caminho/novo/notebook.db scripts/check-notebook.mjs
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'
import { snapshot, validateSnapshot } from '../lib/study-cache.ts'

assert.equal(localStorage.length, 0, 'Use armazenamento de teste vazio')
const source = readFileSync(new URL('../public/planejamed.html', import.meta.url), 'utf8')
const scripts = [...source.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)].map(m => m[1])
globalThis.window = globalThis
globalThis.self = globalThis
vm.runInThisContext(scripts[0])
vm.runInThisContext(scripts[1])
vm.runInThisContext(scripts[2].split('/* ---------- montagem ---------- */')[0])
const {
  getState, loadAll, saveNotebookEntry, saveSubjectNote, deleteNote, updateSubject,
  penPath, inkBottom, notebookFont, buildMentorContext, importAll, SUBJECTS,
  noteFromDelta, noteToDelta, validNoteMarks, addStroke, removeStrokes,
} = vm.runInThisContext(`({
  getState, loadAll, saveNotebookEntry, saveSubjectNote, deleteNote, updateSubject,
  penPath, inkBottom, notebookFont, buildMentorContext, importAll, SUBJECTS,
  noteFromDelta, noteToDelta, validNoteMarks, addStroke, removeStrokes,
})`)

const ink = { width: 421, strokes: [[40, 10], [52.5, 35, 60, 64.5, 72, 51]] }
assert.equal(notebookFont('Revisão', null), 'playwrite-br')
assert.equal(notebookFont('', ink), 'playwrite-br')
assert.equal(notebookFont('Revisão', ink), 'system')
assert.equal(notebookFont('Revisão', { ...ink, font: 'playwrite-br' }), 'playwrite-br')
const rich = noteFromDelta({ ops: [
  { insert: '📝 ' },
  { insert: 'Energia', attributes: { bold: true, color: 'red', background: 'yellow' } },
  { insert: '\n', attributes: { align: 'center' } },
  { insert: 'Revisão', attributes: { underline: true, size: 'large', font: 'serif' } },
  { insert: '\n', attributes: { list: 'checked' } },
] })
assert.equal(rich.body, '📝 Energia\nRevisão')
assert.equal(rich.marks[0].at, 3)
assert.deepEqual(noteFromDelta(noteToDelta(rich.body, rich.marks)), rich)
assert.deepEqual(noteFromDelta(noteToDelta('Água\n\n')), { body: 'Água\n\n', marks: null })
assert.equal(noteFromDelta({ ops: [{ insert: 'oi\n', attributes: { link: 'exemplo' } }] }).marks, null)
const pen = { color: 'green', weight: 4 }
const annotated = addStroke({ body: rich.body, ink }, ink.width, [90, 50, 150, 50], pen)
assert.equal(annotated.font, 'system')
assert.equal(annotated.pens[0].color, 'blue')
assert.deepEqual(removeStrokes(annotated, new Set([0, 1])).pens, [pen])
assert.equal(removeStrokes(annotated, new Set([0, 1, 2])), null)
assert.equal(ink.strokes.length, 2)
const subjectId = SUBJECTS[0].id
const original = { title: 'Fórmulas', discipline: SUBJECTS[0].discipline, subjectId, body: '  \n' }
assert.ok(saveNotebookEntry(original))
assert.equal(loadAll().notes.length, 0)
assert.equal(penPath(ink.strokes[0]), 'M40 10l.01 0')
assert.equal(penPath(ink.strokes[1]), 'M52.5 35Q60 64.5 66 57.75L72 51')
assert.equal(inkBottom(ink), 64.5)
assert.equal(saveNotebookEntry({ ...original, body: '', ink }), undefined)
const saved = loadAll().notes[0]
assert.deepEqual(saved.ink, ink)
assert.equal(saved.body, '')
assert.equal(saveNotebookEntry({ title: ' ', body: '\n  texto privado\n', ink }, saved.id), undefined)
const [edited] = loadAll().notes
assert.equal(edited.title, 'Anotação sem título')
assert.equal(edited.discipline, original.discipline)
assert.equal(edited.subjectId, subjectId)
assert.equal(edited.body, '\n  texto privado\n')
assert.deepEqual(edited.ink, ink)
assert.ok(saveNotebookEntry({ ...original, body: 'Outra' }, 'inexistente'))
assert.equal(loadAll().notes.length, 1)
console.log('✓ Folha vazia, texto com quebras preservadas, escrita à mão e edição sem duplicar')

updateSubject(subjectId, { questions: 10, hits: 8, seconds: 720 })
assert.equal(saveSubjectNote(subjectId, { body: 'texto privado', ink }), undefined)
const state = loadAll()
assert.equal(state.subjects[subjectId].seconds, 720)
assert.equal(state.subjects[subjectId].hits, 8)
assert.deepEqual(state.subjects[subjectId].noteInk, ink)
const context = JSON.stringify(buildMentorContext(getState()))
assert.doesNotMatch(context, /texto privado|noteInk|strokes/)
const copy = snapshot(localStorage, '')
validateSnapshot(copy)
assert.deepEqual(JSON.parse(copy['planejamed.notes'])[0].ink, ink)
assert.deepEqual(JSON.parse(copy['planejamed.subjects'])[subjectId].noteInk, ink)
console.log('✓ Progresso do assunto preservado, dados no cache e conteúdo privado fora do Mentor')

const restore = data => importAll(JSON.stringify({ app: 'PlanejaMed 2026', schema: 1, data }))
const legacy = { ...saved, body: 'Texto antigo' }
delete legacy.ink
await restore({ notes: [legacy] })
assert.equal(saveNotebookEntry({ ...legacy, body: 'Texto atualizado' }, legacy.id), undefined)
assert.equal(loadAll().notes[0].body, 'Texto atualizado')
await restore({ notes: state.notes, subjects: state.subjects })
assert.deepEqual(loadAll().notes, state.notes)
const invalid = { width: 320, strokes: [[10, 12, 20]] }
await assert.rejects(restore({ notes: [{ ...edited, ink: invalid }] }), /manuscrita inválida/)
await assert.rejects(restore({ subjects: { [subjectId]: { noteInk: invalid } } }), /manuscrita inválida/)
assert.deepEqual(loadAll().notes, state.notes)
assert.deepEqual(loadAll().subjects, state.subjects)
assert.equal(saveSubjectNote(subjectId, { body: '' }), undefined)
assert.equal(loadAll().subjects[subjectId].noteInk, null)
deleteNote(saved.id)
assert.equal(loadAll().notes.length, 0)
console.log('✓ Compatibilidade com texto antigo, restauração do backup, limpeza e exclusão')

const draft = { ...original, ...rich, ink: annotated }
assert.equal(saveNotebookEntry(draft), undefined)
assert.equal(saveSubjectNote(subjectId, draft), undefined)
const formatted = loadAll()
const backup = snapshot(localStorage, '')
validateSnapshot(backup)
assert.deepEqual(JSON.parse(backup['planejamed.notes'])[0].marks, rich.marks)
assert.deepEqual(JSON.parse(backup['planejamed.subjects'])[subjectId].noteMarks, rich.marks)
assert.doesNotMatch(JSON.stringify(buildMentorContext(getState())), /noteMarks|📝 Energia/)
assert.equal(saveNotebookEntry({ ...draft, marks: null }, formatted.notes[0].id), undefined)
assert.equal(loadAll().notes[0].marks, null)
await restore({ notes: formatted.notes, subjects: formatted.subjects })
assert.deepEqual(loadAll().notes, formatted.notes)
assert.deepEqual(loadAll().subjects[subjectId].noteMarks, rich.marks)
for (const marks of [[null], [{ at: 0, length: 55, attrs: { bold: true } }],
  [{ at: 0, length: 2, attrs: { color: 'invalid' } }], [rich.marks[0], rich.marks[0]]]) {
  assert.equal(validNoteMarks(draft.body, marks), false)
  await assert.rejects(restore({ notes: [{ ...draft, marks }] }), /formatação de texto inválida/)
  await assert.rejects(restore({ subjects: { [subjectId]: { note: rich.body, noteMarks: marks } } }), /formatação de texto inválida/)
}
await assert.rejects(restore({ notes: [{ ...draft, ink: { ...ink, pens: [pen] } }] }), /manuscrita inválida/)
assert.deepEqual(loadAll().notes, formatted.notes)
console.log('✓ Formatação, listas, canetas, borracha, cache e validação dos dados do caderno')
