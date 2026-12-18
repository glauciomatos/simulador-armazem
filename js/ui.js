// Pequenas ajudas de tela usadas pelo aluno e pelo painel.
export const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const dataBr = iso => (iso ? iso.split('-').reverse().join('/') : '');

let fecharAviso = null;
// Tela cheia verde (certo), vermelha (errado) ou cinza (orientação). Fecha com toque ou sozinha.
export function mostrarAviso(tipo, mensagens, ms = 2500) {
  const el = document.getElementById('aviso');
  const simbolo = { certo: '✓', errado: '✗', neutro: 'i' }[tipo];
  el.className = tipo;
  el.innerHTML = `<div class="simbolo" aria-hidden="true">${simbolo}</div>${mensagens.map(m => `<div>${esc(m)}</div>`).join('')}<div class="toque">Toque para continuar</div>`;
  el.hidden = false;
  if (navigator.vibrate) navigator.vibrate(tipo === 'errado' ? [120, 80, 120] : 60);
  return new Promise(resolve => {
    const fechar = () => { el.hidden = true; el.onclick = null; clearTimeout(t); fecharAviso = null; resolve(); };
    const t = setTimeout(fechar, tipo === 'errado' ? ms * 2 : ms);
    el.onclick = fechar;
    fecharAviso = fechar;
  });
}
export const avisoAberto = () => !document.getElementById('aviso').hidden;

export function abrirModal(html) {
  const m = document.getElementById('modal');
  m.innerHTML = `<div class="caixa" role="dialog" aria-modal="true">${html}</div>`;
  m.hidden = false;
  return m.querySelector('.caixa');
}
export function fecharModal() {
  const m = document.getElementById('modal');
  m.hidden = true; m.innerHTML = '';
}
export const modalAberto = () => !document.getElementById('modal').hidden;

export function novoId() {
  if (globalThis.crypto?.randomUUID) return crypto.randomUUID();
  return 'id-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
}
