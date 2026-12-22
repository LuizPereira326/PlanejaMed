import { gateway, generateText } from 'ai'
import { unstable_cache } from 'next/cache'

const threeHours = 3 * 60 * 60
const themes = [
  'dar o primeiro passo com uma tarefa pequena', 'aprender com uma questão que errou',
  'reconhecer o próprio progresso', 'relembrar o que estudou com suas palavras',
  'retomar com calma depois de uma pausa', 'concentrar-se em uma ideia por vez',
  'manter a constância sem exigir perfeição', 'valorizar uma dúvida bem feita',
  'dividir um tema difícil em partes menores',
]

// A chave vem do relógio do servidor. Todos compartilham o incentivo do período.
const encouragement = unstable_cache(async (slot: number) => {
  const { text } = await generateText({
    model: gateway('openai/gpt-4.1-mini'),
    system: 'Você é o Mentor do PlanejaMed. Escreva uma única frase de incentivo para quem estuda para o ENEM, em português do Brasil, de até 100 caracteres. Fale com naturalidade, como um professor próximo. Evite clichês, pressão, promessas, saudações, emojis, aspas e Markdown. Não presuma desempenho, horário ou quantidade de tarefas.',
    prompt: 'Inspire o estudante a ' + themes[slot % themes.length] + '.',
    maxOutputTokens: 70,
    maxRetries: 0,
    abortSignal: AbortSignal.timeout(8000),
  })
  const message = text.trim().replace(/^[“"]|[”"]$/g, '').replace(/\s+/g, ' ')
  if (!message || message.length > 140) throw new Error('Incentivo inválido')
  return message
}, ['planejamed-incentivo-v1'], { revalidate: threeHours })

export async function GET() {
  const slot = Math.floor(Date.now() / (threeHours * 1000))
  try {
    const message = await encouragement(slot)
    return Response.json({ message }, { headers: { 'Cache-Control': 'no-store' } })
  } catch {
    return new Response(null, { status: 503, headers: { 'Cache-Control': 'no-store' } })
  }
}
