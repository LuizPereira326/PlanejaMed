'use client'

import {createClient,type Session} from '@supabase/supabase-js'
import {useEffect,useRef,useState,type FormEvent,type ReactNode} from 'react'
import {databaseFor,prefixFor,scopedStorage} from '@/lib/study-cache'
import {studyCloud,type SyncState} from '@/lib/study-cloud'
import { LogOut, X, Pencil, UserRound, Mail, CalendarDays, ArrowLeft, ShieldCheck, BadgeCheck, ContactRound, PanelLeft } from 'lucide-react'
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

function RegistrationNames(){
  const [fullName,setFullName]=useState('')
  const [manual,setManual]=useState<string|null>(null)
  const [suggestion,setSuggestion]=useState({first:'',nickname:''})
  const first=fullName.trim().split(/\s+/)[0]
  const automatic=suggestion.first===first?suggestion.nickname:first
  useEffect(()=>{
    if(manual!==null||first.length<2||first.length>40)return
    const controller=new AbortController()
    const timer=setTimeout(async()=>{
      try{
        const response=await fetch('/api/nickname',{
          method:'POST',headers:{'Content-Type':'application/json'},
          body:JSON.stringify({firstName:first}),signal:controller.signal,
        })
        const result=await response.json()
        if(!controller.signal.aborted&&result?.nickname)setSuggestion({first,nickname:result.nickname})
      }catch{
        // O primeiro nome continua disponível sem depender da IA.
      }
    },800)
    return ()=>{clearTimeout(timer);controller.abort()}
  },[first,manual])
  return <>
    <label>Nome completo<input name="full_name" autoComplete="name" required maxLength={100}
      pattern={'.*\\S.*'} value={fullName} onChange={e=>setFullName(e.target.value)}/></label>
    <label>Como deseja ser chamado?
      <input name="nickname" autoComplete="nickname" required maxLength={40} pattern={'.*\\S.*'}
        placeholder="Seu apelido" value={manual??automatic.slice(0,40)}
        onChange={e=>setManual(e.target.value)} aria-describedby="nickname-help"/>
      <small id="nickname-help" style={{display:'block',marginTop:5,fontWeight:400,fontSize:12}}>
        {manual===null?'A IA sugere um apelido com seu primeiro nome. Você pode editar.':'Use o nome que preferir.'}
      </small>
    </label>
  </>
}

function shareNickname(session:Session|null){
  const nickname=session?.user.user_metadata?.nickname
  Object.assign(window,{pmNickname:typeof nickname==='string'?nickname.trim():''})
  window.dispatchEvent(new Event('pm-nickname'))
}

function ProfileOverview({session,onUpdate,close,logout}:{close:()=>void;logout:ReactNode;session:Session;onUpdate:(next:Session)=>void}){
  const user=session.user
  const metadata=user.user_metadata
  const value=(key:string)=>typeof metadata[key]==='string'?metadata[key] as string:''
  const [name,setName]=useState(()=>value('full_name')||value('name'))
  const [nickname,setNickname]=useState(()=>value('nickname'))
  const [gender,setGender]=useState(()=>value('profile_gender'))
  const [birth,setBirth]=useState(()=>value('profile_birth_date'))
  const [editing,setEditing]=useState(false)
  const [saving,setSaving]=useState(false)
  const [feedback,setFeedback]=useState('')
  const display=nickname.trim()||name.trim()||user.email?.split('@')[0]||'Usuário'
  const parts=display.split(/\s+/)
  const initials=(parts[0][0]+(parts.length>1?parts[parts.length-1][0]:'')).toUpperCase()
  async function save(event:FormEvent<HTMLFormElement>){
    event.preventDefault()
    if(!client||saving)return
    setSaving(true);setFeedback('')
    try{
      const result=await client.auth.updateUser({data:{full_name:name.trim(),nickname:nickname.trim(),profile_gender:gender.trim(),profile_birth_date:birth}})
      if(result.error||!result.data.user)throw Error()
      onUpdate({...session,user:result.data.user})
      setEditing(false);setFeedback('Perfil atualizado.')
    }catch{setFeedback('Não foi possível salvar. Tente novamente.')}
    finally{setSaving(false)}
  }
  const [account,setAccount]=useState(false)
  const [compact,setCompact]=useState(false)
  const title=account?'Conta e acesso':'Dados pessoais'
  const PageIcon=account?ShieldCheck:UserRound
  return <div className="pm-shell" data-compact={compact}>
    <aside>
      <header><button onClick={close} aria-label="Voltar"><ArrowLeft size={18}/><span>Voltar</span></button>
        <button className="pm-fold" aria-label={compact?'Expandir menu':'Recolher menu'} onClick={()=>setCompact(!compact)}><PanelLeft size={17}/></button>
      </header>
      <small>Meu perfil</small>
      <nav aria-label="Opções do perfil">
        <button aria-label="Dados pessoais" aria-pressed={!account} onClick={()=>setAccount(false)}><UserRound size={18}/><span>Dados pessoais</span></button>
        <button aria-label="Conta e acesso" aria-pressed={account} onClick={()=>setAccount(true)}><ShieldCheck size={18}/><span>Conta e acesso</span></button>
      </nav>
      <footer>{logout}</footer>
    </aside>
    <section className="pm-content">
      <header><PageIcon size={17}/>{title}<button aria-label="Fechar perfil" onClick={close}><X size={18}/></button></header>
      <div className="pm-center">
        <h2>{title}</h2>
        <div className="pm-person"><div aria-hidden="true">{initials}</div>
          <div><b>{display}</b><span>{user.email}</span></div>
        </div>
        {account?<div className="pm-rows">
          <div><Mail size={16}/>E-mail de acesso<strong>{user.email}</strong></div>
          <div><BadgeCheck size={16}/>Verificação do e-mail<strong>{user.email_confirmed_at?'Confirmado':'Pendente'}</strong></div>
          <div><CalendarDays size={16}/>Conta criada em<strong>{new Date(user.created_at).toLocaleDateString('pt-BR')}</strong></div>
        </div>:
    <form className="pm-details" onSubmit={save}>
      <div className="pm-rows">
      <label><UserRound size={16}/>Nome completo{editing?<input required maxLength={100} pattern={'.*\\S.*'} autoComplete="name" value={name} onChange={e=>setName(e.target.value)}/>:<strong>{name||'Não informado'}</strong>}</label>
      <label><ContactRound size={16}/>Como deseja ser chamado?{editing?<input maxLength={40} autoComplete="nickname" value={nickname} onChange={e=>setNickname(e.target.value)}/>:<strong>{nickname||'Não informado'}</strong>}</label>
      <label><ContactRound size={16}/>Gênero{editing?<input maxLength={60} placeholder="Opcional" value={gender} onChange={e=>setGender(e.target.value)}/>:<strong>{gender||'Não informado'}</strong>}</label>
      <label><CalendarDays size={16}/>Data de nascimento{editing?<input type="date" autoComplete="bday" max={new Date().toLocaleDateString('sv-SE')} value={birth} onChange={e=>setBirth(e.target.value)}/>:<strong>{birth?birth.split('-').reverse().join('/'):'Não informada'}</strong>}</label>
      </div>
      {editing?<div className="pm-actions">
        <button type="button" disabled={saving} onClick={()=>{setName(value('full_name')||value('name'));setNickname(value('nickname'));setGender(value('profile_gender'));setBirth(value('profile_birth_date'));setEditing(false);setFeedback('')}}>Cancelar</button>
        <button className="primary" disabled={saving}>{saving?'Salvando…':'Salvar'}</button>
      </div>:<button type="button" className="primary" onClick={()=>{setEditing(true);setFeedback('')}}><Pencil size={15}/>Editar perfil</button>}
      {feedback&&<span role="status">{feedback}</span>}
    </form>}
      </div>
    </section>
  </div>
}

export default function CloudAccount({children}:{children:ReactNode}){
  const [ready,setReady]=useState(false)
  const [session,setSession]=useState<Session|null>(null)
  const [state,setState]=useState<SyncState>('busy')
  const [maintenance,setMaintenance]=useState(false)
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
      if(configured)window.pmAccount=(mode?:string)=>{setMaintenance(mode==='sync');setNotice('');setOpen(true)}
      shareNickname(current)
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
      if(configured)window.pmAccount=(mode?:string)=>{setMaintenance(mode==='sync');setNotice('');setOpen(true)}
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
      const result=register?await client.auth.signUp({...credentials,options:{
        emailRedirectTo:location.origin,
        data:{full_name:String(data.get('full_name')).trim(),nickname:String(data.get('nickname')).trim()},
      }}):await client.auth.signInWithPassword(credentials)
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
    <dialog ref={modal} aria-label={session?'Meu perfil':'Acesso ao PlanejaMed'} className={session&&!maintenance?'pm-cloud pm-profile':'pm-cloud'} onCancel={()=>setOpen(false)}>
      {(!session||maintenance)&&<div className="pm-cloud-head"><strong>{session?(maintenance?'Sincronização':'Meu perfil'):'PlanejaMed'}</strong><button aria-label="Fechar" onClick={()=>setOpen(false)}><X size={19}/></button></div>}
      {session?<>{maintenance?<fieldset disabled={pending}>
          <p role="status">{messages[state]}</p>
          {state==='conflict'&&<>
            <button className="primary" onClick={()=>choose(true)}>Manter este aparelho</button>
            <button onClick={()=>choose(false)}>Manter a versão da nuvem</button>
          </>}
          {state==='newer'&&<button className="primary" onClick={()=>location.reload()}>Atualizar dados</button>}
        </fieldset>:open&&<ProfileOverview session={session} onUpdate={next=>{shareNickname(next);setSession(next)}} close={()=>setOpen(false)} logout={<fieldset disabled={pending}>
          <button aria-label="Sair da conta" className="pm-signout" onClick={async()=>{
            await run.current(false)
            const result=await client?.auth.signOut({scope:'local'})
            if(result?.error){setNotice('Não foi possível sair. Tente novamente.');return}
            location.reload()
          }}><LogOut size={16}/><span>Sair da conta</span></button>
          {notice&&<p role="status">{notice}</p>}
        </fieldset>}/>}

</>:<>
        <h2>{register?'Criar conta':'Entrar no PlanejaMed'}</h2>
        
        <form onSubmit={auth}>
          {register&&open&&<RegistrationNames/>}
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
