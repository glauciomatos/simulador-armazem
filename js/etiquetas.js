// PDF A4 com tudo o que o instrutor imprime: folha do instrutor, mapa, endereços, caixas e documentos.
import { CATALOGO, EMPRESA } from './core/cenario.js';

const nomeDe = sku => CATALOGO.find(p => p.sku === sku)?.nome.replace('—', '-') ?? sku;
const dataBr = iso => iso.split('-').reverse().join('/');
const AREA = { alimentos: 'Alimentos', bebidas: 'Bebidas', higiene: 'Higiene' };
const DESCR_PROBLEMA = {
  qtd_divergente: 'Quantidade divergente: a nota diz 1 caixa a mais do que chegou',
  avaria: 'Caixa avariada (etiqueta com selo)',
  vencido: 'Produto vencido (validade anterior a 15/01/2027)',
  fora_do_pedido: 'Produto na nota que não está no pedido de compra',
  endereco_ocupado: 'Endereço ocupado (cole a etiqueta "outro cliente" numa caixa nesse endereço)',
  pedido_urgente: 'Pedido urgente (aparece na separação)',
};
const TRANSPORTADORA = 'Transportes Ponte Rio-Niterói Ltda. (fictícia)';

function libsPadrao() {
  return { jsPDF: globalThis.jspdf?.jsPDF, JsBarcode: globalThis.JsBarcode, qrcode: globalThis.qrcode };
}

export function gerarPdfEtiquetas(cenarios, libs = libsPadrao()) {
  const { jsPDF, JsBarcode, qrcode } = libs;
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  let primeira = true;
  const novaPagina = () => { if (!primeira) doc.addPage(); primeira = false; };

  const barras = (texto, x, y, w, h) => {
    const o = {};
    JsBarcode(o, texto, { format: 'CODE128' });
    const bits = o.encodings.map(e => e.data).join('');
    const m = w / bits.length;
    doc.setFillColor(0, 0, 0);
    let i = 0;
    while (i < bits.length) {
      if (bits[i] === '1') { let j = i; while (bits[j] === '1') j++; doc.rect(x + i * m, y, (j - i) * m, h, 'F'); i = j; } else i++;
    }
  };
  const qr = (texto, x, y, size) => {
    const q = qrcode(0, 'M'); q.addData(texto); q.make();
    const n = q.getModuleCount(); const c = size / n;
    doc.setFillColor(0, 0, 0);
    for (let r = 0; r < n; r++) for (let k = 0; k < n; k++) if (q.isDark(r, k)) doc.rect(x + k * c, y + r * c, c + 0.01, c + 0.01, 'F');
  };
  const texto = (t, x, y, { tam = 10, negrito = false, alinhar = 'left' } = {}) => {
    doc.setFont('helvetica', negrito ? 'bold' : 'normal'); doc.setFontSize(tam); doc.text(String(t), x, y, { align: alinhar });
  };
  const cabecalho = (c, titulo) => {
    texto(`Grupo ${c.grupo} - Rua ${c.grupo}`, 10, 12, { tam: 11, negrito: true });
    texto(EMPRESA.replace('—', '-'), 200, 12, { tam: 9, alinhar: 'right' });
    texto(titulo, 10, 22, { tam: 16, negrito: true });
    doc.setDrawColor(150); doc.line(10, 25, 200, 25);
  };
  const tabela = (cols, linhas, x, y, larguras) => {
    let yy = y;
    doc.setDrawColor(120);
    const linha = (vals, neg) => {
      let xx = x;
      vals.forEach((v, i) => { texto(v, xx + 1.5, yy + 5, { tam: 9.5, negrito: neg }); doc.rect(xx, yy, larguras[i], 7); xx += larguras[i]; });
      yy += 7;
    };
    linha(cols, true);
    linhas.forEach(l => linha(l, false));
    return yy;
  };

  for (const c of cenarios) {
    const num = cod => cod.split('|')[3];
    // 1. Folha do instrutor
    novaPagina();
    cabecalho(c, 'Folha do instrutor (não mostrar aos alunos)');
    texto(`Nível ${c.nivel} - regra de endereçamento: ${c.regra} - tempo: ${c.tempoMin} min`, 10, 33, { tam: 11 });
    texto('Problemas plantados:', 10, 43, { tam: 11, negrito: true });
    let y = 50;
    if (!c.problemas.length) { texto('Nenhum (nível 1).', 12, y); y += 7; }
    for (const p of c.problemas) {
      const alvo = p.alvo.startsWith('SIM|') ? (c.enderecos.find(e => e.codigo === p.alvo)?.rotulo ?? num(p.alvo)) : p.alvo === 'pedidoVenda' ? '' : nomeDe(p.alvo);
      texto(`- ${DESCR_PROBLEMA[p.tipo]}${alvo ? `: ${alvo}` : ''}`, 12, y, { tam: 10 }); y += 7;
    }
    y += 4;
    texto('Como montar a rua:', 10, y, { tam: 11, negrito: true }); y += 7;
    for (const linha of [
      '1. Cole o mapa de endereços na entrada da rua.',
      '2. Cole cada etiqueta de endereço na prateleira e no nível indicados.',
      '3. Cole cada etiqueta de caixa numa caixa vazia e deixe todas juntas na doca.',
      '4. Deixe a nota fiscal e o pedido de compra em cima das caixas.',
      '5. Guarde com você NF de saída, romaneio, CT-e e lacre: entregue na expedição.',
      '6. Guarde o canhoto: entregue no fim, como se o motorista tivesse voltado.',
    ]) { texto(linha, 12, y, { tam: 10 }); y += 6; }

    // 2. Mapa de endereços (para os alunos)
    novaPagina();
    cabecalho(c, 'Mapa de endereços da rua');
    texto('Em outras palavras: o endereço é o "CEP" da prateleira - rua, prateleira e nível.', 10, 32, { tam: 10 });
    tabela(['Endereço', 'Área', c.regra === 'dedicada' ? 'Produto (endereço dedicado)' : 'Observação'],
      c.enderecos.map(e => [e.rotulo, AREA[e.categoria], c.regra === 'dedicada' ? (e.sku ? nomeDe(e.sku) : 'livre') : (c.regra === 'aleatoria' ? 'qualquer produto' : `só ${AREA[e.categoria].toLowerCase()}`)]),
      10, 38, [40, 40, 110]);

    // 3. Etiquetas de endereço: 2 x 3 por página
    c.enderecos.forEach((e, i) => {
      if (i % 6 === 0) novaPagina();
      const col = i % 2, lin = Math.floor((i % 6) / 2);
      const x = 8 + col * 99, yy = 8 + lin * 94;
      doc.setDrawColor(0); doc.setLineWidth(0.4); doc.rect(x, yy, 95, 90);
      qr(e.codigo, x + 22, yy + 6, 50);
      texto(e.rotulo, x + 47.5, yy + 70, { tam: 22, negrito: true, alinhar: 'center' });
      texto(`Rua ${e.rua} - Prateleira ${e.prateleira} - Nível ${e.nivel} - ${AREA[e.categoria]}`, x + 47.5, yy + 80, { tam: 9, alinhar: 'center' });
    });

    // 4. Etiquetas de caixa: 2 x 5 por página (+ etiqueta "outro cliente")
    const ocupado = c.enderecos.find(e => e.ocupado);
    const itens = [...c.caixas.map(cx => ({ cx })), ...(ocupado ? [{ outro: ocupado }] : [])];
    itens.forEach((it, i) => {
      if (i % 10 === 0) novaPagina();
      const col = i % 2, lin = Math.floor((i % 10) / 2);
      const x = 8 + col * 99, yy = 8 + lin * 56;
      doc.setDrawColor(0); doc.setLineWidth(0.4); doc.rect(x, yy, 95, 53);
      if (it.outro) {
        texto('CAIXA DE OUTRO CLIENTE', x + 47.5, yy + 20, { tam: 15, negrito: true, alinhar: 'center' });
        texto('(não é da Distribuidora Guanabara)', x + 47.5, yy + 28, { tam: 10, alinhar: 'center' });
        texto(`Instrutor: coloque no endereço ${it.outro.rotulo}`, x + 47.5, yy + 40, { tam: 9, alinhar: 'center' });
        return;
      }
      const { cx } = it;
      texto(`Grupo ${c.grupo} - Distribuidora Guanabara`, x + 4, yy + 6, { tam: 8 });
      texto(nomeDe(cx.sku), x + 4, yy + 13, { tam: 12, negrito: true });
      texto(`Lote ${cx.lote}     Validade ${dataBr(cx.validade)}`, x + 4, yy + 20, { tam: 10.5 });
      barras(cx.codigo, x + 4, yy + 23, 87, 16);
      texto(cx.codigo, x + 47.5, yy + 43, { tam: 7, alinhar: 'center' });
      if (cx.avariada) {
        doc.setLineWidth(0.8); doc.rect(x + 12, yy + 45, 71, 7);
        texto('CAIXA AVARIADA - AMASSADA E MOLHADA', x + 47.5, yy + 50, { tam: 8.5, negrito: true, alinhar: 'center' });
        doc.setLineWidth(0.4);
      }
    });

    // 5. Documentos
    const docTopo = (titulo, codigo, y0) => {
      texto(titulo, 10, y0 + 8, { tam: 14, negrito: true });
      texto(`Nº ${num(codigo)}`, 10, y0 + 15, { tam: 11 });
      qr(codigo, 165, y0 + 2, 35);
    };
    // Nota fiscal de entrada
    novaPagina(); cabecalho(c, 'Recebimento');
    docTopo('Nota fiscal (entrada)', c.nf.codigo, 28);
    texto(`Emitente: ${c.nf.fornecedor}`, 10, 52); texto(`Destinatário: ${EMPRESA.replace('—', '-')}`, 10, 58);
    texto(`Data de emissão: ${dataBr(c.dataSimulada)}`, 10, 64);
    tabela(['Produto', 'Qtd (caixas)', 'Lote(s)', 'Validade'], c.nf.itens.map(i => [nomeDe(i.sku), String(i.qtd), i.lote, dataBr(i.validade)]), 10, 70, [80, 30, 40, 40]);
    // Pedido de compra
    docTopo('Pedido de compra', c.pedidoCompra.codigo, 150);
    texto(`Fornecedor: ${c.pedidoCompra.fornecedor}`, 10, 174); texto(`Comprador: ${EMPRESA.replace('—', '-')}`, 10, 180);
    tabela(['Produto', 'Qtd pedida (caixas)'], c.pedidoCompra.itens.map(i => [nomeDe(i.sku), String(i.qtd)]), 10, 186, [120, 50]);

    // Saída
    const totalVol = c.pedidoVenda.itens.reduce((a, i) => a + i.qtd, 0);
    novaPagina(); cabecalho(c, 'Expedição (entregar na etapa de expedir)');
    docTopo('Nota fiscal de saída', c.documentosSaida.nfs, 28);
    texto(`Emitente: ${EMPRESA.replace('—', '-')}`, 10, 52); texto(`Destinatário: ${c.pedidoVenda.cliente.replace('—', '-')}`, 10, 58);
    texto(`Pedido do cliente: ${c.pedidoVenda.numero}`, 10, 64);
    tabela(['Produto', 'Qtd (caixas)'], c.pedidoVenda.itens.map(i => [nomeDe(i.sku), String(i.qtd)]), 10, 70, [120, 50]);
    docTopo('Romaneio de carga', c.documentosSaida.romaneio, 150);
    texto(`Em outras palavras: a lista do que vai no caminhão.`, 10, 174, { tam: 9 });
    texto(`Cliente: ${c.pedidoVenda.cliente.replace('—', '-')} - NF de saída ${num(c.documentosSaida.nfs)} - ${totalVol} volume(s)`, 10, 181);
    tabela(['Produto', 'Volumes'], c.pedidoVenda.itens.map(i => [nomeDe(i.sku), String(i.qtd)]), 10, 186, [120, 50]);

    novaPagina(); cabecalho(c, 'Transporte (entregar na etapa de expedir)');
    docTopo('Conhecimento de transporte (CT-e)', c.documentosSaida.cte, 28);
    texto(`Transportadora: ${TRANSPORTADORA}`, 10, 52);
    texto(`Origem: São Gonçalo/RJ - Destino: ${c.pedidoVenda.cliente.replace('—', '-')}`, 10, 58);
    texto(`NF de saída: ${num(c.documentosSaida.nfs)} - Volumes: ${totalVol}`, 10, 64);
    docTopo('Lacre do caminhão', c.documentosSaida.lacre, 110);
    texto('Em outras palavras: o selo numerado que fecha a porta do caminhão.', 10, 134, { tam: 9 });
    doc.setLineDash([2, 2]); doc.line(10, 180, 200, 180); doc.setLineDash([]);
    texto('Canhoto (entregar só no fim, como se o motorista tivesse voltado)', 10, 188, { tam: 9 });
    docTopo('Canhoto da nota fiscal', c.canhoto, 192);
    texto(`Recebemos de ${EMPRESA.replace('—', '-')} os produtos da NF ${num(c.documentosSaida.nfs)}.`, 10, 218, { tam: 10 });
    texto('Data: ____/____/______     Assinatura: ______________________________', 10, 235, { tam: 10 });
  }
  return doc;
}
