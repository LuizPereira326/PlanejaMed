import type { SupabaseClient } from '@supabase/supabase-js'
import { databaseFor,equal,imageIds,replaceCache,snapshot,validateSnapshot,type Snapshot } from './study-cache'

type Copy = {version:string;payload:Snapshot}
type Faces = {front:string;back:string}
type State = 'saved'|'offline'|'import'|'conflict'|'newer'|'waiting'|'busy'|'error'
export type SyncState = State
const validFaces = (v:Faces)=>[v?.front,v?.back].every(s=>typeof s==='string' && s.length<=5400000 && /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(s))

async function record<T>(dbName:string,store:string,key:string,value?:T):Promise<T|undefined>{
  return new Promise((resolve,reject)=>{
    const open=indexedDB.open(dbName,1)
    open.onupgradeneeded=()=>open.result.createObjectStore(store)
    open.onerror=()=>reject(open.error)
    open.onsuccess=()=>{
      const db=open.result
      const tx=db.transaction(store,value===undefined?'readonly':'readwrite')
      const table=tx.objectStore(store)
      const req=value===undefined?table.get(key):table.put(value,key)
      tx.oncomplete=()=>resolve(value===undefined?req.result:value)
      tx.onabort=()=>reject(tx.error)
      db.close()
    }
  })
}
export function studyCloud(client:SupabaseClient,uid:string){
  const bucket=client.storage.from('pm-faces')
  const path=(id:string)=>uid+'/'+id+'.json'
  const checkpoint=(value?:Copy)=>record<Copy>('pm-checkpoints','copies',uid,value)
  const local=()=>snapshot(localStorage,uid)
  let base:Copy|undefined
  let incoming:Copy|undefined
  let rejected:Snapshot|undefined
  async function fetchCopy(){
    const {data,error}=await client.from('pm_study').select('version,payload').eq('user_id',uid).maybeSingle()
    if(error)throw error
    if(!data)return undefined
    validateSnapshot(data.payload)
    return data as Copy
  }
  async function pull(remote:Copy,expected:Snapshot):Promise<State>{
    for(const id of imageIds(remote.payload)){
      if(await record<Faces>(databaseFor(uid),'faces',id))continue
      const {data,error}=await bucket.download(path(id))
      if(error)throw error
      const pair=JSON.parse(await data.text())
      if(!validFaces(pair))throw Error('Cópia de imagem inválida')
      await record(databaseFor(uid),'faces',id,pair)
    }
    if(!equal(local(),expected)){incoming=remote;rejected=local();return 'conflict'}
    replaceCache(localStorage,uid,remote.payload)
    await checkpoint(remote)
    base=remote
    return 'saved'
  }
  async function push(payload:Snapshot,prior?:Copy,source=uid):Promise<State>{
    validateSnapshot(payload)
    const old=new Set(imageIds(prior?.payload||{}))
    const ids=imageIds(payload)
    for(const id of ids){
      if(old.has(id))continue
      const pair=await record<Faces>(databaseFor(source),'faces',id)
      if(!pair||!validFaces(pair))throw Error('Imagem local ausente')
      const {error}=await bucket.upload(path(id),new Blob([JSON.stringify(pair)],{type:'application/json'}))
      if(error){
        // Repetição após perda de conexão só é segura se a imagem já salva for idêntica.
        const remote=await bucket.download(path(id))
        if(!remote.data)throw error
        const saved=JSON.parse(await remote.data.text())
        if(saved.front!==pair.front||saved.back!==pair.back)throw error
      }
      if(source!==uid)await record(databaseFor(uid),'faces',id,pair)
    }
    const table=client.from('pm_study')
    const query=prior?table.update({payload}).eq('user_id',uid).eq('version',prior.version):table.insert({user_id:uid,payload})
    const {data,error}=await query.select('version,payload').maybeSingle()
    if(error && error.code!=='23505')throw error
    if(!data){
      incoming=await fetchCopy()
      if(!incoming)throw Error('Sem cópia confirmada')
      if(!equal(incoming.payload,payload)){rejected=local();return 'conflict'}
    }
    const saved=(data||incoming) as Copy
    if(!equal(saved.payload,payload))throw Error('Falha na confirmação')
    if(source!==uid)replaceCache(localStorage,uid,payload)
    await checkpoint(saved)
    base=saved
    const removed=[...old].filter(id=>!ids.includes(id)).map(path)
    if(removed.length)await bucket.remove(removed)
    return 'saved'
  }
  async function start():Promise<State>{
    base=await checkpoint()
    const here=local()
    const remote=await fetchCopy()
    if(!remote){
      if(base)throw Error('Cópia remota indisponível')
      if(Object.keys(here).length)return push(here)
      if(Object.keys(snapshot(localStorage,'')).length)return 'import'
      return push({})
    }
    if(equal(remote.payload,here))return pull(remote,here)
    if(base?.version===remote.version)return push(here,base)
    if(base?!equal(here,base.payload):Object.keys(here).length>0){
      incoming=remote;rejected=here;return 'conflict'
    }
    return pull(remote,here)
  }
  async function sync(check=false):Promise<State>{
    if(!base)return 'error'
    const here=local()
    if(!equal(here,base.payload))return push(here,base)
    if(check){
      const {data,error}=await client.from('pm_study').select('version').eq('user_id',uid).single()
      if(error)throw error
      if(data.version!==base.version)return 'newer'
    }
    return 'saved'
  }
  return {start,sync,hasCache:()=>!!base, importGuest:(include:boolean)=>push(include?snapshot(localStorage,''):{},undefined,''),
    async resolve(keepLocal:boolean){
      if(!incoming||!rejected)throw Error('Reabra a conta')
      const here=local()
      // Uma cópia do lado substituído permanece neste aparelho.
      await record('pm-checkpoints','copies',uid+'/conflict/'+Date.now(),keepLocal?incoming.payload:here)
      return keepLocal?push(here,incoming):pull(incoming,here)
    }}
}
