'use strict'
function classify(tab, session) {
  const result = (category, confidence = 'alta') => ({category, confidence})
  const unknown = result('unknown', 'baixa')
  if (!tab || tab.incognito) return unknown
  let url
  try { url = new URL(tab.url) } catch { return unknown }
  if (!/^https?:$/.test(url.protocol)) return unknown
  if (url.origin === session.origin) return result(url.pathname.startsWith('/questoes') ? 'practice' : 'study')
  const host = url.hostname.replace(/^www\./, '')
  const is = domain => host === domain || host.endsWith('.' + domain)
  const search = /^(google\.(com|com\.br|pt|com\.ar|co\.uk)|bing\.com|duckduckgo\.com|search\.yahoo\.com)$/.test(host)
  const normalize = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().split(/[^a-z0-9]+/).filter(x => x.length >= 4 && !['para','como','sobre','aula','estudo','parte','entre','mais'].includes(x))
  const terms = new Set(normalize((search ? url.searchParams.get('q') || '' : '') + ' ' + url.pathname + ' ' + (tab.title || '')))
  const matches = s => normalize(s).some(t => terms.has(t))
  if (matches('calculadora calculator geogebra desmos')) return result('tool')
  const related = matches(session.subject + ' ' + session.discipline + ' ' + session.keywords.topic.join(' '))
  if (related && matches('exercícios questões simulado gabarito')) return result('practice','média')
  if (related) return result('study','média')
  if (search || is('scholar.google.com') || is('scholar.google.com.br')) return result('research','média')
  if (is('planejativo.com') || is('planejativo.com.br') || session.materialDomains.some(is)) return result('research','média')
  if (matches('matemática biologia química física geografia história sociologia literatura filosofia redação português')) return result('other','média')
  if (matches('enem vestibular videoaula apostila teorema exercícios educação') || /\.pdf$/i.test(url.pathname)) return result('research','média')
  if ((is('youtube.com') && url.pathname.startsWith('/shorts/') || is('instagram.com') && /^\/reels?\//.test(url.pathname) || is('tiktok.com') && url.pathname.includes('/video/')) && matches('humor comédia memes pegadinha fofoca gameplay')) return result('possible','média')
  return unknown
}
