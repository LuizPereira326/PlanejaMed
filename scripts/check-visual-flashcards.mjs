import assert from 'node:assert/strict'
import vm from 'node:vm'
import {readFileSync} from 'node:fs'
import {parseVisualImageRequest, visualFlashcardPrompt, visualImagesAllowed, VISUAL_TEXT_LIMIT} from '../lib/visual-flashcards.ts'
const disciplines=['Matemática','Biologia']
const front={discipline:'Matemática',side:'front',text:'Qual é a primeira operação em 2 + 3 × 4?'}
const back={discipline:'Matemática',side:'back',text:'Multiplicação: 3 × 4 = 12; depois 2 + 12 = 14.'}
assert.deepEqual(parseVisualImageRequest(front,disciplines),front)
assert.deepEqual(parseVisualImageRequest(back,disciplines),back)
assert.equal(parseVisualImageRequest({...front,discipline:'Inválida'},disciplines),null)
assert.equal(parseVisualImageRequest({...front,side:'inside'},disciplines),null)
assert.equal(parseVisualImageRequest({...front,text:'x'.repeat(VISUAL_TEXT_LIMIT.front+1)},disciplines),null)
assert.equal(parseVisualImageRequest({...back,text:''},disciplines),null)
assert.ok(visualFlashcardPrompt(front).includes(front.text))
assert.ok(!visualFlashcardPrompt(front).includes(back.text))
assert.ok(visualFlashcardPrompt(back).includes(back.text))
assert.equal(visualImagesAllowed('production',undefined),false)
assert.equal(visualImagesAllowed('preview',undefined),true)
assert.equal(visualImagesAllowed('production','true'),true)
console.log('✓ Validação do modelo visual, frente sem resposta e bloqueio de produção')

// Exercita as funções reais do planejador (sem mocks de IndexedDB).
assert.equal(localStorage.length,0)
globalThis.window=globalThis;globalThis.self=globalThis
const scripts=[...readFileSync(new URL('../public/planejamed.html',import.meta.url),'utf8').matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)].map(m=>m[1])
for(const script of scripts)new vm.Script(script)
vm.runInThisContext(scripts[0]);vm.runInThisContext(scripts[1]);vm.runInThisContext(scripts[2].slice(0,scripts[2].indexOf('/* ---------- montagem ---------- */')))
const request=vm.runInThisContext("flashcardGenerationRequest({discipline:'Matemática',subjectId:1,topic:'',count:10},'visual').request")
assert.equal(request.count,1);assert.equal(request.format,'visual');assert.equal(request.subjectId,1)
const textRequest=vm.runInThisContext("flashcardGenerationRequest({discipline:'Matemática',subjectId:1,topic:'',count:10}).request")
assert.equal(textRequest.count,10);assert.equal(textRequest.format,'text')
assert.equal(vm.runInThisContext("validVisualImage('data:image/svg+xml;base64,PHN2Zz4=')"),false)
assert.equal(vm.runInThisContext("validVisualAssets({front:'data:image/png;base64,AA=='})"),false)
assert.equal(vm.runInThisContext("validVisualAssets({front:'data:image/png;base64,AA==',back:'data:image/webp;base64,AA=='})"),true)
const before=vm.runInThisContext('getState().flashcards.length')
await assert.rejects(vm.runInThisContext("importAll(JSON.stringify({app:'PlanejaMed 2026',data:{flashcards:[{id:'f1',visualAssetId:'missing'}]}}))"),/Backup incompleto/)
assert.equal(vm.runInThisContext('getState().flashcards.length'),before)
console.log('✓ Geração unitária visual, lote de texto, rejeição de imagens/backup inválidos')
console.log('Persistência IndexedDB e geração de imagens exigem teste no navegador.')
