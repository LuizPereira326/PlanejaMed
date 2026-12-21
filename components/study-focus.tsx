'use client'
import { useState, useEffect, type RefObject } from 'react'

type Focus = {label:string, alert:string, changes:number, running:boolean}
export function StudyFocus({frame}:{frame:RefObject<HTMLIFrameElement|null>}) {
  const [focus,setFocus] = useState<Focus|null>(null)
  const [expanded,setExpanded] = useState(false)
  useEffect(()=>{
    function receive(e:MessageEvent){
      if(e.origin!==location.origin || e.source!==frame.current?.contentWindow || e.data?.type!=='planejamed:focus') return
      setFocus(e.data.value)
      if(!e.data.value?.running) setExpanded(false)
    }
    window.addEventListener('message',receive)
    return ()=>window.removeEventListener('message',receive)
  },[frame])
  function act(action:string){
    frame.current?.contentWindow?.postMessage({type:'planejamed:focus-action',action},location.origin)
    setExpanded(false)
  }
  if(!focus) return null
  return <aside className="focus-strip">
    <button type="button" aria-expanded={expanded||!!focus.alert} onClick={()=>focus.alert?act('dismiss'):setExpanded(!expanded)}>
      {focus.label} · {focus.changes} {focus.changes===1?'troca':'trocas'} ▾
    </button>
    <button type="button" onClick={()=>act('off')}>Desativar</button>
    {(expanded||focus.alert)&&<div className="focus-menu">
      <p role="status">{focus.alert||'Estimativa da atividade na janela da aula. Você pode corrigir a classificação.'}</p>
      {focus.running&&<>
        <button onClick={()=>act('study')}>Estou estudando</button>
        <button onClick={()=>act('research')}>Pesquisa complementar</button>
        <button onClick={()=>act('practice')}>Resolvendo questões</button>
        <button onClick={()=>act('pause')}>Pausar aula</button>
      </>}
      <button onClick={()=>act('dismiss')}>Voltar à aula</button>
    </div>}
  </aside>
}
