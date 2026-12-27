// Preferência de cursor do PlanejaMed ('azul' | 'rosa' | 'system'), escolhida
// nas Configurações do planejador e persistida no slice settings.
// Mesma origem: o shell e /questoes leem o localStorage do planejador.
export type CursorPreference = 'azul' | 'rosa' | 'system'

const SETTINGS_KEY = 'planejamed.settings'

export function readCursorPreference(storage: Pick<Storage, 'getItem'>): CursorPreference {
  try {
    const raw = storage.getItem(SETTINGS_KEY)
    const saved = raw ? JSON.parse(raw) : null
    if (saved && typeof saved.cursor === 'string') {
      if (saved.cursor === 'rosa' || saved.cursor === 'system') return saved.cursor
      if (saved.cursor === 'azul') return 'azul'
    }
  } catch { /* preferência ausente ou ilegível: usa o padrão */ }
  return 'azul'
}

export function applyCursorPreference(storage: Pick<Storage, 'getItem'>): void {
  if (typeof document === 'undefined') return
  document.documentElement.dataset.cursor = readCursorPreference(storage)
}

export function isCursorPreference(value: unknown): value is CursorPreference {
  return value === 'azul' || value === 'rosa' || value === 'system'
}
