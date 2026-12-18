// Avalia as leituras de um grupo e calcula o estado da operação.
// O estado é sempre recalculado a partir da lista completa de leituras.
import { lerCodigo } from './codigos.js';
import { CATALOGO } from './cenario.js';

export const ETAPAS = ['agendar', 'documentos', 'conferir', 'enderecar', 'separar', 'expedir', 'canhoto', 'fim'];

// Em que etapa cada problema deve ser apontado
const ETAPA_DO_PROBLEMA = { fora_do_pedido: 'documentos', avaria: 'conferir', vencido: 'conferir', qtd_divergente: 'conferir', endereco_ocupado: 'enderecar' };
const PRECISA_CODIGO = ['avaria', 'vencido', 'endereco_ocupado'];
const ERRO_SE_ESQUECER = {
  fora_do_pedido: ['documento_nao_conferido', 'Havia um produto na nota que não estava no pedido de compra.'],
  avaria: ['avaria_nao_apontada', 'Havia uma caixa avariada que não foi apontada.'],
  vencido: ['validade_nao_conferida', 'Havia uma caixa vencida que não foi apontada.'],
  qtd_divergente: ['qtd_errada', 'A quantidade da nota era diferente da quantidade que chegou.'],
  endereco_ocupado: ['endereco_errado', 'Havia um endereço ocupado que não foi apontado.'],
};

const PRAZO_APONTAR_MS = 15000; // apontar logo depois que outro celular concluiu a etapa ainda vale

// Horário da nova leitura: nunca antes da última leitura já vista (protege contra relógio atrasado).
export function proximoTs(agora, leituras) {
  const ultimo = leituras.reduce((m, l) => Math.max(m, Number(l.ts) || 0), 0);
  return Math.max(agora, ultimo + 1);
}

const nomeDe = sku => CATALOGO.find(p => p.sku === sku)?.nome ?? sku;
const categoriaDe = sku => CATALOGO.find(p => p.sku === sku)?.categoria;

export function estadoInicial() {
  return {
    etapa: 'agendar', resultados: [], agendado: false, docs: { NF: false, PC: false },
    conferidas: {}, contagem: {}, apontados: [], guardadas: {}, conclusoes: {},
    separadas: {}, docsSaida: { nfs: false, romaneio: false, cte: false, lacre: false }, canhoto: false,
    inicioTs: null, fimTs: null, pendencias: [],
  };
}

function problema(c, tipo) { return c.problemas.find(p => p.tipo === tipo); }

// Caixas que devem ser guardadas: sem avaria, dentro da validade e que estavam no pedido de compra
export function caixasParaGuardar(c) {
  const fora = problema(c, 'fora_do_pedido')?.alvo;
  return c.caixas.filter(x => !x.avariada && x.validade >= c.dataSimulada && x.sku !== fora);
}

export function calcularPendencias(c, e) {
  const p = [];
  switch (e.etapa) {
    case 'agendar': if (!e.agendado) p.push('Escolher a doca de cada caminhão'); break;
    case 'documentos':
      if (!e.docs.NF) p.push('Ler a nota fiscal (NF)');
      if (!e.docs.PC) p.push('Ler o pedido de compra');
      break;
    case 'conferir': {
      const faltam = c.caixas.filter(x => !e.conferidas[x.codigo]).length;
      if (faltam) p.push(`Conferir ${faltam} caixa(s)`);
      break;
    }
    case 'enderecar': {
      const faltam = caixasParaGuardar(c).filter(x => !e.guardadas[x.codigo]).length;
      if (faltam) p.push(`Guardar ${faltam} caixa(s)`);
      break;
    }
    case 'separar':
      for (const it of c.pedidoVenda.itens) {
        const feitas = Object.keys(e.separadas).filter(k => c.caixas.find(x => x.codigo === k)?.sku === it.sku).length;
        if (feitas < it.qtd) p.push(`Separar ${it.qtd - feitas} × ${nomeDe(it.sku)}`);
      }
      break;
    case 'expedir':
      if (!e.docsSaida.nfs) p.push('Ler a nota fiscal de saída');
      if (!e.docsSaida.romaneio) p.push('Ler o romaneio');
      if (!e.docsSaida.cte) p.push('Ler o conhecimento de transporte (CT-e)');
      break;
    case 'canhoto': if (!e.canhoto) p.push('Ler o canhoto devolvido pelo motorista'); break;
  }
  return p;
}

function avaliar(c, e, l) {
  const res = (ok, conta, mensagem, tipoErro) => ({ leituraId: l.id, ok, conta, mensagem, ...(tipoErro ? { tipoErro } : {}) });
  if (e.etapa === 'fim') return [res(false, false, 'A operação já terminou.')];
  const atrasado = l.acao === 'apontar' && l.etapa !== e.etapa && e.conclusoes[l.etapa] && l.ts - e.conclusoes[l.etapa].ts <= PRAZO_APONTAR_MS;
  if (l.etapa !== e.etapa && !atrasado) return [res(false, false, 'Esta leitura é de outra etapa.')];

  // Concluir a etapa
  if (l.acao === 'concluir') {
    if (e.etapa === 'canhoto') return [res(false, false, 'Leia o canhoto para terminar.')];
    const pend = calcularPendencias(c, e);
    if (pend.length) return [res(false, false, `Ainda falta: ${pend.join('; ')}.`)];
    const out = [];
    e.conclusoes[e.etapa] = { id: l.id, ts: l.ts };
    if (e.etapa === 'expedir' && !e.docsSaida.lacre) out.push(res(false, true, 'A carga saiu sem lacre registrado.', 'lacre_esquecido'));
    e.etapa = ETAPAS[ETAPAS.indexOf(e.etapa) + 1];
    return [res(true, false, 'Etapa concluída!'), ...out];
  }

  // Agendar
  if (l.acao === 'agendar') {
    if (e.etapa !== 'agendar') return [res(false, false, 'Nada para agendar agora.')];
    if (e.agendado) return [res(false, false, 'O agendamento já foi feito.')];
    e.agendado = true;
    const certo = c.agendamento.caminhoes.every(k => l.escolha?.[k.id] === c.agendamento.certo[k.id]);
    return [certo ? res(true, true, 'Agendamento correto: o caminhão urgente ficou na doca livre mais cedo.')
      : res(false, true, 'Agendamento errado: o caminhão urgente deve ir para a doca que fica livre primeiro.', 'agendamento')];
  }

  const cod = lerCodigo(l.codigo);

  // Apontar problema
  if (l.acao === 'apontar') {
    const p = problema(c, l.problema);
    const valido = p && ETAPA_DO_PROBLEMA[p.tipo] === l.etapa && (!PRECISA_CODIGO.includes(p.tipo) || l.codigo?.trim() === p.alvo);
    if (valido && e.apontados.includes(p.tipo)) return [res(false, false, 'Este problema já foi apontado.')];
    if (!valido) return [res(false, true, 'Não existe este problema aqui. Confira de novo.', 'problema_inexistente')];
    e.apontados.push(p.tipo);
    return [res(true, true, 'Problema apontado! Bom olho.')];
  }

  // Leitura de etiqueta
  if (!cod) return [res(false, false, 'Este código não é do simulador.')];
  if (cod.grupo !== c.grupo) return [res(false, true, `Esta etiqueta não é da sua operação (é do Grupo ${cod.grupo}).`, 'outro_grupo')];

  switch (e.etapa) {
    case 'agendar': return [res(false, false, 'Primeiro escolha as docas na tela.')];
    case 'documentos': {
      if (cod.tipo === 'NF' && l.codigo.trim() === c.nf.codigo) {
        if (e.docs.NF) return [res(false, false, 'Esta nota já foi lida.')];
        e.docs.NF = true; return [res(true, true, 'Nota fiscal lida. Compare os itens com o pedido de compra.')];
      }
      if (cod.tipo === 'PC' && l.codigo.trim() === c.pedidoCompra.codigo) {
        if (e.docs.PC) return [res(false, false, 'Este pedido já foi lido.')];
        e.docs.PC = true; return [res(true, true, 'Pedido de compra lido.')];
      }
      return [res(false, true, 'Este não é um documento do recebimento. Leia a nota fiscal e o pedido de compra.', 'documento_nao_conferido')];
    }
    case 'conferir': {
      const cx = c.caixas.find(x => x.codigo === l.codigo.trim());
      if (!cx) return [res(false, false, 'Nesta etapa, leia as caixas que chegaram.')];
      if (e.conferidas[cx.codigo]) return [res(false, false, 'Esta caixa já foi lida.')];
      e.conferidas[cx.codigo] = true;
      e.contagem[cx.sku] = (e.contagem[cx.sku] ?? 0) + 1;
      return [res(true, true, `${nomeDe(cx.sku)} — lote ${cx.lote}, validade ${cx.validade.split('-').reverse().join('/')}. Contadas: ${e.contagem[cx.sku]}. (Hoje na operação: ${c.dataSimulada.split('-').reverse().join('/')})`)];
    }
    case 'enderecar': {
      if (cod.tipo === 'CX') {
        const cx = c.caixas.find(x => x.codigo === l.codigo.trim());
        if (!cx) return [res(false, false, 'Caixa desconhecida.')];
        if (e.guardadas[cx.codigo]) return [res(false, false, 'Esta caixa já foi guardada.')];
        if (!caixasParaGuardar(c).includes(cx)) return [res(false, false, 'Esta caixa não vai para a prateleira: separe para devolução.')];
        return [res(true, false, `${nomeDe(cx.sku)}: agora leia o endereço onde vai guardar.`)];
      }
      if (cod.tipo === 'END') {
        const cx = c.caixas.find(x => x.codigo === l.caixa);
        if (!cx) return [res(false, false, 'Leia primeiro a caixa, depois o endereço.')];
        if (e.guardadas[cx.codigo] || !caixasParaGuardar(c).includes(cx)) return [res(false, false, 'Esta caixa já foi guardada ou não vai para a prateleira.')];
        const end = c.enderecos.find(x => x.codigo === l.codigo.trim());
        if (!end) return [res(false, false, 'Endereço desconhecido.')];
        if (end.ocupado) return [res(false, true, 'Este endereço está ocupado. Aponte o problema e use outro.', 'endereco_errado')];
        const regraOk = c.regra === 'dedicada' ? end.sku === cx.sku : c.regra === 'categoria' ? end.categoria === categoriaDe(cx.sku) : true;
        if (!regraOk) {
          const dica = c.regra === 'dedicada' ? 'Cada produto tem o seu endereço fixo.' : `Este endereço é da área de ${end.categoria}.`;
          return [res(false, true, `Endereço errado. ${dica}`, 'endereco_errado')];
        }
        e.guardadas[cx.codigo] = end.codigo;
        return [res(true, true, `Guardado em ${end.rotulo}.`)];
      }
      return [res(false, false, 'Nesta etapa, leia a caixa e depois o endereço.')];
    }
    case 'separar': {
      if (cod.tipo === 'END') {
        if (!c.enderecos.some(x => x.codigo === l.codigo.trim())) return [res(false, false, 'Endereço desconhecido.')];
        return [res(true, false, 'Agora leia a caixa que vai pegar.')];
      }
      if (cod.tipo === 'CX') {
        const endLido = c.enderecos.find(x => x.codigo === l.endereco)?.codigo;
        if (!endLido) return [res(false, false, 'Leia primeiro o endereço, depois a caixa.')];
        const cx = c.caixas.find(x => x.codigo === l.codigo.trim());
        if (!cx) return [res(false, false, 'Caixa desconhecida.')];
        if (e.separadas[cx.codigo]) return [res(false, false, 'Esta caixa já foi separada.')];
        const it = c.pedidoVenda.itens.find(i => i.sku === cx.sku);
        const feitas = Object.keys(e.separadas).filter(k => c.caixas.find(x => x.codigo === k).sku === cx.sku).length;
        if (!it || feitas >= it.qtd) return [res(false, true, `${nomeDe(cx.sku)} não está no pedido (ou já foi separado o bastante).`, 'produto_trocado')];
        if (e.guardadas[cx.codigo] !== endLido) return [res(false, true, 'Esta caixa não está guardada neste endereço.', 'endereco_errado')];
        const maisVelha = Object.keys(e.guardadas).map(k => c.caixas.find(x => x.codigo === k))
          .filter(x => x.sku === cx.sku && !e.separadas[x.codigo]).some(x => x.validade < cx.validade);
        if (maisVelha) return [res(false, true, 'Existe lote com validade mais próxima. Pegue primeiro o que vence antes (FIFO).', 'fifo')];
        e.separadas[cx.codigo] = true;
        return [res(true, true, `${nomeDe(cx.sku)} separado.`)];
      }
      return [res(false, false, 'Nesta etapa, leia o endereço e depois a caixa.')];
    }
    case 'expedir': {
      const k = Object.entries(c.documentosSaida).find(([, v]) => v === l.codigo.trim())?.[0];
      if (!k) return [res(false, true, 'Este não é um documento desta expedição.', 'documento_nao_conferido')];
      if (e.docsSaida[k]) return [res(false, false, 'Este documento já foi lido.')];
      e.docsSaida[k] = true;
      const nomes = { nfs: 'Nota fiscal de saída', romaneio: 'Romaneio', cte: 'Conhecimento de transporte', lacre: 'Lacre' };
      return [res(true, true, `${nomes[k]} conferido.`)];
    }
    case 'canhoto': {
      if (l.codigo.trim() !== c.canhoto) return [res(false, true, 'Este não é o canhoto desta entrega.', 'documento_nao_conferido')];
      e.canhoto = true; e.etapa = 'fim'; e.fimTs = l.ts;
      return [res(true, true, 'Entrega confirmada! Operação concluída.')];
    }
  }
  return [res(false, false, 'Leitura não reconhecida.')];
}

export function aplicarLeituras(cenario, leituras) {
  const vistos = new Set();
  const ordenadas = [...leituras].sort((a, b) => a.ts - b.ts || String(a.id).localeCompare(String(b.id)))
    .filter(l => (vistos.has(l.id) ? false : vistos.add(l.id)));
  const e = estadoInicial();
  for (const l of ordenadas) {
    if (e.inicioTs === null) e.inicioTs = l.ts;
    e.resultados.push(...avaliar(cenario, e, l));
  }
  // Problemas não apontados viram erro da conclusão da etapa (calculado no fim, por causa do prazo para apontar)
  for (const p of cenario.problemas) {
    const etapa = ETAPA_DO_PROBLEMA[p.tipo];
    const conc = e.conclusoes[etapa];
    if (conc && !e.apontados.includes(p.tipo)) {
      const [tipoErro, mensagem] = ERRO_SE_ESQUECER[p.tipo];
      e.resultados.push({ leituraId: conc.id, ok: false, conta: true, mensagem, tipoErro });
    }
  }
  e.pendencias = calcularPendencias(cenario, e);
  return e;
}
