// Gera o cenário de um grupo a partir de uma semente (sempre o mesmo resultado para a mesma semente).
import { montarCodigo } from './codigos.js';

export const EMPRESA = 'Distribuidora Guanabara — São Gonçalo/RJ';
export const DATA_SIMULADA = '2027-01-15';

export const CATALOGO = [
  { sku: 'ARZ5', nome: 'Arroz tipo 1 — 5 kg', categoria: 'alimentos', fragil: false },
  { sku: 'FEJ1', nome: 'Feijão carioca — 1 kg', categoria: 'alimentos', fragil: false },
  { sku: 'OLE9', nome: 'Óleo de soja — 900 ml', categoria: 'alimentos', fragil: true },
  { sku: 'LEI1', nome: 'Leite longa vida — 1 L', categoria: 'alimentos', fragil: false },
  { sku: 'REF2', nome: 'Refrigerante — 2 L', categoria: 'bebidas', fragil: true },
  { sku: 'AGU15', nome: 'Água mineral — 1,5 L', categoria: 'bebidas', fragil: false },
  { sku: 'SAB1', nome: 'Sabonete — 90 g', categoria: 'higiene', fragil: false },
  { sku: 'PAP12', nome: 'Papel higiênico — 12 rolos', categoria: 'higiene', fragil: false },
];

const FORNECEDORES = ['Alimentos Serra Verde Ltda.', 'Bebidas Baía Azul S.A.', 'Higiene Litoral Ltda.', 'Atacado Fluminense Ltda.'];
const CLIENTES = ['Mercado Bom Preço — Alcântara', 'Supermercado Família — Neves', 'Mercadinho do Porto — Niterói', 'Mercado Popular — Itaboraí'];
const PROBLEMAS_COMUNS = ['qtd_divergente', 'avaria', 'vencido', 'fora_do_pedido', 'endereco_ocupado'];
// Zonas da rua: prateleiras 1 e 2 alimentos, 3 bebidas, 4 higiene.
const ZONA = { 1: 'alimentos', 2: 'alimentos', 3: 'bebidas', 4: 'higiene' };

function hash(s) {
  let h = 1779033703 ^ s.length;
  for (let i = 0; i < s.length; i++) { h = Math.imul(h ^ s.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); }
  return h >>> 0;
}
function mulberry32(a) {
  return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export function gerarCenario({ grupo, nivel, regra, problemas, semente, tempoMin = 90 }) {
  const rnd = mulberry32(hash(`${semente}|G${grupo}`));
  const int = (a, b) => a + Math.floor(rnd() * (b - a + 1));
  const pick = arr => arr[Math.floor(rnd() * arr.length)];
  const embaralhar = arr => { const a = [...arr]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const cod = (tipo, valor) => montarCodigo({ grupo, tipo, valor });
  const cat = sku => CATALOGO.find(p => p.sku === sku).categoria;

  // Problemas do dia
  let tipos = problemas ? [...problemas] : [];
  if (!problemas) {
    if (nivel === 2) tipos = embaralhar(PROBLEMAS_COMUNS).slice(0, int(1, 2));
    if (nivel === 3) tipos = [...embaralhar(PROBLEMAS_COMUNS).slice(0, 3), 'pedido_urgente'];
  }
  const tem = t => tipos.includes(t);

  // Produtos que chegam: 4 do pedido de compra (+1 fora do pedido)
  const escolhidos = embaralhar(CATALOGO.map(p => p.sku));
  const skusPedido = escolhidos.slice(0, 4);
  const skuFora = tem('fora_do_pedido') ? escolhidos[4] : null;
  const skuFifo = skusPedido[0]; // este produto chega em dois lotes

  const fornecedor = pick(FORNECEDORES);
  const caixas = [];
  const itensPedido = [];
  const itensNf = [];
  let loteN = int(100, 400);
  const novaValidade = mesesFrente => {
    const d = new Date(DATA_SIMULADA + 'T00:00:00Z'); d.setUTCMonth(d.getUTCMonth() + mesesFrente);
    return d.toISOString().slice(0, 10);
  };
  for (const sku of [...skusPedido, ...(skuFora ? [skuFora] : [])]) {
    const qtd = sku === skuFifo ? int(3, 4) : int(2, 3);
    const lotes = sku === skuFifo
      ? [{ lote: `L${loteN++}`, validade: novaValidade(2) }, { lote: `L${loteN++}`, validade: novaValidade(8) }]
      : [{ lote: `L${loteN++}`, validade: novaValidade(int(4, 12)) }];
    for (let i = 0; i < qtd; i++) {
      const lt = sku === skuFifo ? lotes[i < 2 ? 0 : 1] : lotes[0]; // FIFO: 2 caixas do lote antigo, resto do novo
      const seq = String(i + 1).padStart(2, '0');
      caixas.push({ codigo: cod('CX', `${sku}-${lt.lote}-${seq}`), sku, lote: lt.lote, validade: lt.validade, avariada: false });
    }
    if (sku !== skuFora) itensPedido.push({ sku, qtd });
    itensNf.push({ sku, qtd, lote: lotes.map(l => l.lote).join('/'), validade: lotes[0].validade });
  }

  const lista = [];
  const boasDe = sku => caixas.filter(x => x.sku === sku && !x.avariada && x.validade >= DATA_SIMULADA);
  // Avaria e vencido: em produtos sem lote duplo, para não atrapalhar o FIFO
  const outros = skusPedido.slice(1);
  if (tem('avaria')) {
    const sku = outros[0];
    caixas.find(x => x.sku === sku).avariada = true;
    lista.push({ tipo: 'avaria', alvo: caixas.find(x => x.sku === sku && x.avariada).codigo });
  }
  if (tem('vencido')) {
    const sku = outros[1];
    const cx = caixas.filter(x => x.sku === sku).at(-1);
    cx.validade = '2026-11-20'; // vencido também pelo calendário real da turma (início em 01/12/2026)
    cx.lote = `L${loteN++}`;
    cx.codigo = cod('CX', `${sku}-${cx.lote}-${cx.codigo.split('-').at(-1)}`);
    lista.push({ tipo: 'vencido', alvo: cx.codigo });
  }
  if (tem('qtd_divergente')) {
    const sku = outros[2];
    itensNf.find(i => i.sku === sku).qtd += 1; // a nota diz 1 caixa a mais do que chegou
    lista.push({ tipo: 'qtd_divergente', alvo: sku });
  }
  if (skuFora) lista.push({ tipo: 'fora_do_pedido', alvo: skuFora });

  // Endereços: 4 prateleiras × 3 níveis
  const enderecos = [];
  for (let p = 1; p <= 4; p++) for (let n = 1; n <= 3; n++) {
    const valor = `R${grupo}-P${String(p).padStart(2, '0')}-N${n}`;
    enderecos.push({ codigo: cod('END', valor), rotulo: valor, rua: grupo, prateleira: p, nivel: n, categoria: ZONA[p], sku: null, ocupado: false });
  }
  const livresNaZona = c => enderecos.filter(e => e.categoria === c && !e.sku);
  const skusRecebidos = [...skusPedido, ...(skuFora ? [skuFora] : [])];
  if (regra === 'dedicada') for (const sku of skusRecebidos) livresNaZona(cat(sku))[0].sku = sku;
  if (tem('endereco_ocupado')) {
    const sku = skusPedido[1];
    let alvo;
    if (regra === 'dedicada') {
      alvo = enderecos.find(e => e.sku === sku);
      const extra = livresNaZona(cat(sku))[0] ?? enderecos.find(e => !e.sku);
      extra.sku = sku;
    } else {
      alvo = enderecos.find(e => e.categoria === cat(sku));
    }
    alvo.ocupado = true;
    lista.push({ tipo: 'endereco_ocupado', alvo: alvo.codigo });
  }

  // Pedido de venda: produto FIFO + 1 ou 2 outros, só com estoque bom
  const itensVenda = [{ sku: skuFifo, qtd: 2 }];
  for (const sku of embaralhar(outros).slice(0, int(1, 2))) {
    const disp = boasDe(sku).length;
    if (disp > 0) itensVenda.push({ sku, qtd: Math.min(disp, int(1, 2)) });
  }
  if (tem('pedido_urgente')) lista.push({ tipo: 'pedido_urgente', alvo: 'pedidoVenda' });

  // Agendamento: caminhão urgente vai para a doca livre mais cedo
  const urgente = int(0, 1);
  const caminhoes = [0, 1].map(i => ({ id: `CAM${i + 1}`, fornecedor: i === 0 ? fornecedor : pick(FORNECEDORES), urgente: i === urgente, paletes: int(2, 6) }));
  const docas = [{ id: 'DOCA1', livreAs: '08:00' }, { id: 'DOCA2', livreAs: '09:30' }];
  const certo = {};
  caminhoes.forEach(k => { certo[k.id] = k.urgente ? 'DOCA1' : 'DOCA2'; });

  const num = () => String(int(100000, 999999));
  const nfNum = num(), pcNum = num(), pvNum = num();
  const nfsNum = num(), romNum = num(), cteNum = num(), lacNum = String(int(10000, 99999));

  return {
    id: `${semente}-G${grupo}`, grupo, nivel, regra, tempoMin, dataSimulada: DATA_SIMULADA, empresa: EMPRESA,
    agendamento: { caminhoes, docas, equipe: 2, certo },
    nf: { numero: nfNum, codigo: cod('NF', nfNum), fornecedor, itens: itensNf },
    pedidoCompra: { numero: pcNum, codigo: cod('PC', pcNum), fornecedor, itens: itensPedido },
    caixas, enderecos,
    pedidoVenda: { numero: pvNum, cliente: pick(CLIENTES), urgente: tem('pedido_urgente'), itens: itensVenda },
    documentosSaida: { nfs: cod('NFS', nfsNum), romaneio: cod('ROM', romNum), cte: cod('CTE', cteNum), lacre: cod('LAC', lacNum) },
    canhoto: cod('CAN', nfsNum),
    problemas: lista,
  };
}
