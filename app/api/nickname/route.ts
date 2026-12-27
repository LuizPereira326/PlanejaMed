import { gateway, generateText } from 'ai'

const requests = new Map<string, number[]>()
const validName = /^\p{L}[\p{L}\p{M}'’-]{1,39}$/u

export async function POST(request: Request) {
  const skip = () => Response.json({ nickname: null })
  if (request.headers.get('sec-fetch-site') !== 'same-origin' ||
      !request.headers.get('content-type')?.startsWith('application/json')) return skip()
  const body = await request.json().catch(() => null)
  const first = body?.firstName
  if (typeof first !== 'string' || !validName.test(first)) return skip()

  // O cadastro é público. Limite local por instância para evitar chamadas repetidas.
  const ip = request.headers.get('x-vercel-forwarded-for') || request.headers.get('x-forwarded-for') || 'local'
  const since = Date.now() - 60000
  for (const [key, times] of requests) {
    if (times[times.length - 1] < since) requests.delete(key)
  }
  const recent = (requests.get(ip) || []).filter(time => time > since)
  if (recent.length >= 8 || requests.size >= 2000) return skip()
  requests.set(ip, [...recent, Date.now()])
  try {
    const { text } = await generateText({
      model: gateway('openai/gpt-4.1-mini'),
      system: 'Sugira um apelido brasileiro curto, natural e respeitoso para o primeiro nome recebido. Exemplos: Fernanda → Fê, Rafael → Rafa, Luiz → Lu. Se não houver apelido usual, devolva o próprio nome. Responda apenas uma palavra, sem explicações ou aspas.',
      prompt: first, maxOutputTokens: 20, temperature: 0, maxRetries: 0,
      abortSignal: AbortSignal.any([request.signal, AbortSignal.timeout(4500)]),
    })
    const nickname = text.trim()
    return validName.test(nickname) ? Response.json({ nickname }) : skip()
  } catch {
    return skip()
  }
}
