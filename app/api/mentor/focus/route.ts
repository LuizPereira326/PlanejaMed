import { gateway, generateText } from 'ai'

export async function POST(request: Request) {
  if(request.headers.get('origin') !== new URL(request.url).origin || request.headers.get('content-type') !== 'application/json') return new Response(null,{status:403})
  const body = await request.json().catch(()=>null)
  if(!['possible','idle'].includes(body?.category)||!Number.isInteger(body.minutes)||body.minutes<2||body.minutes>1440) return new Response(null,{status:400})
  const {text} = await generateText({
    model:gateway('openai/gpt-4.1-mini'),
    system:'Você é o Mentor do PlanejaMed. Em uma pergunta curta e gentil em português, confira se a pessoa continua estudando ou quer pausar. O sinal é incerto. Pode ser pesquisa, leitura ou videoaula. Não acuse nem alegue ter visto o conteúdo.',
    prompt: (body.category==='idle'?'Possível inatividade':'Possível mudança de atividade')+' por cerca de '+body.minutes+' minutos.',
    abortSignal:request.signal, maxOutputTokens:80,maxRetries:0,
  })
  return Response.json({text})
}
