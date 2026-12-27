import { createClient } from '@supabase/supabase-js'
import curriculum from '@/public/cronograma-planejativo.json'
import { parseVisualImageRequest, visualFlashcardPrompt, visualImagesAllowed } from '@/lib/visual-flashcards'

export const maxDuration = 120

export async function POST(request: Request) {
  if (!visualImagesAllowed(process.env.VERCEL_ENV, process.env.PLANEJAMED_VISUAL_IMAGES_ENABLED)) {
    return Response.json({ error: 'A geração visual está desativada.' }, { status: 403 })
  }
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
  const account = process.env.CLOUDFLARE_ACCOUNT_ID
  const apiToken = process.env.CLOUDFLARE_AI_API_TOKEN
  if (!url || !key || !account || !apiToken) {
    return Response.json({ error: 'A geração visual ainda não foi configurada.' }, { status: 503 })
  }
  try {
    const token = request.headers.get('authorization')?.match(/^Bearer ([^\s]+)$/i)?.[1]
    if (!token) return Response.json({ error: 'Entre na sua conta para gerar imagens.' }, { status: 401 })
    const supabase = createClient(url, key, {
      global: { headers: { Authorization: 'Bearer ' + token } },
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    })
    const { data: { user }, error: authError } = await supabase.auth.getUser(token)
    if (authError || !user) return Response.json({ error: 'Sessão inválida. Entre novamente.' }, { status: 401 })
    const raw = await request.text()
    if (raw.length > 4000) return Response.json({ error: 'Pedido muito longo.' }, { status: 413 })
    let parsed: unknown
    try { parsed = JSON.parse(raw) } catch { return Response.json({ error: 'Pedido inválido.' }, { status: 400 }) }
    const input = parseVisualImageRequest(parsed, curriculum.disciplines.map(d => d.name))
    if (!input) return Response.json({ error: 'Informe uma disciplina, face e texto válido do cartão.' }, { status: 400 })
    const { data: reserved, error: quotaError } = await supabase.rpc('pm_reserve_visual_image')
    if (quotaError) return Response.json({ error: 'Não foi possível verificar a cota de imagens.' }, { status: 503 })
    if (!reserved) return Response.json({ error: 'Cota diária de 10 imagens atingida.' }, { status: 429 })
    let upstream: Response | undefined
    for (let attempt = 0; attempt < 3; attempt++) {
      upstream = await fetch('https://api.cloudflare.com/client/v4/accounts/' + encodeURIComponent(account) + '/ai/run/@cf/black-forest-labs/flux-1-schnell', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + apiToken, 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: visualFlashcardPrompt(input).slice(0, 2048), steps: 4 }),
        signal: request.signal,
        cache: 'no-store',
      })
      if (upstream.ok || ![429, 500, 502, 503, 504].includes(upstream.status) || attempt === 2) break
      await upstream.body?.cancel()
      await new Promise(resolve => setTimeout(resolve, 1000 * (attempt + 1) ** 2))
    }
    if (!upstream?.ok) {
      console.error('[PlanejaMed] Cloudflare image status:', upstream?.status ?? 'unknown')
      const message = upstream?.status === 429
        ? 'A Cloudflare atingiu um limite de uso. Aguarde e tente novamente.'
        : upstream?.status === 401 || upstream?.status === 403
          ? 'A Cloudflare recusou o acesso ao modelo. Verifique a configuração da API.'
          : 'A Cloudflare está indisponível. Tente gerar esta imagem novamente.'
      return Response.json({ error: message }, { status: 503 })
    }
    const result: { success?: boolean; result?: { image?: string } } = await upstream.json()
    const encoded = result.result?.image
    if (!result.success || typeof encoded !== 'string' || encoded.length > 5_333_336 || !/^[A-Za-z0-9+/]+={0,2}$/.test(encoded)) {
      return Response.json({ error: 'A Cloudflare retornou uma imagem inválida.' }, { status: 502 })
    }
    const bytes = Buffer.from(encoded, 'base64')
    const mediaType = bytes[0] === 0xff && bytes[1] === 0xd8 ? 'image/jpeg' : bytes.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10])) ? 'image/png' : null
    if (!mediaType || !bytes.length || bytes.length > 4_000_000) return Response.json({ error: 'Imagem inválida ou muito grande.' }, { status: 502 })
    return new Response(new Uint8Array(bytes), { headers: { 'Content-Type': mediaType, 'Cache-Control': 'no-store' } })
  } catch {
    console.error('[PlanejaMed] geração visual indisponível')
    return Response.json({ error: 'Não foi possível gerar esta face pela Cloudflare.' }, { status: 503 })
  }
}
