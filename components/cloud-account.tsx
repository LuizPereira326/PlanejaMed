'use client'

import {createClient,type Session} from '@supabase/supabase-js'
import {useEffect,useRef,useState,type FormEvent,type ReactNode} from 'react'
import {databaseFor,prefixFor,scopedStorage} from '@/lib/study-cache'
import {studyCloud,type SyncState} from '@/lib/study-cloud'
import { Activity, Layers, ListChecks, LogOut, X, GraduationCap } from 'lucide-react'
import './cloud-account.css'

const url=process.env.NEXT_PUBLIC_SUPABASE_URL
const key=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
const configured=!!url && !!key
const getClient=()=>createClient(url!,key!,{auth:{detectSessionInUrl:true}})
let client:ReturnType<typeof getClient>|undefined
const messages:Record<SyncState,string>={
  saved:'Estudos sincronizados',offline:'Sem conexão. As alterações ficam neste navegador até a reconexão.',
  busy:'Sincronizando…',waiting:'Salvando…',error:'Não foi possível sincronizar. A cópia local foi preservada. Confira a conexão e o espaço disponível.',
  newer:'Há uma versão mais recente na nuvem.',
  conflict:'Este aparelho e a nuvem têm alterações diferentes. Escolha a versão que deseja manter para esta conta.',
}

function profileStats(storage:Storage,email:string){
  function read(key:string){
    try{return JSON.parse(storage.getItem('planejamed.'+key)||'null')}catch{return null}
  }
  const rows=(key:string)=>{const data=read(key);return Array.isArray(data)?data:[]}
  const name=String(read('settings')?.name||'').trim()||email.split('@')[0]||'Estudante'
  const parts=name.split(/\s+/)
  const initials=(parts[0][0]+(parts.length>1?parts[parts.length-1][0]:'')).toUpperCase()
  const sessions=rows('sessions')
  const days=Array.from({length:7},(_,i)=>{
    const date=new Date()
    date.setDate(date.getDate()-6+i)
    const key=date.toLocaleDateString('sv-SE')
    const seconds=sessions.reduce((sum,row)=>row?.date===key?sum+Math.max(0,Number(row.seconds)||0):sum,0)
    return {key,seconds,label:date.toLocaleDateString('pt-BR',{weekday:'short'}).replace('.','')}
  })
  const total=days.reduce((sum,d)=>sum+d.seconds,0)
  const peak=Math.max(60,...days.map(d=>d.seconds))
  const questions=rows('questions').reduce((sum,row)=>sum+(Number(row?.count)||0),0)
  return {days,peak,total,name,initials,questions,cards:rows('flashcards').length}
}
function duration(seconds:number){
  if(seconds<60)return seconds?Math.floor(seconds)+' s':'0 min'
  return (seconds>=3600?Math.floor(seconds/3600)+' h ':'')+Math.floor(seconds%3600/60)+' min'
}
function ProfileOverview({email}:{email:string}){
  const data=profileStats(window.pmCache,email)
  return <div className="pm-overview">
    <section className="pm-person">
      <div className="pm-monogram">{data.initials}</div>
      <h2>{data.name}</h2><span>{email}</span>
      <small><GraduationCap size={16}/> ENEM · Medicina</small>
    </section>
    <div className="pm-activity">
      <section className="pm-week">
        <header><Activity size={17}/> Estudo nos últimos 7 dias</header>
        <strong>{duration(data.total)}</strong>
        <div className="pm-bars">{data.days.map(day=><div key={day.key} title={day.label+' · '+duration(day.seconds)} aria-label={day.label+' '+duration(day.seconds)}>
          <span><i style={{height:day.seconds?Math.max(4,day.seconds/data.peak*100)+'%':'0'}}/></span>{day.label}
        </div>)}</div>
      </section>
      <div className="pm-totals">
        <div><ListChecks size={18}/><strong>{data.questions.toLocaleString('pt-BR')}</strong>Questões resolvidas</div>
        <div><Layers size={18}/><strong>{data.cards.toLocaleString('pt-BR')}</strong>Flashcards</div>
      </div>
    </div>
  </div>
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
      let initial:SyncState
      try { initial=await engine.start() }
      catch { initial=navigator.onLine?'error':'offline' }
      if(!active)return
      setState(initial)
      sync.current=engine
      stopped=initial==='conflict'||initial==='newer'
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
    start().catch(()=>{
      if(!active)return
      window.pmPrefix=prefixFor('')
      window.pmDatabase=databaseFor('')
      window.pmCache=scopedStorage(localStorage,'')
      window.pmEmail=''
      if(configured)window.pmAccount=()=>setOpen(true)
      setState('error')
      setReady(true)
    })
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
      const result=await sync.current.resolve(local)
      if(result==='saved')location.reload()
      else setState(result)
    }catch{setNotice('Falha ao sincronizar. Tente novamente.')}
    finally{setPending(false)}
  }
  return <>
    {!ready&&!open&&slow&&<p role="status" style={{textAlign:'center',padding:32}}>Abrindo seus estudos…</p>}
    {ready&&children}
    <dialog ref={modal} aria-label={session?'Meu perfil':'Acesso ao PlanejaMed'} className={session?'pm-cloud pm-profile':'pm-cloud'} onCancel={()=>setOpen(false)}>
      <div className="pm-cloud-head"><strong>{session?'Meu perfil':'PlanejaMed'}</strong><button aria-label="Fechar" onClick={()=>setOpen(false)}><X size={19}/></button></div>
      {session?<>{open&&<ProfileOverview email={session.user.email||''}/>}
        {['offline','error','conflict','newer'].includes(state)&&<p role="status">{messages[state]}</p>}
        <fieldset disabled={pending}>
          {state==='conflict'?<>
            <button className="primary" onClick={()=>choose(true)}>Manter este aparelho</button>
            <button onClick={()=>choose(false)}>Manter a versão da nuvem</button>
          </>:state==='newer'?<button className="primary" onClick={()=>location.reload()}>Atualizar dados</button>:
          null}
          <button className="pm-signout" onClick={async()=>{
            await run.current(false)
            const result=await client?.auth.signOut({scope:'local'})
            if(result?.error){setNotice('Não foi possível sair. Tente novamente.');return}
            location.reload()
          }}><LogOut size={16}/>Sair da conta</button>
          {notice&&<p role="status">{notice}</p>}
        </fieldset></>:<>
        <h2>{register?'Criar conta':'Entrar no PlanejaMed'}</h2>
        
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
