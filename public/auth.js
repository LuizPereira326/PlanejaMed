/* ============================================================
   PlanejaMed 2026 — módulo de autenticação (login multiusuário)
   Contas locais no navegador (localStorage + hash com salt).
   Cada conta isola seus dados de estudo via prefixo próprio.
   ============================================================ */
'use strict';

const AUTH_KEY_USERS = 'planejamed.auth.users.v1';    // login -> registro da conta
const AUTH_KEY_SESSION = 'planejamed.auth.session.v1'; // sessão atual {login, issuedAt}

/* ---------- utilidades de hash ----------
   Hash local determinístico com salt aleatório. Não é criptografia de
   nível bancário — e não precisa ser: tudo fica no próprio navegador.
   O objetivo é nunca guardar a senha em texto puro e obter o mesmo
   resultado em qualquer contexto (http, https ou file://). */
function authRandomId() {
  const bytes = new Uint8Array(16);
  if (self.crypto && self.crypto.getRandomValues) {
    self.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 16; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  return Array.from(bytes).map(b => b.toString(16).padStart(2, '0')).join('');
}
function authPasswordHash(password, salt) {
  // FNV-1a 32 bits em três variantes com misturas distintas + mix final (mesmo algoritmo sempre)
  const payload = String(salt) + '::' + String(password);
  let h1 = 0x811c9dc5, h2 = 0x01000193, h3 = 0x9e3779b9;
  for (let i = 0; i < payload.length; i++) {
    const byte = payload.charCodeAt(i) & 0xff;
    h1 = ((h1 ^ byte) * 0x01000193) >>> 0;
    h2 = ((h2 + byte) * 31 + (byte << 3)) >>> 0;
    h3 = ((h3 ^ (byte << 1)) + 0x9e3779b9) >>> 0;
  }
  const mix = ((h1 ^ h2 ^ h3) * 0x85ebca6b) >>> 0;
  return [h1, h2, h3, mix].map(w => ('0000000' + w.toString(16)).slice(-8)).join('');
}

/* ---------- validação de campos ---------- */
function authValidLogin(login) {
  // logins são guardados em minúsculas; a-z, 0-9, ponto, hífen e underline, 3-32 caracteres
  return typeof login === 'string' && /^[a-z0-9_.-]{3,32}$/.test(login);
}
function authValidName(name) {
  return typeof name === 'string' && name.trim().length >= 2 && name.trim().length <= 60;
}
function authValidPassword(pw) {
  return typeof pw === 'string' && pw.length >= 4 && pw.length <= 100;
}

/* ---------- acesso às contas ---------- */
function authUsers() {
  try { return JSON.parse(localStorage.getItem(AUTH_KEY_USERS) || '{}') || {}; } catch { return {}; }
}
function authSaveUsers(users) {
  localStorage.setItem(AUTH_KEY_USERS, JSON.stringify(users));
}
function authSession() {
  try { return JSON.parse(localStorage.getItem(AUTH_KEY_SESSION) || 'null'); } catch { return null; }
}
function authSessionUser() {
  const sess = authSession();
  if (!sess || typeof sess.login !== 'string') return null;
  return authUsers()[sess.login] || null;
}

/* ---------- prefixo de dados por usuário ----------
   A conta 'aluna' guarda seus dados em 'planejamed.u.aluna.settings', etc.
   O modo convidado usa o prefixo legado 'planejamed.' (dados de antes
   do login existir continuam funcionando sem conta). */
function authDataPrefix(login) {
  return 'planejamed.u.' + login + '.';
}
const AUTH_LEGACY_PREFIX = 'planejamed.';
const LEGACY_SLICES_FOR_MIGRATION = ['settings', 'subjects', 'reviews', 'plan', 'sessions', 'timer', 'questions', 'pendingTests', 'essays', 'flashcards', 'notes', 'activity', 'meta'];
const LEGACY_PRACTICE_PREFIXES = ['planejamed:practice-result:v1:', 'planejamed:practice-session:v1:'];
function authPracticePrefixes(prefix) {
  // prefixo de fatias 'planejamed.u.aluna.' -> prefixos de prática 'planejamed.u.aluna:practice-...:'
  const base = prefix.replace(/\.$/, ':');
  return { result: base + 'practice-result:v1:', session: base + 'practice-session:v1:' };
}

/* ---------- migração de dados legados ---------- */
/* Move os dados que existiam no prefixo legado (sem conta) para a conta
   indicada, na primeira vez que essa conta faz login. Copia primeiro e
   só remove do legado o que foi confirmado como gravado na conta.
   A parte sincrona (localStorage) roda no login; as imagens IndexedDB
   são copiadas em segundo plano e o legado é limpo após a cópia. */
function authMigrateLegacyDataSync(login) {
  const target = authDataPrefix(login);
  const moved = [];
  for (const slice of LEGACY_SLICES_FOR_MIGRATION) {
    const srcKey = AUTH_LEGACY_PREFIX + slice;
    const raw = localStorage.getItem(srcKey);
    if (raw == null) continue;
    localStorage.setItem(target + slice, raw);
    if (localStorage.getItem(target + slice) === raw) moved.push(srcKey);
  }
  // sessões/questões em andamento (chaves por id)
  const prefixMoves = [];
  const targetPractice = authPracticePrefixes(target);
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (!key) continue;
    for (const p of LEGACY_PRACTICE_PREFIXES) {
      if (key.startsWith(p)) {
        const raw = localStorage.getItem(key);
        const suffix = key.slice(p.length);
        const finalKey = p === LEGACY_PRACTICE_PREFIXES[0] ? targetPractice.result + suffix : targetPractice.session + suffix;
        localStorage.setItem(finalKey, raw);
        if (localStorage.getItem(finalKey) === raw) prefixMoves.push(key);
      }
    }
  }
  // só limpa o que foi confirmado
  for (const key of moved) localStorage.removeItem(key);
  for (const key of prefixMoves) localStorage.removeItem(key);
  // imagens: copia em segundo plano; o legado só é apagado quando a cópia confirma
  void authMigrateLegacyImages(login, moved.length + prefixMoves.length);
  return { moved: moved.length + prefixMoves.length, imagesPending: true };
}
async function authMigrateLegacyImages(login, movedCount) {
  let imagesCopied = false;
  try { imagesCopied = await authCopyLegacyImages(login); } catch { imagesCopied = false; }
  if (imagesCopied) { try { await authClearLegacyImages(); } catch {} }
  return { moved: movedCount, imagesCopied };
}
/* Copia as imagens do banco legado 'planejamed.flashcard-images' para o banco
   por usuário 'planejamed.flashcard-images.<login>'. */
function authCopyLegacyImages(login) {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') { reject(Error('IndexedDB indisponível')); return; }
    const src = indexedDB.open('planejamed.flashcard-images', 1);
    let blocked = false;
    src.onblocked = () => { blocked = true; reject(Error('bloqueado')); };
    src.onerror = () => reject(Error('falha ao abrir banco legado'));
    src.onsuccess = () => {
      const db = src.result;
      if (blocked) { db.close(); return; }
      try {
        const tx = db.transaction('faces', 'readonly');
        const store = tx.objectStore('faces');
        const getAll = store.getAll();
        const keysReq = store.getAllKeys();
        tx.oncomplete = () => {
          db.close();
          const entries = getAll.result || [];
          const keys = keysReq.result || [];
          if (!keys.length) { resolve(false); return; }
          const dst = indexedDB.open('planejamed.flashcard-images.' + login, 1);
          dst.onupgradeneeded = () => { if (!dst.result.objectStoreNames.contains('faces')) dst.result.createObjectStore('faces'); };
          dst.onerror = () => resolve(false);
          dst.onsuccess = () => {
            const db2 = dst.result;
            try {
              const tx2 = db2.transaction('faces', 'readwrite');
              const store2 = tx2.objectStore('faces');
              keys.forEach((k, i) => store2.put(entries[i], k));
              tx2.oncomplete = () => { db2.close(); resolve(true); };
              tx2.onerror = () => { db2.close(); resolve(false); };
            } catch (e) { db2.close(); resolve(false); }
          };
        };
        tx.onerror = () => { db.close(); reject(Error('falha ao ler imagens legadas')); };
      } catch (e) { db.close(); reject(e); }
    };
  });
}
function authClearLegacyImages() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') { reject(Error('IndexedDB indisponível')); return; }
    const req = indexedDB.deleteDatabase('planejamed.flashcard-images');
    req.onsuccess = req.onblocked = () => resolve(true);
    req.onerror = () => reject(Error('falha ao apagar banco legado'));
  });
}

/* ---------- registro / login / logout ---------- */
function authRegister({ login, name, password }) {
  const users = authUsers();
  const loginNorm = typeof login === 'string' ? login.trim().toLowerCase() : login;
  if (!authValidLogin(loginNorm)) return { ok: false, error: 'Usuário inválido: use 3 a 32 caracteres (letras minúsculas, números, ponto, hífen ou underline).' };
  if (users[loginNorm]) return { ok: false, error: 'Este usuário já existe. Escolha outro.' };
  if (!authValidName(name)) return { ok: false, error: 'Informe seu nome (2 a 60 caracteres).' };
  if (!authValidPassword(password)) return { ok: false, error: 'Senha inválida: use entre 4 e 100 caracteres.' };
  const salt = authRandomId();
  const hash = authPasswordHash(password, salt);
  users[loginNorm] = {
    login: loginNorm, name: name.trim(), salt, hash,
    createdAt: new Date().toISOString(),
    lastLoginAt: null, loginCount: 0,
    accountPrefix: authDataPrefix(loginNorm),
  };
  try { authSaveUsers(users); } catch { return { ok: false, error: 'Não foi possível gravar a conta (armazenamento cheio?).' }; }
  return authLogin({ login: loginNorm, password });
}
function authLogin({ login, password }) {
  const users = authUsers();
  const loginNorm = typeof login === 'string' ? login.trim().toLowerCase() : login;
  const u = users[loginNorm];
  if (!u) return { ok: false, error: 'Usuário não encontrado.' };
  const hash = authPasswordHash(password, u.salt);
  if (hash !== u.hash) return { ok: false, error: 'Senha incorreta.' };
  // registra a sessão
  const session = { login: u.login, issuedAt: new Date().toISOString() };
  try { localStorage.setItem(AUTH_KEY_SESSION, JSON.stringify(session)); } catch { return { ok: false, error: 'Não foi possível iniciar a sessão.' }; }
  // migra dados legados (primeiro login da conta nesta máquina) e atualiza estatísticas
  const migration = authMigrateLegacyDataSync(u.login);
  users[u.login].lastLoginAt = session.issuedAt;
  users[u.login].loginCount = (users[u.login].loginCount || 0) + 1;
  authSaveUsers(users);
  return { ok: true, user: users[u.login], migration, session };
}
function authLogout() {
  localStorage.removeItem(AUTH_KEY_SESSION);
}

/* ---------- modo convidado (acesso sem conta) ----------
   Mantém o comportamento de antes do login existir: dados no prefixo
   legado. Aparece como opção discreta na tela de login. */
function authGuestSession() {
  const session = { login: null, guest: true, issuedAt: new Date().toISOString() };
  try { localStorage.setItem(AUTH_KEY_SESSION, JSON.stringify(session)); } catch { return null; }
  return session;
}
