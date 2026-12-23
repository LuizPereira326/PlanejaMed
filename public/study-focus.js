/* ============================================================
   PlanejaMed 2026 — study-focus.js (modo foco)
   Módulo carregado após o núcleo: define FocusSettings, usado na
   página de Configurações. Oferece bloqueio de distrações durante
   as sessões de estudo: oculta o menu lateral, agrega notificações
   e mostra um aviso quando a aba perde o foco em sessão ativa.
   ============================================================ */
'use strict';

/* Estado do modo foco persistido junto das configurações da conta. */
const FOCUS_KEY = 'focusMode';            // campo booleano dentro de settings (via setState)
const FOCUS_FLAG = LS_PREFIX + 'focus-session'; // marca sessão de foco ativa

function focusModeOn() {
  try { return JSON.parse(localStorage.getItem(LS_PREFIX + 'settings') || '{}').focusMode === true; } catch { return false; }
}
function focusSessionActive() {
  return localStorage.getItem(FOCUS_FLAG) === '1';
}
function focusSessionBegin() {
  try { localStorage.setItem(FOCUS_FLAG, '1'); } catch {}
  applyFocusChrome();
}
function focusSessionEnd() {
  localStorage.removeItem(FOCUS_FLAG);
  applyFocusChrome();
}
/* Aplica/remove o modo foco na interface (classe no body). */
function applyFocusChrome() {
  document.body.classList.toggle('focus-on', focusSessionActive());
}

/* Aviso suave quando a aba sai do foco durante uma sessão ativa. */
window.addEventListener('blur', () => {
  if (focusSessionActive() && typeof toast === 'function') {
    toast('Modo foco ativo — a aba perdeu o foco. Volte ao estudo!');
  }
});
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') applyFocusChrome();
});

/* Hook nos pontos de início/fim de sessão do cronômetro do núcleo.
   O núcleo define startTimer/finishTimer/discardTimer; empacotamos para
   ativar o modo foco automaticamente quando o usuário ligou 'focusMode'. */
(function wrapTimerForFocus() {
  if (typeof startTimer === 'function') {
    const originalStart = startTimer;
    startTimer = function (...args) {
      const result = originalStart.apply(this, args);
      if (result !== false && focusModeOn()) focusSessionBegin();
      return result;
    };
  }
  for (const name of ['finishTimer', 'discardTimer']) {
    const original = window[name] || self[name];
    if (typeof original !== 'function') continue;
    const wrapped = function (...args) {
      const result = original.apply(this, args);
      focusSessionEnd();
      return result;
    };
    try { Object.defineProperty(self, name, { value: wrapped, writable: true, configurable: true }); } catch {}
  }
})();

/* Painel de configuração do modo foco (usado em Configurações). */
function FocusSettings() {
  const s = (typeof useStore === 'function') ? useStore() : null;
  const cfg = s ? s.settings : {};
  const on = cfg.focusMode === true;
  const toggle = () => {
    if (typeof updateSettings !== 'function') return;
    updateSettings({ focusMode: !on });
  };
  return html`<div class="card card-pad" style=${{ marginBottom: '14px' }}>
    <div class="card-title">${Icon('target', 13)} Modo foco</div>
    <div class="list-row"><div class="grow small">Ocultar o menu e avisar quando a aba perder o foco durante sessões de estudo (cronômetro ativo)</div>
      <button class=${'switch' + (on ? ' on' : '')} aria-label="Modo foco" onClick=${toggle}></button></div>
    <div class="small faint" style=${{ marginTop: '8px' }}>Ativo apenas enquanto o cronômetro roda. Não bloqueia sites externos — apenas reduz distrações dentro do PlanejaMed.</div>
  </div>`;
}

/* CSS essencial do modo foco (injetado uma vez). */
(function injectFocusStyles() {
  const style = document.createElement('style');
  style.textContent = `
    body.focus-on .sidebar { display: none; }
    body.focus-on .app { min-height: 100vh; }
    body.focus-on .content { max-width: 860px; }
    body.focus-on .topbar { opacity: .55; transition: opacity .2s; }
    body.focus-on .topbar:hover { opacity: 1; }
  `;
  document.head.appendChild(style);
  applyFocusChrome();
})();
