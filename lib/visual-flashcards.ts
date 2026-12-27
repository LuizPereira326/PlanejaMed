export const VISUAL_IMAGE_MODEL = 'bfl/flux-3.1-image'
export const VISUAL_IMAGE_SIZE = '1024x1024'
export const VISUAL_TEXT_LIMIT = { front: 110, back: 200 } as const

export type VisualSide = 'front' | 'back'
export type VisualImageRequest = { discipline: string; side: VisualSide; text: string }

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
  return { discipline, side, text: clean }
}

export function visualFlashcardPrompt(input: VisualImageRequest): string {
  const front = input.side === 'front'
  return [
    'Create a single square educational illustration of the scientific or academic concept described below.',
    'Use a clean, polished textbook illustration style with a warm ivory background, deep navy outlines, restrained teal accents and subtle natural shading. Center the subject with generous breathing room. Make the important shapes and spatial relationships immediately recognizable at small sizes.',
    'Depict the actual object, process or relationship accurately. For apparatus, show the correct physical parts and their arrangement. For processes, show a clear visual sequence only when needed. For abstract topics, use a simple concrete visual analogy that preserves the concept.',
    'The following study material is semantic guidance for the illustration only. Translate its meaning into visual forms. Do not reproduce any of its words.',
    front
      ? 'Show a recognizable visual cue to the subject of the question. Avoid displaying the answer or a worked solution.'
      : 'Illustrate the explanation or relationship in the answer with a clear visual example.',
    'The finished image is purely pictorial, edge to edge. It contains no typography, letters, words, numbers, labels, captions, headings, logos, watermarks, borders or decorative card frames. Communicate through objects, shapes, color and composition alone.',
    'Study discipline: ' + JSON.stringify(input.discipline),
    'Concept to illustrate: ' + JSON.stringify(input.text),
  ].join(' ')
}
