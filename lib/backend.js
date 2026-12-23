'use strict';
/* ============================================================
   PlanejaMed 2026 — API serverless (Vercel Functions)
   Mesmo contrato do backend local (server/server.js), mas com os
   dados em um Vercel Blob privado em vez de arquivos em disco:

   planejamed/users.json              → contas (scrypt + salt)
   planejamed/sessions.json           → tokens de sessão
   planejamed/accounts/<login>.json   → 13 fatias de estudo da conta
   ============================================================ */
const crypto = require('crypto');
const { get, put } = require('@vercel/blob');

const BLOB_ROOT = 'planejamed';
const USERS_PATH = BLOB_ROOT + '/users.json';
const SESSIONS_PATH = BLOB_ROOT + '/sessions.json';
const accountPath = (login) => BLOB_ROOT + '/accounts/' + login + '.json';

/* Mesmas fatias do frontend — o servidor só aceita essas chaves. */
const SLICES = ['settings', 'subjects', 'reviews', 'plan', 'sessions', 'timer',
  'questions', 'pendingTests', 'essays', 'flashcards', 'notes', 'activity', 'meta'];
const MAX_BODY = 3 * 1024 * 1024; // 3 MB por requisição

/* ---------- armazenamento (Vercel Blob privado) ---------- */
async function readDoc(pathname, fallback) {
  try {
    const result = await get(pathname, { access: 'private', useCache: false });
    if (!result || result.statusCode !== 200) return fallback;
    const text = await new Response(result.stream).text();
    return JSON.parse(text);
  } catch (err) {
    if (err && (err.name === 'BlobNotFoundError' || err.status === 404)) return fallback;
    throw err;
  }
}
async function writeDoc(pathname, value) {
  await put(pathname, JSON.stringify(value), {
    access: 'private',
    contentType: 'application/json',
    addRandomSuffix: false,
    allowOverwrite: true,
    cacheControlMaxAge: 60,
  });
}

/* ---------- helpers ---------- */
function hashPassword(password, salt) {
  return crypto.scryptSync(String(password), String(salt), 64).toString('hex');
}
function sameHash(a, b) {
  const ba = Buffer.from(String(a), 'hex');
  const bb = Buffer.from(String(b), 'hex');
  return ba.length === bb.length && crypto.timingSafeEqual(ba, bb);
}
function validLogin(login) { return typeof login === 'string' && /^[a-z0-9_.-]{3,32}$/.test(login); }
function validName(name) { return typeof name === 'string' && name.trim().length >= 2 && name.trim().length <= 60; }
function validPassword(pw) { return typeof pw === 'string' && pw.length >= 4 && pw.length <= 100; }
function newToken() { return crypto.randomBytes(32).toString('hex'); }
function profile(u) {
  return { login: u.login, name: u.name, createdAt: u.createdAt, lastLoginAt: u.lastLoginAt, loginCount: u.loginCount };
}
function sanitizeSlices(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return null;
  const out = {};
  for (const k of SLICES) if (input[k] !== undefined) out[k] = input[k];
  return Object.keys(out).length ? out : null;
}
function parseCookies(req) {
  const out = {};
  const raw = req.headers.cookie || '';
  for (const part of raw.split(';')) {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}
/* Cookie de sessão: na Vercel o app sempre roda em HTTPS, então o cookie
   vai com Secure + SameSite=None (também funciona quando o app é embutido
   em outro domínio). Em acesso HTTP direto usa SameSite=Lax. */
function sessionCookie(req, value, maxAge) {
  const proto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim().toLowerCase();
  const https = proto === 'https'
    || /^https:\/\//i.test(String(req.headers.origin || ''))
    || !!process.env.VERCEL;
  return `pm_session=${value}; Path=/; HttpOnly; ${https ? 'SameSite=None; Secure' : 'SameSite=Lax'}; Max-Age=${maxAge}`;
}
function readBody(req) {
  if (req.body !== undefined && req.body !== null) {
    if (Buffer.isBuffer(req.body)) {
      try { return Promise.resolve(JSON.parse(req.body.toString('utf8'))); } catch { return Promise.reject(Error('JSON inválido')); }
    }
    if (typeof req.body === 'string') {
      try { return Promise.resolve(JSON.parse(req.body)); } catch { return Promise.reject(Error('JSON inválido')); }
    }
    if (typeof req.body === 'object') return Promise.resolve(req.body);
  }
  return new Promise((resolve, reject) => {
    let size = 0, chunks = [];
    req.on('data', (c) => { size += c.length; if (size > MAX_BODY) { reject(Error('corpo grande demais')); req.destroy(); return; } chunks.push(c); });
    req.on('end', () => {
      try { resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {}); }
      catch { reject(Error('JSON inválido')); }
    });
    req.on('error', reject);
  });
}

/* ---------- API ---------- */
async function handleApi(req, res) {
  const method = req.method;
  let pathname = '/';
  try { pathname = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch {}

  const origin = req.headers.origin || null;
  const reqHost = String(req.headers['x-forwarded-host'] || req.headers.host || '').toLowerCase();
  let originHost = '';
  try { originHost = origin ? new URL(origin).host.toLowerCase() : ''; } catch {}
  // O app sempre chama a API por URLs relativas (mesma origem); chamadas de
  // outra origem são recusadas para impedir CSRF com o cookie de sessão.
  const sameOrigin = !origin || originHost === reqHost;

  const send = (status, obj, extraHeaders) => {
    res.writeHead(status, Object.assign({
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    }, extraHeaders || {}));
    res.end(JSON.stringify(obj));
  };

  if (method === 'OPTIONS') {
    res.writeHead(204, { 'Allow': 'GET,POST,PUT,OPTIONS' });
    res.end();
    return;
  }
  if (!sameOrigin) return send(403, { ok: false, error: 'Origem não permitida.' });

  // leitura preguiçosa: cada documento só é baixado do Blob quando a rota precisa
  let users = null, sessions = null;
  const getUsers = async () => { if (!users) users = await readDoc(USERS_PATH, {}); return users; };
  const getSessions = async () => { if (!sessions) sessions = await readDoc(SESSIONS_PATH, {}); return sessions; };
  const currentUser = async () => {
    const token = parseCookies(req)['pm_session'];
    if (!token) return null;
    const ses = await getSessions();
    if (!ses[token]) return null;
    const us = await getUsers();
    const u = us[ses[token].login];
    return u ? { token, user: u } : null;
  };

  if (method === 'GET' && pathname === '/api/health') {
    return send(200, { ok: true, app: 'PlanejaMed 2026', serverTime: new Date().toISOString() });
  }

  if (method === 'POST' && (pathname === '/api/auth/register' || pathname === '/api/auth/login')) {
    const body = await readBody(req).catch(() => null);
    if (!body) return send(400, { ok: false, error: 'Requisição inválida.' });
    const login = typeof body.login === 'string' ? body.login.trim().toLowerCase() : '';
    const password = body.password;
    const us = await getUsers();

    if (pathname === '/api/auth/register') {
      if (!validLogin(login)) return send(400, { ok: false, error: 'Usuário inválido: 3 a 32 caracteres (minúsculas, números, ponto, hífen ou underline).' });
      if (us[login]) return send(409, { ok: false, error: 'Este usuário já existe. Escolha outro.' });
      if (!validName(body.name)) return send(400, { ok: false, error: 'Informe seu nome (2 a 60 caracteres).' });
      if (!validPassword(password)) return send(400, { ok: false, error: 'Senha inválida: use entre 4 e 100 caracteres.' });
      const salt = crypto.randomBytes(16).toString('hex');
      us[login] = {
        login, name: body.name.trim(), salt,
        hash: hashPassword(password, salt),
        createdAt: new Date().toISOString(), lastLoginAt: null, loginCount: 0,
      };
      await writeDoc(USERS_PATH, us);
      await writeDoc(accountPath(login), {}); // conta nova nasce vazia; o cliente sobe o que tiver
    } else {
      const u = us[login];
      if (!u || !sameHash(hashPassword(password, u.salt), u.hash)) return send(401, { ok: false, error: 'Usuário ou senha incorretos.' });
    }

    const u = us[login];
    const ses = await getSessions();
    const token = newToken();
    ses[token] = { login: u.login, issuedAt: new Date().toISOString() };
    u.lastLoginAt = ses[token].issuedAt;
    u.loginCount = (u.loginCount || 0) + 1;
    await Promise.all([writeDoc(SESSIONS_PATH, ses), writeDoc(USERS_PATH, us)]);
    return send(200, { ok: true, user: profile(u) }, { 'Set-Cookie': sessionCookie(req, token, 31536000) });
  }

  if (pathname === '/api/auth/logout' && (method === 'POST' || method === 'GET')) {
    const cur = await currentUser();
    if (cur) {
      const ses = await getSessions();
      delete ses[cur.token];
      await writeDoc(SESSIONS_PATH, ses);
    }
    return send(200, { ok: true }, { 'Set-Cookie': sessionCookie(req, '', 0) });
  }

  if (method === 'GET' && pathname === '/api/auth/me') {
    const cur = await currentUser();
    if (!cur) return send(401, { ok: false, error: 'Sem sessão ativa.' });
    return send(200, { ok: true, user: profile(cur.user) });
  }

  if (pathname === '/api/data') {
    const cur = await currentUser();
    if (!cur) return send(401, { ok: false, error: 'Sem sessão ativa.' });
    if (method === 'GET') {
      const data = await readDoc(accountPath(cur.user.login), {});
      return send(200, { ok: true, login: cur.user.login, data: data || {} });
    }
    if (method === 'PUT' || method === 'POST') { // POST aceita sendBeacon (pagehide)
      const body = await readBody(req).catch(() => null);
      const slices = sanitizeSlices(body && body.slices);
      if (!slices) return send(400, { ok: false, error: 'Nenhuma fatia válida recebida.' });
      const current = (await readDoc(accountPath(cur.user.login), {})) || {};
      await writeDoc(accountPath(cur.user.login), Object.assign(current, slices));
      return send(200, { ok: true, saved: Object.keys(slices).length });
    }
  }

  return send(404, { ok: false, error: 'Rota não encontrada.' });
}

module.exports = { handleApi };
