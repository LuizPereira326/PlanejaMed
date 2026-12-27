export const VISUAL_IMAGE_MODEL = 'bfl/flux-3.1-image'
export const VISUAL_IMAGE_SIZE = '1024x1024'
export const VISUAL_TEXT_LIMIT = { front: 110, back: 200 } as const

export type VisualSide = 'front' | 'back'
export type VisualImageRequest = { discipline: string; side: VisualSide; text: string; question?: string; answer?: string }

export function visualImagesAllowed(environment: string | undefined, enabled: string | undefined) {
  return environment !== 'production' || enabled === 'true'
}

export function parseVisualImageRequest(value: unknown, disciplines: readonly string[]): VisualImageRequest | null {
  if (!value || typeof value !== 'object') return null
  const body = value as Record<string, unknown>
  const { discipline, side, text } = body
  if (typeof discipline !== 'string' || !disciplines.includes(discipline) || (side !== 'front' && side !== 'back') || typeof text !== 'string') return null
  const clean = text.trim()
  if (!clean || clean.length > VISUAL_TEXT_LIMIT[side]) return null
  const question = typeof body.question === 'string' ? body.question.trim() : undefined
  const answer = typeof body.answer === 'string' ? body.answer.trim() : undefined
  if ((question && question.length > VISUAL_TEXT_LIMIT.front) || (answer && answer.length > VISUAL_TEXT_LIMIT.back)) return null
  return { discipline, side, text: clean, ...(question !== undefined && { question }), ...(answer !== undefined && { answer }) }
}

export function visualFlashcardPrompt(input: VisualImageRequest, description?: string): string {
  return [
    'A detailed educational textbook illustration, square composition.',
    description || ('Depict the specific physical subject described here: ' + input.text),
    'Show recognizable concrete objects with accurate shapes, materials and spatial relationships. Use a clear focal subject, fine outlines and restrained colors on a light ivory background.',
    'The image is a scientific illustration, without text, lettering, numbers, captions, labels, logos, borders, icons or decorative abstract shapes.',
  ].join(' ').slice(0, 2048)
}
