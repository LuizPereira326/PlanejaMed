# PlanejaMed 2026

Plataforma de gerenciamento de estudos para o ENEM Medicina 2026 (Cronograma Planejativo): 568 assuntos, 14 disciplinas, 30 redações, revisões espaçadas, cronômetro, questões, flashcards e relatórios — com login por usuário e sincronização na nuvem.

## Estrutura

- `public/` — app estático (`index.html`, `planejamed-design.css`, `study-focus.js`) + `auth.js` (login/cadastro) e `sync.js` (sincronização das 13 fatias de estudo).
- `api/` — Vercel Functions: `health.js`, `auth/{register,login,logout,me}.js`, `data.js`.
- `lib/backend.js` — rotas da API (contas com scrypt + salt, sessões em cookie `pm_session` HttpOnly, dados por conta).
- `vercel.json` — headers de segurança (CSP em Report-Only, HSTS, nosniff, Permissions-Policy, X-Frame-Options).

## Armazenamento

Os dados ficam em um Vercel Blob privado (`planejamed-data`), conectado ao projeto Vercel `planejamed-github`:

- `planejamed/users.json` — contas (scrypt + salt)
- `planejamed/sessions.json` — tokens de sessão
- `planejamed/accounts/<login>.json` — fatias de estudo da conta

A autenticação no Blob usa OIDC do próprio projeto (`BLOB_STORE_ID` injetado pela conexão de storage), sem tokens estáticos.

## Deploy

O push na branch `main` dispara o deploy automático do projeto Vercel `planejamed-github` → https://planejamed-github.vercel.app.

## Versão anterior (Next.js + Mentor IA)

O app Next.js que ocupava esta branch foi preservado na branch `nextjs-mentor-archive` (commit `e1dcc42`), caso precise ser restaurado ou consultado.
