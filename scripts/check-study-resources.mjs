import assert from 'node:assert/strict'
import curriculum from '../public/cronograma-planejativo.json' with {type:'json'}
import official from '../lib/planejativo-links.json' with {type:'json'}
import { buildStudyResources, validateResourceSelection, validateResourceSources, resourceSources } from '../lib/study-resources.ts'

let exact=0,related=0,catalog=0
for(const subject of curriculum.subjects){
  const resources=buildStudyResources(subject.id)
  assert.ok(resources.length>=3, subject.name)
  assert.equal(new URL(resources[0].href).hostname,'app.planejativo.com')
  assert.ok(['official','related','catalog'].includes(resources[0].kind))
  for(const r of resources)assert.equal(new URL(r.href).protocol,'https:')
  if(resources[0].kind==='official'){
    exact++;assert.match(resources[0].href,/\/estudar\/\d+\/atividade\/[a-z0-9-]+$/)
    assert.equal(resources[0].href,official[subject.id])
  }else if(resources[0].kind==='related'){related++;assert.match(resources[0].description,/Tema relacionado/)}
  else {catalog++;assert.match(resources[0].description,/não localizada/)}
}
assert.equal(exact,546)
assert.equal(exact+related+catalog,curriculum.subjects.length)
console.log(`✓ ${exact} assuntos exatos, ${related} temas relacionados, ${catalog} catálogos identificados`)
const math=buildStudyResources(1,['khan','toda-materia'])
assert.equal(math[0].href,'https://app.planejativo.com/estudar/459/atividade/matematica-basica-as-quatro-operacoes-e-expressoes-numericas')
assert.equal(math[1].kind,'direct')
assert.equal(math[2].kind,'direct')
const geography=buildStudyResources(381,['youtube','brasil-escola'])
assert.equal(geography[0].href,'https://app.planejativo.com/estudar/129/atividade/geografia-orientacao-e-coordenadas-geograficas')
assert.equal(geography[1].kind,'search')
assert.match(new URL(geography[1].href).searchParams.get('search_query'),/Orientação e Coordenadas geográficas/)
assert.equal(geography[2].kind,'direct')
console.log('✓ Primeiro link oficial, complementos escolhidos na ordem da IA, buscas específicas e links verificados')
assert.deepEqual(buildStudyResources(99999),[])
assert.deepEqual(buildStudyResources(null,undefined,'Revisões'),[])
assert.equal(buildStudyResources(null,undefined,'Redação')[0].href,'https://app.planejativo.com/estudar/502/atividade/redacao-estrutura-da-redacao-para-enem')
assert.equal(buildStudyResources(568)[0].kind,'catalog')
assert.equal(buildStudyResources(491)[0].kind,'related')
assert.equal(buildStudyResources(522)[1].label,'Planejativo · Espanhol')
assert.equal(buildStudyResources(522)[0].label,'Planejativo · Inglês')
assert.equal(buildStudyResources(1,[]).length,1)
console.log('✓ Assunto inválido, revisão sem assunto, redação genérica, inglês/espanhol, modo só oficial')
assert.equal(validateResourceSelection({subjectId:1,sources:['javascript:alert(1)']}),null)
assert.equal(validateResourceSelection({subjectId:99999,sources:['youtube']}),null)
assert.equal(validateResourceSources(['khan','youtube','inep']),null)
assert.deepEqual(validateResourceSelection({subjectId:1,sources:['youtube','youtube']}),{subjectId:1,sources:['youtube']})
for(const source of resourceSources)assert.equal(buildStudyResources(2,[source]).length,2)
assert.equal(buildStudyResources(1,['javascript:alert(1)'])[1].href,math[1].href)
console.log('✓ Entrada falsificada, deduplicação e fontes permitidas')
