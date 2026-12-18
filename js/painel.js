// Painel do instrutor: preparar a aula, imprimir etiquetas, acompanhar ao vivo e ver o relatório.
import { API_URL } from './config.js';
import { criarApi, criarApiLocal } from './api.js';
import { gerarCenario, CATALOGO } from './core/cenario.js';
import { aplicarLeituras } from './core/regras.js';
import { calcularNota, PESOS_PADRAO, NOMES_ERRO } from './core/nota.js';
import { gerarPdfEtiquetas } from './etiquetas.js';
import { esc, mostrarAviso } from './ui.js';

const app = document.getElementById('app');
const api = API_URL ? criarApi({ url: API_URL }) : criarApiLocal();
const AVISO_DEMO = api.local ? '<p class="explica"><strong>Modo demonstração:</strong> os dados ficam só neste aparelho. Para a turma com vários celulares, use a versão publicada com a planilha.</p>' : '';
const CHAVE_SENHA = 'simwms_senha';
const NOME_ETAPA = { agendar: 'Agendar', documentos: 'Documentos', conferir: 'Conferir carga', enderecar: 'Endereçar', separar: 'Separar', expedir: 'Expedir', canhoto: 'Canhoto', fim: 'Concluída' };
const PROBLEMAS = [
  ['qtd_divergente', 'Quantidade divergente na nota'], ['avaria', 'Caixa avariada'], ['vencido', 'Produto vencido'],
  ['fora_do_pedido', 'Produto fora do pedido de compra'], ['endereco_ocupado', 'Endereço ocupado'], ['pedido_urgente', 'Pedido urgente'],
];
const virgula = n => String(n).replace('.', ',');

let senha = api.local ? 'local' : sessionStorage.getItem(CHAVE_SENHA);
let aba = 'preparar';
let timer = null;
let dados = { cenarios: [], porId: {} };
const cache = {}; // por cenário: { cursor, leituras } — baixa só as linhas novas

// ---------- Login ----------
function telaLogin(erro = '') {
  app.innerHTML = `<h1>Painel do instrutor</h1>
    <label for="senha">Senha do painel</label>
    <input id="senha" type="password" autocomplete="current-password" style="max-width:360px">
    ${erro ? `<p class="erro-form">${esc(erro)}</p>` : ''}
    <div class="botoes" style="max-width:360px"><button class="principal" id="entrar">Entrar</button></div>`;
  const entrar = async () => {
    const s = app.querySelector('#senha').value;
    try {
      const r = await api.admin('login', s);
      if (!r?.ok) return telaLogin('Senha incorreta.');
      senha = s; sessionStorage.setItem(CHAVE_SENHA, s); render();
    } catch { telaLogin('Sem conexão com a planilha. Confira a internet e o endereço em config.js.'); }
  };
  app.querySelector('#entrar').onclick = entrar;
  app.querySelector('#senha').onkeydown = e => { if (e.key === 'Enter') entrar(); };
}

// ---------- Dados ----------
async function carregar() {
  const r = await api.buscarCenarios();
  const cenarios = (r?.cenarios ?? []).sort((a, b) => a.grupo - b.grupo);
  const porId = {};
  await Promise.all(cenarios.map(async meta => {
    const cc = (cache[meta.id] ??= { cursor: 0, leituras: [] });
    const lr = await api.buscarLeituras(meta.id, cc.cursor);
    if (lr?.ok) {
      const vistos = new Set(cc.leituras.map(l => l.id));
      for (const l of lr.leituras) if (!vistos.has(l.id)) cc.leituras.push(l);
      if (Number.isFinite(lr.proximo)) cc.cursor = lr.proximo;
    }
    const cen = gerarCenario(meta);
    const leituras = cc.leituras;
    const estado = aplicarLeituras(cen, leituras);
    porId[meta.id] = { meta, cen, leituras, estado, nota: calcularNota(cen, estado, leituras, meta.pesos ?? PESOS_PADRAO) };
  }));
  dados = { cenarios, porId };
}

// ---------- Abas ----------
function cabecalho() {
  const abas = [['preparar', 'Preparar aula'], ['etiquetas', 'Etiquetas'], ['vivo', 'Ao vivo'], ['relatorio', 'Relatório']];
  return `<div class="topo"><strong>Simulador de Armazém — Painel do instrutor</strong><button id="sair">Sair</button></div>
    ${AVISO_DEMO}<nav class="abas">${abas.map(([k, n]) => `<button data-aba="${k}" class="${aba === k ? 'escolhido' : ''}">${n}</button>`).join('')}</nav>`;
}

function telaPreparar(msg = '') {
  return `<h1>Preparar aula</h1>
    <p>Ao liberar, o sistema cria uma operação nova para cada grupo e encerra a anterior.</p>
    <div class="linha">
      <div><label for="nivel">Nível</label><select id="nivel">
        <option value="1">1 — sem problemas</option><option value="2" selected>2 — 1 ou 2 problemas</option><option value="3">3 — vários problemas + pedido urgente</option></select></div>
      <div><label for="regra">Regra de endereçamento</label><select id="regra">
        <option value="dedicada">Dedicada (endereço fixo por produto)</option><option value="categoria">Por categoria</option><option value="aleatoria">Aleatória</option></select></div>
      <div><label for="grupos">Quantos grupos</label><select id="grupos"><option>1</option><option>2</option><option selected>3</option></select></div>
      <div><label for="tempo">Tempo da rodada (min)</label><input id="tempo" type="number" min="10" max="240" value="90"></div>
    </div>
    <h2>Problemas para plantar</h2>
    <p>Marque os que quiser. Sem nenhum marcado, o sistema sorteia de acordo com o nível (os mesmos para todos os grupos).</p>
    ${PROBLEMAS.map(([k, n]) => `<label class="check"><input type="checkbox" value="${k}" class="prob"> ${n}</label>`).join('')}
    <h2>Pesos da nota sugerida</h2>
    <div class="linha">
      <div><label for="p-ac">Peso da acuracidade</label><input id="p-ac" type="number" min="0" max="100" value="${PESOS_PADRAO.acuracidade}"></div>
      <div><label for="p-pr">Peso dos problemas descobertos</label><input id="p-pr" type="number" min="0" max="100" value="${PESOS_PADRAO.problemas}"></div>
      <div><label for="p-te">Peso do tempo</label><input id="p-te" type="number" min="0" max="100" value="${PESOS_PADRAO.tempo}"></div>
    </div>
    ${msg ? `<p class="${msg.startsWith('Aula liberada') ? 'ok-txt' : 'erro-form'}">${esc(msg)}</p>` : ''}
    <div class="botoes" style="max-width:420px"><button class="principal" id="liberar">Liberar aula</button>
    ${dados.cenarios.length ? '<button id="encerrar">Encerrar aula atual</button>' : ''}</div>`;
}

async function liberar() {
  const v = id => app.querySelector(id).value;
  const nivel = Number(v('#nivel')), regra = v('#regra'), grupos = Number(v('#grupos')), tempoMin = Number(v('#tempo'));
  const pesos = { acuracidade: Number(v('#p-ac')), problemas: Number(v('#p-pr')), tempo: Number(v('#p-te')) };
  if (Object.values(pesos).some(n => !Number.isFinite(n) || n < 0) || pesos.acuracidade + pesos.problemas + pesos.tempo !== 100) {
    return renderConteudo(telaPreparar('Os pesos precisam somar 100.'));
  }
  if (!(tempoMin >= 10)) return renderConteudo(telaPreparar('O tempo precisa ser de pelo menos 10 minutos.'));
  const semente = new Date().toISOString().slice(0, 16).replace(/\D/g, '') + Math.random().toString(36).slice(2, 6);
  let problemas = [...app.querySelectorAll('.prob:checked')].map(x => x.value);
  if (!problemas.length) problemas = gerarCenario({ grupo: 1, nivel, regra, semente }).problemas.map(p => p.tipo);
  const cenarios = [1, 2, 3].slice(0, grupos).map(g => ({ id: `${semente}-G${g}`, grupo: g, nivel, regra, semente, problemas, tempoMin }));
  try {
    const r = await api.admin('criarCenarios', senha, { cenarios, pesos });
    if (!r?.ok) return r?.erro === 'senha' ? sairPorSenha() : renderConteudo(telaPreparar('A planilha recusou o pedido. Tente de novo.'));
    await carregar();
    renderConteudo(telaPreparar(`Aula liberada para ${grupos} grupo(s). Agora baixe as etiquetas na aba "Etiquetas".`));
  } catch { renderConteudo(telaPreparar('Sem conexão com a planilha. Tente de novo.')); }
}

function telaEtiquetas() {
  if (!dados.cenarios.length) return '<h1>Etiquetas</h1><p>Libere uma aula primeiro, na aba "Preparar aula".</p>';
  const c0 = dados.cenarios[0];
  return `<h1>Etiquetas</h1>
    <p>Aula atual: nível ${c0.nivel}, regra ${esc(c0.regra)}, ${dados.cenarios.length} grupo(s).</p>
    <p>O PDF tem, para cada grupo: folha do instrutor (com os problemas plantados), mapa de endereços, etiquetas de endereço, etiquetas de caixa e os documentos. Imprima em A4, sem "ajustar à página".</p>
    <div class="botoes" style="max-width:420px"><button class="principal" id="pdf">Baixar PDF</button></div>`;
}

function baixarPdf() {
  const cens = dados.cenarios.map(m => dados.porId[m.id].cen);
  const doc = gerarPdfEtiquetas(cens);
  doc.save(`etiquetas-${dados.cenarios[0].semente}.pdf`);
}

function telaVivo() {
  if (!dados.cenarios.length) return '<h1>Ao vivo</h1><p>Nenhuma aula liberada.</p>';
  return `<h1>Ao vivo</h1><p class="carregando">Atualiza a cada 5 segundos.</p><div class="grade">${dados.cenarios.map(m => {
    const d = dados.porId[m.id]; const e = d.estado; const n = d.nota;
    const erros = Object.values(n.errosPorTipo).reduce((a, b) => a + b, 0);
    const alunos = Object.keys(n.leiturasPorAluno);
    return `<div class="cartao"><h2>Grupo ${m.grupo}</h2>
      <p><strong>Etapa:</strong> ${NOME_ETAPA[e.etapa]}</p>
      <p>Leituras avaliadas: ${n.total} · <span class="${erros ? 'nao-txt' : ''}">Erros: ${erros}</span></p>
      <p>Problemas descobertos: ${n.problemasDescobertos} de ${n.problemasPlantados}</p>
      <p>Acuracidade: ${virgula(n.acuracidade)}% · ${n.minutos} min</p>
      <p>Alunos: ${alunos.length ? esc(alunos.join(', ')) : '—'}</p></div>`;
  }).join('')}</div>`;
}

function telaRelatorio() {
  if (!dados.cenarios.length) return '<h1>Relatório</h1><p>Nenhuma aula liberada.</p>';
  const linhas = dados.cenarios.map(m => {
    const { estado: e, nota: n } = dados.porId[m.id];
    return `<tr><td><strong>Grupo ${m.grupo}</strong></td><td>${NOME_ETAPA[e.etapa]}</td><td>${virgula(n.acuracidade)}% (${n.certas}/${n.total})</td>
      <td>${virgula(n.pontos.acuracidade)}</td><td>${virgula(n.pontos.problemas)}</td><td>${virgula(n.pontos.tempo)}</td><td><strong>${n.nota}</strong></td></tr>`;
  }).join('');
  const detalhes = dados.cenarios.map(m => {
    const n = dados.porId[m.id].nota;
    const erros = Object.entries(n.errosPorTipo).map(([k, q]) => `${esc(NOMES_ERRO[k] ?? k)}: ${q}`).join(' · ') || 'nenhum';
    const alunos = Object.entries(n.leiturasPorAluno).map(([a, q]) => `${esc(a)} (${q})`).join(', ') || '—';
    return `<div class="cartao"><h2>Grupo ${m.grupo}</h2><p><strong>Erros por tipo:</strong> ${erros}</p>
      <p><strong>Leituras por aluno:</strong> ${alunos}</p><p><strong>Feedback:</strong> ${esc(n.feedback)}</p></div>`;
  }).join('');
  return `<h1>Relatório</h1>
    <p>A nota é sugerida: você revisa e decide a nota final de cada grupo.</p>
    <table><tr><th>Grupo</th><th>Etapa</th><th>Acuracidade</th><th>Pts acuracidade</th><th>Pts problemas</th><th>Pts tempo</th><th>Nota sugerida</th></tr>${linhas}</table>
    ${detalhes}
    <div class="botoes" style="max-width:420px"><button id="csv">Baixar relatório (CSV)</button></div>`;
}

function baixarCsv() {
  const q = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const linhas = [['Grupo', 'Etapa', 'Acuracidade (%)', 'Leituras certas', 'Leituras avaliadas', 'Problemas descobertos', 'Problemas plantados', 'Minutos', 'Pts acuracidade', 'Pts problemas', 'Pts tempo', 'Nota sugerida', 'Erros por tipo', 'Leituras por aluno', 'Feedback']];
  for (const m of dados.cenarios) {
    const { estado: e, nota: n } = dados.porId[m.id];
    linhas.push([m.grupo, NOME_ETAPA[e.etapa], virgula(n.acuracidade), n.certas, n.total, n.problemasDescobertos, n.problemasPlantados, n.minutos,
      virgula(n.pontos.acuracidade), virgula(n.pontos.problemas), virgula(n.pontos.tempo), n.nota,
      Object.entries(n.errosPorTipo).map(([k, v]) => `${NOMES_ERRO[k] ?? k}: ${v}`).join('; '),
      Object.entries(n.leiturasPorAluno).map(([k, v]) => `${k}: ${v}`).join('; '), n.feedback]);
  }
  const csv = '\uFEFF' + linhas.map(l => l.map(q).join(';')).join('\r\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  a.download = `relatorio-${dados.cenarios[0].semente}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

// ---------- Render ----------
function renderConteudo(html) {
  app.innerHTML = cabecalho() + html;
  if (api.local) app.querySelector('#sair').hidden = true;
  app.querySelector('#sair').onclick = () => { sessionStorage.removeItem(CHAVE_SENHA); senha = null; clearTimeout(timer); telaLogin(); };
  app.querySelectorAll('[data-aba]').forEach(b => b.onclick = () => { aba = b.dataset.aba; render(); });
  app.querySelector('#liberar')?.addEventListener('click', liberar);
  app.querySelector('#encerrar')?.addEventListener('click', encerrar);
  app.querySelector('#pdf')?.addEventListener('click', baixarPdf);
  app.querySelector('#csv')?.addEventListener('click', baixarCsv);
}

async function encerrar() {
  if (!confirm('Encerrar a aula atual? Os alunos deixam de ver a operação. As leituras continuam guardadas na planilha.')) return;
  const r = await api.admin('encerrar', senha);
  if (!r?.ok) return mostrarAviso('errado', ['Não foi possível encerrar.']);
  await carregar(); render();
}

function sairPorSenha() { sessionStorage.removeItem(CHAVE_SENHA); senha = null; telaLogin('A senha mudou. Entre de novo.'); }

async function render() {
  clearTimeout(timer);
  if (!senha) return telaLogin();
  try { await carregar(); } catch { /* mostra o que tiver */ }
  const telas = { preparar: telaPreparar, etiquetas: telaEtiquetas, vivo: telaVivo, relatorio: telaRelatorio };
  renderConteudo(telas[aba]());
  if (aba === 'vivo') timer = setTimeout(render, 5000);
}

render();
