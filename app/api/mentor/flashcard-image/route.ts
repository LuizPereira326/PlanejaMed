import { generateImage } from 'ai'
import curriculum from '@/public/cronograma-planejativo.json'
import { parseVisualImageRequest, visualFlashcardPrompt, visualImagesAllowed, VISUAL_IMAGE_MODEL, VISUAL_IMAGE_SIZE } from '@/lib/visual-flashcards'

export const maxDuration = 120

export async function POST(request: Request) {
  // The personal preview is protected by Vercel Authentication. Do not expose a billable
  // image endpoint on an unrestricted public production deployment by default.
  if (!visualImagesAllowed(process.env.VERCEL_ENV, process.env.PLANEJAMED_VISUAL_IMAGES_ENABLED)) {
    return Response.json({ error: 'A geração visual está disponível na prévia protegida. A produção precisa de controle de acesso antes de ativá-la.' }, { status: 403 })
  }
  try {
    const raw = await request.text()
    if (raw.length > 4000) return Response.json({ error: 'Pedido muito longo.' }, { status: 413 })
    let parsed: unknown
    try { parsed = JSON.parse(raw) } catch { return Response.json({ error: 'Pedido inválido.' }, { status: 400 }) }
    const input = parseVisualImageRequest(parsed, curriculum.disciplines.map(d => d.name))
    if (!input) return Response.json({ error: 'Informe uma disciplina, face e texto válido do cartão.' }, { status: 400 })
    const { image } = await generateImage({
      model: VISUAL_IMAGE_MODEL,
      prompt: visualFlashcardPrompt(input),
      n: 1,
      size: VISUAL_IMAGE_SIZE,
      maxRetries: 0,
      abortSignal: request.signal,
    })
    const bytes = image?.uint8Array
    if (!image || !['image/png', 'image/jpeg', 'image/webp'].includes(image.mediaType) || !bytes?.length || bytes.length > 4_000_000) {
      return Response.json({ error: 'A imagem retornada não pôde ser exibida. Tente gerar esta face novamente.' }, { status: 502 })
    }
    return new Response(new Uint8Array(bytes), { headers: { 'Content-Type': image.mediaType, 'Cache-Control': 'no-store' } })
  } catch (err) {
    console.error('[PlanejaMed] geração visual indisponível:', err instanceof Error ? err.name : 'unknown')
    return Response.json({ error: 'Não foi possível gerar esta face pelo AI Gateway. Verifique os créditos ou tente novamente.' }, { status: 503 })
  }
}
