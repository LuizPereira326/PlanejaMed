'use client'

import { ArrowUpRight, BookOpen, Search } from 'lucide-react'
import { buildStudyResources, getStudySubject, type ResourceSelection } from '@/lib/study-resources'

export function StudyResourceLinks({subjectId,discipline,sources,officialOnly=false}:{subjectId:number|null;discipline?:string;sources?:unknown;officialOnly?:boolean}) {
  const materials=buildStudyResources(subjectId,officialOnly?[]:sources,discipline)
  if(!materials.length)return null
  return <div className="study-resource-list" aria-label="Materiais para estudar">
    {!officialOnly&&<span className="study-resource-heading">Onde estudar</span>}
    {materials.map((material)=>{
      const first=material.kind==='official'||material.kind==='related'||material.kind==='catalog'
      const Icon=material.kind==='search'?Search:BookOpen
      return <a key={material.href} className={`study-resource-link ${first?'study-resource-official':''}`} href={material.href} target="_blank" rel="noopener noreferrer">
        <Icon size={15} aria-hidden="true"/>
        <span><strong>{material.label}</strong><small>{material.description}</small></span>
        <ArrowUpRight size={15} className="study-resource-arrow" aria-hidden="true"/>
        <span className="study-resource-sr"> (abre em nova aba)</span>
      </a>
    })}
  </div>
}
export function StudyResourcesCard({selection}:{selection:ResourceSelection}){
  const subject=getStudySubject(selection.subjectId)
  if(!subject)return null
  return <section className="mentor-study-card mentor-resources-card" aria-label={`Materiais de ${subject.name}`}>
    <div className="study-card-identity"><span className="study-card-icon"><BookOpen size={18} aria-hidden="true"/></span>{subject.discipline}</div>
    <h3>{subject.name}</h3>
    {subject.unit&&<p>{subject.unit}</p>}
    <StudyResourceLinks subjectId={subject.id} sources={selection.sources}/>
  </section>
}
