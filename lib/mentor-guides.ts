import { openSync, closeSync, readSync, readdirSync, readFileSync } from 'node:fs'
import { basename, join } from 'node:path'

export function indexGuides(directory: string) {
  const entries = new Map<string, { path: string; summary: string }>()
  for (const file of readdirSync(directory, { withFileTypes: true }).sort((a,b) => a.name.localeCompare(b.name))) {
    if (!file.isFile() || !/^[\p{L}\d_-]{1,48}\.md$/u.test(file.name)) continue
    const id = file.name.slice(0,-3).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'')
    const path = join(directory,file.name)
    const fd = openSync(path,'r')
    try {
      const header = Buffer.alloc(512)
      const length = readSync(fd,header)
      const summary = header.toString('utf8',0,length).split('\n')[0].replace(/^#+\s*/, '').trim().slice(0,96)
      if (summary && !entries.has(id)) entries.set(id,{path,summary})
    } finally { closeSync(fd) }
  }
  return {
    ids: Array.from(entries.keys()),
    description: Array.from(entries,([id,entry]) => id+' — '+entry.summary).join('\n'),
    read(ids: string[], onRead?: (name: string) => void) {
      const guides: string[] = []
      for (const id of new Set(ids)) {
        const entry = entries.get(id)
        if (!entry || guides.length === 2) continue
        try {
          const content = readFileSync(entry.path,'utf8').trim()
          if (content) {
            guides.push(content.slice(0,3200))
            onRead?.(basename(entry.path))
          }
        } catch { console.warn('[Mentor] Guia indisponível',id) }
      }
      return guides.join('\n\n')
    },
  }
}

let catalog: ReturnType<typeof indexGuides> | undefined
export function mentorGuides() {
  if (!catalog) {
    try { catalog = indexGuides(join(process.cwd(),'mentor','guias')) }
    catch { console.warn('[Mentor] Índice de guias indisponível') }
  }
  return catalog
}
