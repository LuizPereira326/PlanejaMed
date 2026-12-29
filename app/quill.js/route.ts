import { readFile } from 'node:fs/promises'
import path from 'node:path'

// A folha e o planejador têm documentos distintos. Cada um precisa da sua
// própria seleção de texto e só carrega o editor quando abre uma anotação.
export const dynamic = 'force-static'

export async function GET() {
  const root = path.join(process.cwd(), 'node_modules/quill')
  const [license, script] = await Promise.all([
    readFile(path.join(root, 'LICENSE'), 'utf8'),
    readFile(path.join(root, 'dist/quill.js'), 'utf8'),
  ])
  return new Response(`/*!\n${license}\n*/\n${script}`, {
    headers: { 'Content-Type': 'text/javascript; charset=utf-8' },
  })
}
