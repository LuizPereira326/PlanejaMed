export type Snapshot = Record<string,string>
export const studyKey = (key:string) => /^(?:planejamed[.:]|pm-focus-v1)/.test(key) && !key.startsWith('planejamed.notified.')
export const prefixFor = (id:string) => id ? 'pm-user/'+id+'/' : ''
export const databaseFor = (id:string) => prefixFor(id)+'planejamed.flashcard-images'
export function snapshot(storage:Storage, id:string) {
  const prefix = prefixFor(id)
  const data:Snapshot = {}
  for(let i=0;i<storage.length;i++){
    const name = storage.key(i)
    if(name?.startsWith(prefix) && studyKey(name.slice(prefix.length))) data[name.slice(prefix.length)] = storage.getItem(name)!
  }
  return data
}
export function validateSnapshot(data:unknown): asserts data is Snapshot {
  if(!data || typeof data!=='object'||Array.isArray(data))throw Error('Cópia incompatível')
  for(const [key,value] of Object.entries(data)){
    if(!studyKey(key)||typeof value!=='string')throw Error('Chave inválida')
    JSON.parse(value)
  }
}
export const equal = (a:Snapshot,b:Snapshot) => Object.keys(a).length===Object.keys(b).length && Object.keys(a).every(k=>a[k]===b[k])
export function replaceCache(storage:Storage,id:string,next:Snapshot){
  validateSnapshot(next)
  if(!id)throw Error('Conta ausente')
  const old=snapshot(storage,id),prefix=prefixFor(id)
  const write=(from:Snapshot,to:Snapshot)=>{
    for(const key of Object.keys(from))if(!(key in to))storage.removeItem(prefix+key)
    for(const [key,value] of Object.entries(to))storage.setItem(prefix+key,value)
  }
  try{ write(old,next) }catch(error){ write(next,old);throw error }
}
export function imageIds(data:Snapshot):string[]{
  const cards=JSON.parse(data['planejamed.flashcards']||'[]')
  const ids=new Set<string>()
  for(const card of cards){
    if(!card.visualAssetId)continue
    if(!/^[a-zA-Z0-9_-]{1,150}$/.test(card.visualAssetId))throw Error('Imagem inválida')
    ids.add(card.visualAssetId)
  }
  return [...ids]
}

export function scopedStorage(base:Storage,id:string):Storage {
  const prefix=prefixFor(id)
  const names=()=>Object.keys(base).filter(key=>key.startsWith(prefix)&&studyKey(key.slice(prefix.length)))
  const change=(key:string,value:string|null)=>{
    if(!studyKey(key))throw Error('Chave de estudo inválida')
    if(value===null)base.removeItem(prefix+key)
    else base.setItem(prefix+key,value)
    window.dispatchEvent(new Event('pm-cache-change'))
  }
  return {
    get length(){return names().length},
    key:(i:number)=>names()[i]?.slice(prefix.length)??null,
    getItem:(key:string)=>studyKey(key)?base.getItem(prefix+key):null,
    setItem:(key:string,value:string)=>change(key,value),
    removeItem:(key:string)=>change(key,null),
    clear(){ throw Error('Use a redefinição do PlanejaMed') },
  }
}

declare global {
  interface Window {
    pmCache:Storage
    pmPrefix:string
    pmDatabase:string
    pmAccount:()=>void
    pmAccessToken?:()=>Promise<string|null>
    pmEmail:string
  }
}
export const studyStorage=()=>window.pmCache
