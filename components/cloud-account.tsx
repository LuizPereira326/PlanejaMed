'use client'

import {createClient,type Session} from '@supabase/supabase-js'
import {useEffect,useRef,useState,type FormEvent,type ReactNode} from 'react'
import {databaseFor,prefixFor,scopedStorage} from '@/lib/study-cache'
import {studyCloud,type SyncState} from '@/lib/study-cloud'
import './cloud-account.css'

const url=process.env.NEXT_PUBLIC_SUPABASE_URL
const key=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
const configured=!!url && !!key
const getClient=()=>createClient(url!,key!,{auth:{detectSessionInUrl:true}})
let client:ReturnType<typeof getClient>|undefined
const messages:Record<SyncState,string>={
  saved:'Estudos sincronizados',offline:'Sem conexão. As alterações ficam neste navegador até a reconexão.',
  busy:'Sincronizando…',waiting:'Alterações pendentes',error:'Não foi possível sincronizar. A cópia local foi preservada. Confira a conexão e o espaço disponível.',
  newer:'Há uma atualização em outro aparelho. Reabra o PlanejaMed para receber os dados.',
  conflict:'Este aparelho e a nuvem têm alterações diferentes. Escolha a versão que deseja manter para esta conta.',
  import:'Há estudos neste navegador. Quer copiar o progresso, as conversas, o foco e os flashcards locais para esta conta? A cópia original continuará no modo local.'
}

export default function CloudAccount({children}:{children:ReactNode}){
  const [ready,setReady]=useState(false)
  const [session,setSession]=useState<Session|null>(null)
  const [state,setState]=useState<SyncState>('busy')
  const [open,setOpen]=useState(false)
  const [register,setRegister]=useState(false)
  const [notice,setNotice]=useState('')
  const [pending,setPending]=useState(false)
  const [slow,setSlow]=useState(false)
  useEffect(()=>{const timer=setTimeout(()=>setSlow(true),1500);return()=>clearTimeout(timer)},[])
  const sync=useRef<ReturnType<typeof studyCloud>|null>(null)
  const run=useRef<(check:boolean)=>Promise<void>>(async()=>{})
  const modal=useRef<HTMLDialogElement>(null)
  useEffect(()=>{
    let active=true, locked=false, queued=false, stopped=false
    let timer:ReturnType<typeof setTimeout>,poll:ReturnType<typeof setInterval>
    let unsubscribe=()=>{}
    const start=async()=>{
      if(configured)client??=getClient()
      const authSession=client?await client.auth.getSession():null
      if(authSession?.error)throw authSession.error
      const current=authSession?.data.session??null
      if(!active)return
      const uid=current?.user.id||''
      window.pmPrefix=prefixFor(uid)
      window.pmDatabase=databaseFor(uid)
      window.pmCache=scopedStorage(localStorage,uid)
      window.pmAccessToken=async()=>{
        if(!client)return null
        const {data,error}=await client.auth.getSession()
        return error?null:data.session?.access_token??null
      }
      window.pmEmail=current?.user.email||''
      if(configured)window.pmAccount=()=>setOpen(true)
      setSession(current)
      if(client){
        const {data}=client.auth.onAuthStateChange((event,next)=>{
          if(active && (event==='SIGNED_OUT'||event==='SIGNED_IN') && (next?.user.id||'')!==uid)location.reload()
        })
        unsubscribe=()=>data.subscription.unsubscribe()
      }
      if(!current||!client){setReady(true);return}
      const engine=studyCloud(client,uid)
      sync.current=engine
      let initial:SyncState
      try { initial=await engine.start() }
      catch { initial=navigator.onLine?'error':'offline' }
      if(!active)return
      setState(initial)
      if(initial==='conflict'||initial==='import'||(!engine.hasCache()&&initial!=='saved')){setOpen(true);return}
      setReady(true)
      run.current=async(check)=>{
        if(!active||stopped)return
        if(locked){queued=true;return}
        if(!navigator.onLine){setState('offline');return}
        locked=true
        try{
          const result=await engine.sync(check)
          if(!active)return
          setState(result)
          if(result==='conflict'||result==='newer'){
            stopped=true
            setOpen(true)
          }
        }catch{setState(navigator.onLine?'error':'offline')}
        finally{
          locked=false
          if(queued){queued=false;void run.current(false)}
        }
      }
      poll=setInterval(()=>{if(!document.hidden)void run.current(true)},60000)
    }
    const changed=()=>{
      if(!sync.current||stopped)return
      setState('waiting')
      clearTimeout(timer)
      timer=setTimeout(()=>void run.current(false),1000)
    }
    const check=()=>void run.current(true)
    const otherTab=(e:StorageEvent)=>{if(window.pmPrefix&&e.key?.startsWith(window.pmPrefix))changed()}
    const visibility=()=>void run.current(!document.hidden)
    window.addEventListener('pm-cache-change',changed)
    window.addEventListener('online',check)
    window.addEventListener('storage',otherTab)
    window.addEventListener('focus',check)
    document.addEventListener('visibilitychange',visibility)
    start().catch(()=>{if(active){setState('error');setOpen(true)}})
    return ()=>{
      active=false;unsubscribe();clearInterval(poll);clearTimeout(timer)
      window.removeEventListener('pm-cache-change',changed)
      window.removeEventListener('online',check)
      window.removeEventListener('storage',otherTab)
      window.removeEventListener('focus',check)
      document.removeEventListener('visibilitychange',visibility)
    }
  },[])
  useEffect(()=>{if(open)modal.current?.showModal();else modal.current?.close()},[open])
  async function auth(event:FormEvent<HTMLFormElement>){
    event.preventDefault()
    if(!client||pending)return
    const data=new FormData(event.currentTarget)
    const credentials={email:String(data.get('email')).trim(),password:String(data.get('password'))}
    setPending(true);setNotice('')
    try{
      const result=register?await client.auth.signUp({...credentials,options:{emailRedirectTo:location.origin}}):await client.auth.signInWithPassword(credentials)
      if(result.error){setNotice(result.error.status===429?'Muitas tentativas. Aguarde e tente de novo.':register?'Confira o e-mail e a senha e tente novamente.':'Verifique o e-mail, a confirmação da conta e a senha.');return}
      if(result.data.session)location.reload()
      else {setRegister(false);setNotice('Confira seu e-mail para confirmar o cadastro. Depois, entre aqui.')}
    }catch{setNotice('Falha de conexão. Tente novamente.')}
    finally{setPending(false)}
  }
  async function choose(local:boolean){
    if(!sync.current||pending)return
    setPending(true)
    try {
      const result=state==='import'?await sync.current.importGuest(local):await sync.current.resolve(local)
      if(result==='saved')location.reload()
      else setState(result)
    }catch{setState('error')}
    finally{setPending(false)}
  }
  const mandatory=!ready||state==='conflict'
  return <>
    {!ready&&!open&&slow&&<p role="status" style={{textAlign:'center',padding:32}}>Abrindo seus estudos…</p>}
    {ready&&children}
    {session && ready && !open && state!=='saved' && state!=='waiting' && <button className="pm-cloud-warning" onClick={()=>setOpen(true)}>{messages[state]}</button>}
    <dialog ref={modal} className="pm-cloud" onCancel={e=>{if(mandatory)e.preventDefault();else setOpen(false)}}>
      <div className="pm-cloud-head"><strong>PlanejaMed</strong>{!mandatory&&<button aria-label="Fechar" onClick={()=>setOpen(false)}>×</button>}</div>
      {session?<><h2>Seus estudos</h2><p>{session.user.email}</p><p role="status">{messages[state]}</p>
        <fieldset disabled={pending}>
          {state==='import'||state==='conflict'?<>
            <button className="primary" onClick={()=>choose(true)}>{state==='import'?'Copiar meus estudos':'Manter este aparelho'}</button>
            <button onClick={()=>choose(false)}>{state==='import'?'Começar com a conta vazia':'Manter a versão da nuvem'}</button>
          </>:!ready||state==='newer'?<button className="primary" onClick={()=>location.reload()}>Reabrir</button>:
          <button className="primary" onClick={()=>run.current(true)}>Sincronizar agora</button>}
          <button onClick={async()=>{
            await run.current(false)
            const result=await client?.auth.signOut({scope:'local'})
            if(result?.error){setNotice('Não foi possível sair. Tente novamente.');return}
            location.reload()
          }}>Sair da conta</button>
          {notice&&<p role="status">{notice}</p>}
        </fieldset></>:!ready?<><p>{messages[state]}</p><button onClick={()=>location.reload()}>Tentar novamente</button></>:<>
        <h2>{register?'Criar conta':'Entrar no PlanejaMed'}</h2>
        <p>Sincronize seus estudos entre aparelhos. No primeiro acesso, você escolhe se quer copiar os dados locais para uma conta vazia.</p>
        <form onSubmit={auth}>
          <label>E-mail<input type="email" name="email" autoComplete="email" required/></label>
          <label>Senha<input type="password" name="password" autoComplete={register?'new-password':'current-password'} minLength={register?8:1} placeholder={register?'Pelo menos 8 caracteres':''} required/></label>
          {notice&&<p role="status">{notice}</p>}
          <button className="primary" disabled={pending}>{pending?'Aguarde…':register?'Criar conta':'Entrar'}</button>
          <button type="button" onClick={()=>{setRegister(!register);setNotice('')}}>{register?'Já tenho conta':'Criar uma conta'}</button>
        </form>
      </>}
    </dialog>
  </>
}
