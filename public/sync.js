/* ============================================================
   PlanejaMed 2026 — sync.js (ponte localStorage ↔ backend)
   Carregado após o núcleo e o auth.js.

   Estratégia: o localStorage continua sendo o cache local imediato
   (o app não perde velocidade nem funciona offline); o servidor é a
   fonte da verdade entre dispositivos. A cada mudança de estado o
   sync sobe as fatias alteradas (debounce de 1,2s); no login o sync
   baixa o que existe no servidor e mescla no estado local.
   ============================================================ */
'use strict';

const SYNC_ENABLED = (function () {
  // só sincroniza quando há backend de verdade (mesma origem, não file://)
  return location.protocol.startsWith('http') && !location.host.includes('127.0.0.1:8901');
})();
const SYNC_BASE = '';
const SYNC_SLICES = ['settings', 'subjects', 'reviews', 'plan', 'sessions', 'timer',
  'questions', 'pendingTests', 'essays', 'flashcards', 'notes', 'activity', 'meta'];

let syncTimer = null;
let syncing = false;
let lastSyncAt = 0;
let pendingSlices = new Set();

/* ---------- API de rede ---------- */
async function apiFetch(path, opts = {}) {
  const res = await fetch(SYNC_BASE + path, Object.assign({ credentials: 'same-origin' }, opts));
  const body = await res.json().catch(() => ({}));
  if (!res.ok && res.status !== 401) throw new Error(body.error || 'falha de rede');
  return { status: res.status, ok: res.ok, body };
}

/* ---------- login/logout via backend ---------- */
async function serverRegister({ login, name, password }) {
  return apiFetch('/api/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ login, name, password }),
  });
}
async function serverLogin({ login, password }) {
  return apiFetch('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ login, password }),
  });
}
async function serverLogout() {
  try { await apiFetch('/api/auth/logout', { method: 'POST' }); } catch {}
}
async function serverMe() {
  try { return await apiFetch('/api/auth/me'); } catch { return { ok: false, status: 0 }; }
}

/* ---------- download (login): baixa e mescla no cache local ---------- */
/* Escreve direto no prefixo da conta indicada pelo servidor: no momento
   do login a sessão local ainda não existe, então LS_PREFIX ainda aponta
   para o prefixo legado — usar LS_PREFIX aqui gravaria no lugar errado. */
function syncAccountPrefix(login) {
  return 'planejamed.u.' + login + '.';
}
async function syncPull() {
  if (!SYNC_ENABLED) return null;
  const res = await apiFetch('/api/data');
  if (!res.ok || !res.body.data) return null;
  const server = res.body.data;
  const login = res.body.login;
  const prefix = syncAccountPrefix(login);
  // espelha a sessão do servidor na sessão local (o prefixo de dados do
  // app depende dela: planejamed.u.<login>.*)
  try { localStorage.setItem('planejamed.auth.session.v1', JSON.stringify({ login, issuedAt: new Date().toISOString() })); } catch {}
  const empty = Object.keys(server).length === 0;
  if (empty) {
    // conta nova no servidor: sobe o cache local que já existia (dados
    // legados/migração) para o servidor pela primeira vez
    void syncPushAllAfter(prefix);
    return { login, at: Date.now(), pushed: true };
  }
  for (const k of SYNC_SLICES) {
    if (server[k] === undefined) continue;
    try { localStorage.setItem(prefix + k, JSON.stringify(server[k])); } catch {}
  }
  return { login, at: Date.now() };
}
/* Sobe tudo o que existir no prefixo indicado (login inicial de conta nova). */
async function syncPushAllAfter(prefix) {
  const slices = {};
  for (const k of SYNC_SLICES) {
    try { const v = JSON.parse(localStorage.getItem(prefix + k) || 'null'); if (v != null) slices[k] = v; } catch {}
  }
  if (!Object.keys(slices).length) return { ok: false };
  try {
    await apiFetch('/api/data', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ slices }) });
    lastSyncAt = Date.now();
    return { ok: true };
  } catch { return { ok: false }; }
}

/* ---------- upload: sobe as fatias alteradas ---------- */
function syncScheduleSlices(keys) {
  if (!SYNC_ENABLED) return;
  for (const k of keys) if (SYNC_SLICES.includes(k)) pendingSlices.add(k);
  if (syncTimer) clearTimeout(syncTimer);
  syncTimer = setTimeout(() => void syncFlush(), 1200);
}
async function syncFlush(useBeacon) {
  if (!SYNC_ENABLED || !pendingSlices.size || syncing) return;
  const slices = {};
  for (const k of pendingSlices) {
    try { slices[k] = JSON.parse(localStorage.getItem(LS_PREFIX + k) || 'null'); } catch {}
    if (slices[k] == null) delete slices[k];
  }
  pendingSlices.clear();
  if (!Object.keys(slices).length) return;
  if (useBeacon && navigator.sendBeacon) {
    // no pagehide: sem await disponível — beacon resolve
    navigator.sendBeacon('/api/data', new Blob([JSON.stringify({ slices })], { type: 'application/json' }));
    return;
  }
  syncing = true;
  try {
    await apiFetch('/api/data', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ slices }),
    });
    lastSyncAt = Date.now();
  } catch { /* offline: mantém no cache, tenta de novo na próxima mudança */ }
  finally { syncing = false; }
}
/* subida de tudo (usada após login e no botão 'Sincronizar agora') */
async function syncPushAll() {
  if (!SYNC_ENABLED) return { ok: false };
  pendingSlices = new Set(SYNC_SLICES);
  await syncFlush();
  return { ok: true, at: lastSyncAt };
}

/* ---------- gancho no store do núcleo ---------- */
/* O núcleo define setState/commitStoredPatch no script principal, que
   carrega DEPOIS deste arquivo — por isso o hook espera o núcleo ficar
   pronto (poll leve até existir, no máximo ~5s). */
(function hookStoreForSync() {
  const tryHook = () => {
    if (typeof setState !== 'function' || typeof getState !== 'function') return false;
    if (!setState.__pmSync) {
      const originalSet = setState;
      const wrappedSet = function (patch) {
        const result = originalSet.call(this, patch);
        syncScheduleSlices(Object.keys(patch || {}));
        return result;
      };
      wrappedSet.__pmSync = true;
      setState = wrappedSet;
    }
    if (typeof commitStoredPatch === 'function' && !commitStoredPatch.__pmSync) {
      const originalCommit = commitStoredPatch;
      const wrappedCommit = function (patch) {
        const result = originalCommit.call(this, patch);
        if (result) syncScheduleSlices(Object.keys(patch || {}));
        return result;
      };
      wrappedCommit.__pmSync = true;
      commitStoredPatch = wrappedCommit;
    }
    return true;
  };
  if (!tryHook()) {
    let tries = 0;
    const timer = setInterval(() => { if (tryHook() || ++tries > 50) clearInterval(timer); }, 100);
  }
})();

/* envia o que faltar quando a aba fecha */
window.addEventListener('pagehide', () => { void syncFlush(true); });
