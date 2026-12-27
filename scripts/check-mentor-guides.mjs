import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync, symlinkSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { indexGuides, mentorGuides } from '../lib/mentor-guides.ts'

const catalog = mentorGuides()
assert.ok(catalog.ids.includes('procrastinacao'))
assert.match(catalog.read(['procrastinacao']), /cinco minutos/)
assert.doesNotMatch(catalog.description, /cinco minutos/)
assert.equal(catalog.read(['../README','constructor','__proto__']), '')
const dir = mkdtempSync(join(tmpdir(),'pm-guias-'))
try {
  const write = (name,body) => writeFileSync(join(dir,name),body)
  write('atenção.md','# Atenção\nTexto original')
  write('b.md','# B\nSegundo')
  write('c.md','# C\nTerceiro')
  write('d.txt','Ignorar')
  symlinkSync(join(dir,'b.md'),join(dir,'link.md'))
  const guides = indexGuides(dir)
  assert.deepEqual(guides.ids,['atencao','b','c'])
  write('atenção.md','# Atenção\nAtualizado')
  assert.equal(guides.read(['atencao','atencao','b','c']),'# Atenção\nAtualizado\n\n# B\nSegundo')
  write('b.md','x'.repeat(5000))
  assert.equal(guides.read(['b']).length,3200)
} finally { rmSync(dir,{recursive:true,force:true}) }
console.log('OK: índice, leitura sob demanda, acentos, limites e arquivos permitidos')
