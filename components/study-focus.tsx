'use client'
import { useState, useEffect, type RefObject } from 'react'

type Focus = {enabled:boolean,connected:boolean,canStart?:boolean,label:string, alert:string, changes:number, running:boolean}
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
    const check=()=>frame.current?.contentWindow?.postMessage({type:'planejamed:focus-action',action:'check'},location.origin)
    const planner=frame.current
    planner?.addEventListener('load',check)
    check()
    return ()=>{window.removeEventListener('message',receive);planner?.removeEventListener('load',check)}
  },[frame])
  function act(action:string){
    frame.current?.contentWindow?.postMessage({type:'planejamed:focus-action',action},location.origin)
    setExpanded(false)
  }
  if(!focus) return null
  return <aside className="focus-strip">
    <button type="button" aria-expanded={expanded||!!focus.alert} onClick={()=>focus.alert?act('dismiss'):setExpanded(!expanded)}>
      {focus.label}{focus.enabled && <> · {focus.changes} {focus.changes===1?'troca':'trocas'}</>} ▾
    </button>
    {focus.enabled ? <button type="button" onClick={()=>act('off')}>Desativar</button>
      : <button type="button" onClick={()=>setExpanded(!expanded)}>Ativar foco</button>}
    {(expanded||focus.alert)&&<div className="focus-menu">
      {!focus.connected ? <>
        <p>Abra a extensão PlanejaMed no Firefox e confira se este endereço está autorizado. Se acabou de instalar, recarregue a página e retome a aula.</p>
        <button onClick={()=>act('check')}>Verificar conexão</button>
      </> : !focus.enabled ? <>
        <p>Durante as aulas, o Firefox analisa localmente o endereço e o título da aba ativa nesta janela. O PlanejaMed recebe categorias e tempos. Ao pausar, a análise para.</p>
        {focus.canStart?<button onClick={()=>act('enable')}>Ativar durante as aulas</button>:<p>Retome a aula para ativar.</p>}
      </> : <p role="status">{focus.alert||'Estimativa da atividade na janela da aula. Você pode corrigir a classificação.'}</p>}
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
