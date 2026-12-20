import curriculum from '../public/cronograma-planejativo.json' with { type: 'json' }
import officialLinks from './planejativo-links.json' with { type: 'json' }

export const resourceSources = ['khan','toda-materia','brasil-escola','mundo-educacao','youtube','ibge','inep','bbc-learning-english'] as const
export type ResourceSource = typeof resourceSources[number]
export type StudyResource = { label:string; description:string; href:string; kind:'official'|'related'|'catalog'|'direct'|'search' }
export type ResourceSelection = { subjectId:number; sources:ResourceSource[] }
const official = officialLinks as Record<string,string>
const catalog = 'https://app.planejativo.com/materias'
const categories:Record<string,string> = {
  'Matemática Básica':'16/matematica-basica','Matemática':'15/matematica','Biologia':'12/biologia','Física':'13/fisica','Química':'14/quimica','História':'7/historia','Geografia':'8/geografia','Filosofia':'9/filosofia','Sociologia':'10/sociologia','Português':'1/portugues','Literatura':'2/literatura','Artes e Educação Física':'3/artes','Redação':'6/redacao',
}
const sourceInfo:Record<ResourceSource,{name:string;domain:string}> = {
  khan:{name:'Khan Academy',domain:'pt.khanacademy.org'},
  'toda-materia':{name:'Toda Matéria',domain:'todamateria.com.br'},
  'brasil-escola':{name:'Brasil Escola',domain:'brasilescola.uol.com.br'},
  'mundo-educacao':{name:'Mundo Educação',domain:'mundoeducacao.uol.com.br'},
  youtube:{name:'YouTube',domain:'youtube.com'},
  ibge:{name:'IBGE Educa',domain:'educa.ibge.gov.br'},
  inep:{name:'INEP',domain:'gov.br/inep'},
  'bbc-learning-english':{name:'BBC Learning English',domain:'bbc.co.uk/learningenglish'},
}
const slug = (s:string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'')
// Estes títulos do catálogo são mais abrangentes ou parcialmente diferentes dos títulos do PDF.
const related:Record<number,{id:number;name:string;category:string}> = {
  491:{id:27,name:'Estratégias argumentativas e Interpretação de texto',category:'Português'},
  549:{id:60,name:'Política e Corrupção',category:'Redação'},
  551:{id:71,name:'Tecnologia, Internet, Mídias sociais e Fake news',category:'Redação'},
  552:{id:72,name:'Envelhecimento e Previdência social',category:'Redação'},
  553:{id:73,name:'Saúde pública e Doação de órgãos',category:'Redação'},
  555:{id:63,name:'Mobilidade urbana',category:'Redação'},
  556:{id:76,name:'Bullying e violência nas escolas',category:'Redação'},
  558:{id:66,name:'Suicídio, depressão e solidão',category:'Redação'},
  562:{id:631,name:'Lazer, Esporte e Cultura',category:'Redação'},
  565:{id:69,name:'Trabalho e realização',category:'Redação'},
  567:{id:67,name:'Sistema prisional, violência urbana, medo e criminalidade',category:'Redação'},
}
const languageLessons:Record<number,{name:string;english:number;spanish:number;exact:boolean}> = {
  522:{name:'Objetivos da Leitura e Níveis de Compreensão',english:494,spanish:498,exact:true},
  523:{name:'Vocabulário',english:495,spanish:499,exact:true},
  524:{name:'Técnicas de leitura',english:496,spanish:500,exact:true},
  527:{name:'Charges, Tirinhas e Anúncios Publicitários',english:47,spanish:54,exact:false},
  528:{name:'Charges, Tirinhas e Anúncios Publicitários',english:47,spanish:54,exact:false},
  529:{name:'Letras de Músicas',english:49,spanish:56,exact:true},
  530:{name:'Artigos científicos',english:50,spanish:57,exact:false},
}
// Links complementares individuais confirmados; os demais são buscas específicas, nunca URLs inventadas.
const verifiedComplement:Record<number,Partial<Record<ResourceSource,{href:string;description:string}>>> = {
  1:{
    khan:{href:'https://pt.khanacademy.org/math/cc-sixth-grade-math/cc-6th-arithmetic-operations/modal/a/order-of-operations-review',description:'Revisão da ordem das operações'},
    'toda-materia':{href:'https://www.todamateria.com.br/expressoes-numericas/',description:'Explicação e exemplos de expressões numéricas'},
  },
  65:{'toda-materia':{href:'https://www.todamateria.com.br/metodo-cientifico/',description:'Etapas do método científico'}},
  242:{'toda-materia':{href:'https://www.todamateria.com.br/fisica-vetores/',description:'Vetores, operações e exercícios'}},
  322:{
    'toda-materia':{href:'https://www.todamateria.com.br/o-que-e-historia/',description:'Introdução à ciência histórica'},
    'brasil-escola':{href:'https://brasilescola.uol.com.br/historia/o-tempo-cronologico-tempo-historico.htm',description:'Tempo cronológico e tempo histórico'},
  },
  435:{'toda-materia':{href:'https://www.todamateria.com.br/origem-filosofia/',description:'A origem da Filosofia'}},
  450:{'toda-materia':{href:'https://www.todamateria.com.br/surgimento-sociologia/',description:'Contexto do surgimento da Sociologia'}},
  463:{'toda-materia':{href:'https://www.todamateria.com.br/classes-de-palavras/',description:'As dez classes gramaticais'}},
  166:{'toda-materia':{href:'https://www.todamateria.com.br/modelos-atomicos/',description:'Modelos atômicos e sua evolução'}},
  381:{'brasil-escola':{href:'https://brasilescola.uol.com.br/geografia/coordenadas-geograficas.htm',description:'Coordenadas geográficas e localização'}},
}
export function getStudySubject(subjectId:unknown) {
  return typeof subjectId==='number' && Number.isInteger(subjectId) ? curriculum.subjects.find(s=>s.id===subjectId) ?? null : null
}
export function validateResourceSources(value:unknown):ResourceSource[]|null {
  if(!Array.isArray(value)||value.length>2||value.some(x=>typeof x!=='string'||!(resourceSources as readonly string[]).includes(x)))return null
  return [...new Set(value as ResourceSource[])]
}
export function defaultResourceSources(discipline:string):ResourceSource[] {
  if(['Matemática','Física','Química','Biologia'].includes(discipline))return ['khan','toda-materia']
  if(discipline==='Geografia')return ['brasil-escola','ibge']
  if(discipline==='Redação')return ['inep','toda-materia']
  if(discipline==='Língua estrangeira')return ['youtube','brasil-escola']
  return ['toda-materia','brasil-escola']
}
const lessonUrl=(id:number,category:string,name:string)=>`https://app.planejativo.com/estudar/${id}/atividade/${slug(category)}-${slug(name)}`
const catalogResource=(label:string,url:string):StudyResource=>({label,href:url,description:'Catálogo da matéria · aula específica não localizada',kind:'catalog'})
export function buildStudyResources(subjectId:unknown, choices?:unknown, fallbackDiscipline?:string):StudyResource[] {
  const subject=getStudySubject(subjectId)
  if(subjectId!=null&&!subject)return []
  if(!subject&&fallbackDiscipline!=='Redação')return []
  const discipline=subject?.discipline ?? 'Redação'
  const topic=subject?.name ?? 'Estrutura da redação para o ENEM'
  const category=subject?.unit==='Matemática Básica'?'Matemática Básica':discipline
  const result:StudyResource[]=[]
  if(discipline==='Língua estrangeira'){
    const language=subject&&languageLessons[subject.id]
    if(language){
      for(const [name,id,suffix] of [['Inglês',language.english,''],['Espanhol',language.spanish,' (E)']] as const)result.push({label:`Planejativo · ${name}`,href:lessonUrl(id,name,language.name+suffix),description:language.exact?'Aula do assunto':`Tema relacionado: ${language.name}`,kind:language.exact?'official':'related'})
    } else {
      result.push(catalogResource('Planejativo · Inglês',catalog+'/d/4/ingles'),catalogResource('Planejativo · Espanhol',catalog+'/d/5/espanhol'))
    }
  } else if(subject&&official[subject.id]){
    result.push({label:'Planejativo',href:official[subject.id],description:'Abrir assunto no cronograma',kind:'official'})
  } else if(subject&&related[subject.id]){
    const match=related[subject.id]
    result.push({label:'Planejativo',href:lessonUrl(match.id,match.category,match.name),description:`Tema relacionado: ${match.name}`,kind:'related'})
  } else if(!subject&&discipline==='Redação'){
    result.push({label:'Planejativo',href:lessonUrl(502,'Redação','Estrutura da redação para Enem'),description:'Material para o treino de redação',kind:'related'})
  } else {
    const path=categories[category]
    result.push(catalogResource('Planejativo',path?catalog+'/d/'+path:catalog))
  }
  const sources=validateResourceSources(choices) ?? defaultResourceSources(discipline)
  for(const source of sources){
    const info=sourceInfo[source]
    const direct=subject ? verifiedComplement[subject.id]?.[source] : source==='inep' ? {
      href:'https://www.gov.br/inep/pt-br/centrais-de-conteudo/acervo-linha-editorial/publicacoes-institucionais/avaliacoes-e-exames-da-educacao-basica/a-redacao-do-enem-2026-cartilha-do-a-participante',
      description:'Cartilha oficial da redação do ENEM 2026',
    } : null
    if(direct){result.push({label:info.name,...direct,kind:'direct'});continue}
    const query=`${topic} ${discipline} ENEM`
    const href=source==='youtube'?`https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`:`https://www.google.com/search?q=${encodeURIComponent('site:'+info.domain+' '+query)}`
    result.push({label:info.name,href,description:'Buscar material sobre este assunto',kind:'search'})
  }
  return result
}

export function validateResourceSelection(value:unknown):ResourceSelection|null {
  if(!value||typeof value!=='object')return null
  const input=value as {subjectId?:unknown;sources?:unknown}
  const subject=getStudySubject(input.subjectId)
  const sources=validateResourceSources(input.sources)
  return subject&&sources?.length?{subjectId:subject.id,sources}:null
}
