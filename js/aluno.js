// Tela do aluno: o celular faz o papel do coletor de dados.
import { API_URL } from './config.js';
import { criarApi, criarApiLocal } from './api.js';
import { gerarCenario, CATALOGO, EMPRESA } from './core/cenario.js';
import { aplicarLeituras, ETAPAS, proximoTs } from './core/regras.js';
import { lerCodigo } from './core/codigos.js';
import { calcularNota, PESOS_PADRAO } from './core/nota.js';
import { abrirLeitor } from './scanner.js';
import { esc, dataBr, mostrarAviso, avisoAberto, abrirModal, fecharModal, modalAberto, novoId } from './ui.js';

const app = document.getElementById('app');
const api = API_URL ? criarApi({ url: API_URL }) : criarApiLocal();
const AVISO_DEMO = api.local ? '<p class="explica"><strong>Modo demonstração:</strong> os dados ficam só neste aparelho. Para a turma com vários celulares, use a versão publicada com a planilha.</p>' : '';
const CHAVE_ALUNO = 'simwms_aluno';
const nomeDe = sku => CATALOGO.find(p => p.sku === sku)?.nome ?? sku;

// cxNaMao / endLido ficam só neste celular: cada aluno faz o seu par caixa→endereço (ou endereço→caixa)
const s = { aluno: null, grupo: null, meta: null, cenario: null, servidor: [], cursor: 0, minhas: [], estado: null, cxNaMao: null, endLido: null, etapaVista: null };

const TEXTOS = {
  agendar: ['Agendar o recebimento', 'Escolha a doca de cada caminhão. Em outras palavras: doca é o portão onde o caminhão encosta para descarregar. O caminhão urgente vai para a doca que fica livre primeiro.'],
  documentos: ['Conferir os documentos', 'Leia a nota fiscal e o pedido de compra e compare os dois papéis. Em outras palavras: a nota fiscal diz o que o fornecedor mandou; o pedido de compra diz o que a empresa pediu.'],
  conferir: ['Conferir a carga', 'Leia cada caixa e confira produto, quantidade, validade e se está inteira. Em outras palavras: conferir é checar se chegou exatamente o que a nota diz.'],
  enderecar: ['Endereçar e guardar', 'Leia a caixa e depois o endereço da prateleira onde vai guardar. Em outras palavras: o endereço é o "CEP" da prateleira — rua, prateleira e nível.'],
  separar: ['Separar o pedido', 'Leia o endereço e depois a caixa que vai pegar. Em outras palavras: separar (picking) é pegar na prateleira os produtos do pedido do cliente. Regra FIFO: o que vence primeiro sai primeiro.'],
  expedir: ['Conferir e expedir', 'Leia a nota fiscal de saída, o romaneio, o conhecimento de transporte e o lacre. Em outras palavras: romaneio é a lista do que vai no caminhão; conhecimento de transporte (CT-e) é o documento da transportadora; lacre é o selo que fecha o caminhão.'],
  canhoto: ['Baixar o canhoto', 'O motorista voltou com o canhoto assinado. Leia o canhoto. Em outras palavras: canhoto é a parte da nota que o cliente assina para confirmar que recebeu.'],
};
const REGRAS = {
  dedicada: 'Regra do dia: endereço dedicado — cada produto tem o seu endereço fixo. Consulte o mapa de endereços da rua.',
  categoria: 'Regra do dia: por categoria — prateleiras 1 e 2 para alimentos, 3 para bebidas e 4 para higiene.',
  aleatoria: 'Regra do dia: aleatória — guarde em qualquer endereço livre.',
};
const PROBLEMAS_DA_ETAPA = {
  documentos: [['fora_do_pedido', 'Produto na nota que não está no pedido de compra', false]],
  conferir: [['avaria', 'Caixa avariada (amassada, molhada, rasgada)', true], ['vencido', 'Produto vencido', true], ['qtd_divergente', 'Quantidade diferente da nota', false]],
  enderecar: [['endereco_ocupado', 'Endereço ocupado', true]],
};

// ---------- Entrada ----------
function telaEntrada(erro = '') {
  const salvo = s.aluno ?? '';
  app.innerHTML = `
    <h1>Simulador de Armazém</h1>${AVISO_DEMO}
    <p>${esc(EMPRESA)}. Você vai trabalhar como assistente de operações, usando o celular como coletor de dados.</p>
    <label for="nome">Seu primeiro nome</label>
    <input id="nome" autocomplete="given-name" maxlength="20" value="${esc(salvo)}">
    <label>Seu grupo</label>
    <div class="grupos">${[1, 2, 3].map(g => `<button type="button" data-g="${g}" class="${s.grupo === g ? 'escolhido' : ''}">Grupo ${g}</button>`).join('')}</div>
    ${erro ? `<p class="erro-form">${esc(erro)}</p>` : ''}
    <button class="principal" id="entrar">Entrar</button>`;
  app.querySelectorAll('[data-g]').forEach(b => b.onclick = () => {
    s.grupo = Number(b.dataset.g);
    app.querySelectorAll('[data-g]').forEach(x => x.classList.toggle('escolhido', x === b));
  });
  app.querySelector('#entrar').onclick = () => {
    const nome = app.querySelector('#nome').value.trim().split(/\s+/)[0] ?? '';
    s.aluno = nome;
    if (!nome) return telaEntrada('Digite seu primeiro nome.');
    if (!s.grupo) return telaEntrada('Escolha o seu grupo.');
    localStorage.setItem(CHAVE_ALUNO, JSON.stringify({ aluno: nome, grupo: s.grupo }));
    iniciar();
  };
}

// ---------- Dados ----------
function leiturasAtuais() {
  const mapa = new Map(s.servidor.map(l => [l.id, l]));
  for (const l of [...api.pendentes(), ...s.minhas]) if (l.cenarioId === s.meta?.id) mapa.set(l.id, l);
  return [...mapa.values()];
}
function recalcular() {
  s.estado = aplicarLeituras(s.cenario, leiturasAtuais());
  if (s.estado.etapa !== s.etapaVista) { s.etapaVista = s.estado.etapa; s.cxNaMao = null; s.endLido = null; }
}

async function carregarCenario() {
  try {
    const r = await api.buscarCenario(s.grupo);
    const meta = r?.cenario ?? null;
    if (!meta) { s.meta = null; s.cenario = null; return false; }
    if (meta.id !== s.meta?.id) {
      s.meta = meta;
      s.cenario = gerarCenario(meta);
      s.servidor = []; s.cursor = 0; s.minhas = []; s.cxNaMao = null; s.endLido = null;
    }
    return true;
  } catch { return !!s.meta; }
}

async function atualizarDoServidor() {
  await api.sincronizar();
  if (!s.meta) return;
  try {
    const r = await api.buscarLeituras(s.meta.id, s.cursor);
    if (r?.ok) {
      const vistos = new Set(s.servidor.map(l => l.id));
      for (const l of r.leituras) if (!vistos.has(l.id)) s.servidor.push(l);
      if (Number.isFinite(r.proximo)) s.cursor = r.proximo;
    }
  } catch { /* sem internet: segue com o que tem */ }
}

let timer = null;
async function iniciar() {
  clearTimeout(timer);
  app.innerHTML = '<p class="carregando">Carregando a operação…</p>';
  const ok = await carregarCenario();
  if (!ok) {
    app.innerHTML = `<div class="topo"><span>Grupo ${s.grupo} · ${esc(s.aluno)}</span><button id="sair">Trocar</button></div>
      <h1>Aguardando o instrutor</h1><p>A aula ainda não foi liberada para o Grupo ${s.grupo}. Esta tela atualiza sozinha.</p>`;
    app.querySelector('#sair').onclick = sair;
    timer = setTimeout(iniciar, 5000);
    return;
  }
  await atualizarDoServidor();
  recalcular();
  render();
  ciclo();
}
function ciclo() {
  clearTimeout(timer);
  timer = setTimeout(async () => {
    await carregarCenario();
    if (!s.meta) return iniciar();
    await atualizarDoServidor();
    recalcular();
    if (!avisoAberto() && !modalAberto()) render();
    else atualizarFila();
    ciclo();
  }, 5000);
}
function sair() {
  clearTimeout(timer);
  localStorage.removeItem(CHAVE_ALUNO);
  s.meta = null; s.cenario = null;
  telaEntrada();
}

// ---------- Registrar uma ação ----------
async function registrar(etapa, acao, extra = {}) {
  const l = { id: novoId(), cenarioId: s.meta.id, grupo: s.grupo, aluno: s.aluno, etapa, acao, ts: proximoTs(Date.now(), leiturasAtuais()), ...extra };
  s.minhas.push(l); // aparece na hora, mesmo antes de a planilha (ou o modo local) devolver
  const fila = api.enviarLeitura(l); // grava na fila antes de qualquer espera
  recalcular();
  const res = s.estado.resultados.filter(r => r.leituraId === l.id);
  const erro = res.some(r => !r.ok && r.conta);
  const tipo = erro ? 'errado' : res[0]?.ok ? 'certo' : 'neutro';
  // Memória do par caixa/endereço deste celular
  const cod = acao === 'ler' ? lerCodigo(extra.codigo) : null;
  if (cod && res[0]?.ok) {
    if (etapa === 'enderecar') s.cxNaMao = cod.tipo === 'CX' ? extra.codigo.trim() : null;
    if (etapa === 'separar' && cod.tipo === 'END') s.endLido = extra.codigo.trim();
  }
  render();
  await mostrarAviso(tipo, res.map(r => r.mensagem));
  fila.then(atualizarFila);
  render();
}

function atualizarFila() {
  const f = document.getElementById('fila');
  if (f) f.textContent = `Aguardando internet: ${api.pendentes().length}`;
}

// ---------- Leitura de código ----------
function pedirCodigo(titulo, aoLer) {
  const caixa = abrirModal(`
    <h2>${esc(titulo)}</h2>
    <div class="leitor" id="leitor"></div>
    <p class="carregando" id="msg-leitor">Abrindo a câmera…</p>
    <div class="botoes dois"><button id="m-digitar">Digitar código</button><button id="m-cancelar">Cancelar</button></div>`);
  let leitor = null;
  const encerrar = async () => { if (leitor) await leitor.fechar(); fecharModal(); };
  caixa.querySelector('#m-cancelar').onclick = encerrar;
  caixa.querySelector('#m-digitar').onclick = async () => { if (leitor) await leitor.fechar(); digitarCodigo(titulo, aoLer); };
  abrirLeitor(caixa.querySelector('#leitor'), texto => { fecharModal(); aoLer(texto); })
    .then(l => { leitor = l; const m = document.getElementById('msg-leitor'); if (m) m.textContent = 'Aponte a câmera para a etiqueta.'; })
    .catch(() => { const m = document.getElementById('msg-leitor'); if (m) m.textContent = 'Não foi possível abrir a câmera. Permita o uso da câmera no navegador ou use "Digitar código".'; });
}
function digitarCodigo(titulo, aoLer) {
  const caixa = abrirModal(`
    <h2>${esc(titulo)}</h2>
    <label for="cod">Código</label>
    <input id="cod" autocomplete="off" autocapitalize="characters" placeholder="Ex.: SIM|G1|CX|...">
    <div class="botoes dois"><button class="principal" id="m-ok">OK</button><button id="m-cancelar">Cancelar</button></div>`);
  const input = caixa.querySelector('#cod');
  input.focus();
  const ok = () => { const v = input.value.trim(); if (!v) return; fecharModal(); aoLer(v); };
  caixa.querySelector('#m-ok').onclick = ok;
  input.onkeydown = e => { if (e.key === 'Enter') ok(); };
  caixa.querySelector('#m-cancelar').onclick = fecharModal;
}
const lerEtiqueta = etapa => codigo => {
  const tipo = lerCodigo(codigo)?.tipo;
  const extra = { codigo };
  if (etapa === 'enderecar' && tipo === 'END' && s.cxNaMao) extra.caixa = s.cxNaMao;
  if (etapa === 'separar' && tipo === 'CX' && s.endLido) extra.endereco = s.endLido;
  return registrar(etapa, 'ler', extra);
};

const NOME_PROBLEMA = Object.fromEntries(Object.values(PROBLEMAS_DA_ETAPA).flat().map(([t, n]) => [t, n]));
function confirmarConclusao(etapa) {
  const apontados = s.estado.apontados.filter(t => (PROBLEMAS_DA_ETAPA[etapa] ?? []).some(([k]) => k === t));
  const lista = PROBLEMAS_DA_ETAPA[etapa]
    ? `<p>Problemas apontados nesta etapa: ${apontados.length ? apontados.map(t => esc(NOME_PROBLEMA[t])).join('; ') : '<strong>nenhum</strong>'}.</p><p>Se viu algo errado, aponte antes de concluir.</p>`
    : '';
  const caixa = abrirModal(`<h2>Concluir a etapa?</h2>${lista}<p>Depois de concluir, o grupo inteiro passa para a próxima etapa.</p>
    <div class="botoes dois"><button class="principal" id="m-sim">Sim, concluir</button><button id="m-voltar">Voltar</button></div>`);
  caixa.querySelector('#m-voltar').onclick = fecharModal;
  caixa.querySelector('#m-sim').onclick = () => { fecharModal(); registrar(etapa, 'concluir'); };
}

function apontarProblema(etapa) {
  const opcoes = PROBLEMAS_DA_ETAPA[etapa] ?? [];
  const caixa = abrirModal(`
    <h2>Apontar problema</h2>
    <p>Em outras palavras: avisar o sistema que algo está errado com a carga ou com o endereço.</p>
    <div class="botoes">${opcoes.map(([t, nome]) => `<button data-p="${t}">${esc(nome)}</button>`).join('')}<button id="m-cancelar">Cancelar</button></div>`);
  caixa.querySelector('#m-cancelar').onclick = fecharModal;
  caixa.querySelectorAll('[data-p]').forEach(b => b.onclick = () => {
    const [tipo, nome, precisaCodigo] = opcoes.find(o => o[0] === b.dataset.p);
    fecharModal();
    if (!precisaCodigo) return registrar(etapa, 'apontar', { problema: tipo });
    pedirCodigo(`${nome}: leia a etiqueta com problema`, codigo => registrar(etapa, 'apontar', { problema: tipo, codigo }));
  });
}

// ---------- Telas das etapas ----------
function blocoEtapa(e) {
  const c = s.cenario;
  switch (e.etapa) {
    case 'agendar': {
      if (e.agendado) return '<p class="ok-txt">Agendamento registrado. Conclua a etapa.</p>';
      return `<p>Equipe disponível: ${c.agendamento.equipe} pessoas.</p>
        ${c.agendamento.docas.map(d => `<div class="cartao"><strong>${d.id.replace('DOCA', 'Doca ')}</strong> — livre às ${d.livreAs}</div>`).join('')}
        ${c.agendamento.caminhoes.map(k => `<div class="cartao">
          <strong>${k.id.replace('CAM', 'Caminhão ')}</strong> ${k.urgente ? '<span class="etiqueta">URGENTE</span>' : ''}<br>
          ${esc(k.fornecedor)} · ${k.paletes} paletes
          <label for="sel-${k.id}">Doca</label>
          <select id="sel-${k.id}" data-caminhao="${k.id}"><option value="">Escolha…</option>${c.agendamento.docas.map(d => `<option value="${d.id}">${d.id.replace('DOCA', 'Doca ')} (livre às ${d.livreAs})</option>`).join('')}</select>
        </div>`).join('')}
        <button class="principal" id="agendar">Confirmar agendamento</button>`;
    }
    case 'conferir': {
      const linhas = Object.entries(e.contagem).map(([sku, n]) => `<tr><td>${esc(nomeDe(sku))}</td><td>${n}</td></tr>`).join('');
      return `<p><strong>Hoje na operação:</strong> ${dataBr(c.dataSimulada)}</p>` + (linhas ? `<h2>Contagem até agora</h2><table><tr><th>Produto</th><th>Caixas</th></tr>${linhas}</table>` : '');
    }
    case 'enderecar': return `<p class="explica">${REGRAS[c.regra]}</p>${s.cxNaMao ? `<p><strong>Caixa na mão:</strong> ${esc(nomeDe(c.caixas.find(x => x.codigo === s.cxNaMao)?.sku))} — leia agora o endereço.</p>` : ''}`;
    case 'separar': {
      const urg = c.pedidoVenda.urgente ? '<p class="urgente">Pedido urgente! O cliente precisa hoje.</p>' : '';
      const linhas = c.pedidoVenda.itens.map(it => {
        const feitas = Object.keys(e.separadas).filter(k => c.caixas.find(x => x.codigo === k)?.sku === it.sku).length;
        const onde = [...new Set(Object.entries(e.guardadas).filter(([k]) => c.caixas.find(x => x.codigo === k)?.sku === it.sku && !e.separadas[k])
          .map(([, end]) => c.enderecos.find(x => x.codigo === end)?.rotulo))].join(', ');
        return `<tr><td>${esc(nomeDe(it.sku))}</td><td>${feitas}/${it.qtd}</td><td>${esc(onde || '—')}</td></tr>`;
      }).join('');
      return `${urg}<h2>Pedido ${c.pedidoVenda.numero} — ${esc(c.pedidoVenda.cliente)}</h2>
        <table><tr><th>Produto</th><th>Separado</th><th>Onde tem</th></tr>${linhas}</table>${s.endLido ? `<p><strong>Endereço lido:</strong> ${esc(c.enderecos.find(x => x.codigo === s.endLido)?.rotulo)} — leia agora a caixa.</p>` : ''}`;
    }
    default: return '';
  }
}

function telaFim(e) {
  const pesos = s.meta.pesos ?? PESOS_PADRAO;
  const n = calcularNota(s.cenario, e, leiturasAtuais(), pesos);
  return `<h1>Operação concluída!</h1>
    <p>Nota sugerida do grupo (o instrutor decide a nota final):</p>
    <p class="nota-grande">${n.nota}</p>
    <table>
      <tr><td>Acuracidade</td><td>${String(n.acuracidade).replace('.', ',')}% → ${String(n.pontos.acuracidade).replace('.', ',')} pts</td></tr>
      <tr><td>Problemas descobertos</td><td>${n.problemasDescobertos} de ${n.problemasPlantados} → ${String(n.pontos.problemas).replace('.', ',')} pts</td></tr>
      <tr><td>Tempo</td><td>${n.minutos} min → ${n.pontos.tempo} pts</td></tr>
    </table>
    <p class="explica">Em outras palavras: acuracidade é quantas leituras deram certo de cada 100.</p>
    <p>${esc(n.feedback)}</p>`;
}

function render() {
  if (!s.cenario || !s.estado) return;
  const e = s.estado;
  const idx = ETAPAS.indexOf(e.etapa);
  const topo = `<div class="topo"><span>Grupo ${s.grupo} · Rua ${s.grupo} · ${esc(s.aluno)}</span><span id="fila">Aguardando internet: ${api.pendentes().length}</span></div>`;
  if (e.etapa === 'fim') { app.innerHTML = topo + telaFim(e) + `<div class="botoes"><button id="sair">Sair</button></div>`; app.querySelector('#sair').onclick = sair; return; }
  const [titulo, explica] = TEXTOS[e.etapa];
  const podeApontar = !!PROBLEMAS_DA_ETAPA[e.etapa];
  const historico = e.resultados.filter(r => r.conta || r.ok).slice(-4).reverse()
    .map(r => `<li class="${r.ok ? 'ok' : 'nao'}">${r.ok ? '✓' : '✗'} ${esc(r.mensagem)}</li>`).join('');
  app.innerHTML = `${topo}
    <div class="progresso">Etapa ${idx + 1} de 7</div>
    <h1>${titulo}</h1>
    <p class="explica">${explica}</p>
    ${blocoEtapa(e)}
    ${e.etapa !== 'agendar' ? `<div class="botoes">
      <button class="principal" id="ler">Ler código</button>
      <div class="botoes dois" style="margin:0"><button id="digitar">Digitar código</button>${podeApontar ? '<button id="apontar">Apontar problema</button>' : '<span></span>'}</div>
    </div>` : ''}
    ${e.pendencias.length ? `<h2>Falta fazer</h2><ul class="pend">${e.pendencias.map(p => `<li>${esc(p)}</li>`).join('')}</ul>` : '<p class="ok-txt">Tudo feito nesta etapa.</p>'}
    ${e.etapa !== 'canhoto' ? '<div class="botoes"><button id="concluir">Concluir etapa</button></div>' : ''}
    ${historico ? `<h2>Últimas leituras</h2><ul class="historico">${historico}</ul>` : ''}`;

  const q = sel => app.querySelector(sel);
  q('#ler')?.addEventListener('click', () => pedirCodigo('Ler etiqueta', lerEtiqueta(e.etapa)));
  q('#digitar')?.addEventListener('click', () => digitarCodigo('Digitar código', lerEtiqueta(e.etapa)));
  q('#apontar')?.addEventListener('click', () => apontarProblema(e.etapa));
  q('#concluir')?.addEventListener('click', () => confirmarConclusao(e.etapa));
  q('#agendar')?.addEventListener('click', () => {
    const escolha = {};
    app.querySelectorAll('select[data-caminhao]').forEach(sel => { escolha[sel.dataset.caminhao] = sel.value; });
    if (Object.values(escolha).some(v => !v)) return mostrarAviso('neutro', ['Escolha uma doca para cada caminhão.']);
    registrar('agendar', 'agendar', { escolha });
  });
}

// ---------- Início ----------
try {
  const salvo = JSON.parse(localStorage.getItem(CHAVE_ALUNO) || 'null');
  if (salvo?.aluno && [1, 2, 3].includes(salvo.grupo)) { s.aluno = salvo.aluno; s.grupo = salvo.grupo; iniciar(); }
  else telaEntrada();
} catch { telaEntrada(); }
window.addEventListener('online', () => api.sincronizar().then(atualizarFila));
