// Simulador de Recebimento e Expedição — backend na planilha Google.
// Cole este arquivo no Apps Script da planilha (Extensões > Apps Script).
// Defina a senha do painel em: Configurações do projeto > Propriedades do script > SENHA.

var ABA_CENARIOS = 'Cenarios';
var ABA_LEITURAS = 'Leituras';
var COLS_CENARIOS = ['id', 'grupo', 'nivel', 'regra', 'semente', 'problemas_json', 'tempoMin', 'pesos_json', 'ativo', 'criadoEm'];
var COLS_LEITURAS = ['id', 'cenarioId', 'grupo', 'aluno', 'etapa', 'acao', 'codigo', 'qtd', 'problema', 'escolha_json', 'ts', 'recebidoEm'];

function aba_(nome, cols) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(nome);
  if (!sh) {
    sh = ss.insertSheet(nome);
    sh.appendRow(cols);
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1000, cols.length).setNumberFormat('@');
  }
  return sh;
}

function linhas_(nome, cols) {
  var sh = aba_(nome, cols);
  var v = sh.getDataRange().getValues();
  var cab = v.shift();
  return v.map(function (r) { var o = {}; cab.forEach(function (c, i) { o[c] = r[i]; }); return o; });
}

// Tudo é gravado como texto: evita que o Sheets transforme códigos em números/datas ou execute fórmulas.
function txt_(v) {
  var t = v == null ? '' : String(v);
  return /^[=+\-@]/.test(t) ? "'" + t : t;
}
function gravar_(sh, linhas) {
  if (!linhas.length) return;
  var r = sh.getRange(sh.getLastRow() + 1, 1, linhas.length, linhas[0].length);
  r.setNumberFormat('@');
  r.setValues(linhas.map(function (l) { return l.map(txt_); }));
}
function ativo_(v) { return v === true || String(v).toUpperCase() === 'TRUE'; }

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function cenarioParaJson_(c) {
  return {
    id: String(c.id), grupo: Number(c.grupo), nivel: Number(c.nivel), regra: String(c.regra), semente: String(c.semente),
    problemas: JSON.parse(c.problemas_json || '[]'), tempoMin: Number(c.tempoMin), pesos: JSON.parse(c.pesos_json || 'null')
  };
}

function leituraParaJson_(l) {
  var o = {
    id: String(l.id), cenarioId: String(l.cenarioId), grupo: Number(l.grupo), aluno: String(l.aluno), etapa: String(l.etapa),
    acao: String(l.acao), ts: Number(l.ts)
  };
  if (l.codigo !== '') o.codigo = String(l.codigo);
  if (l.qtd !== '') o.qtd = Number(l.qtd);
  if (l.problema !== '') o.problema = String(l.problema);
  if (l.escolha_json !== '') o.escolha = JSON.parse(l.escolha_json);
  return o;
}

function doGet(e) {
  var p = (e && e.parameter) || {};
  try {
    if (p.acao === 'cenarioAtivo') {
      var c = linhas_(ABA_CENARIOS, COLS_CENARIOS).filter(function (x) { return ativo_(x.ativo) && Number(x.grupo) === Number(p.grupo); }).pop();
      return json_({ ok: true, cenario: c ? cenarioParaJson_(c) : null });
    }
    if (p.acao === 'cenariosAtivos') {
      var cs = linhas_(ABA_CENARIOS, COLS_CENARIOS).filter(function (x) { return ativo_(x.ativo); });
      return json_({ ok: true, cenarios: cs.map(cenarioParaJson_) });
    }
    if (p.acao === 'leituras') {
      // Só as linhas novas: aPartirDe = quantas linhas de dados o celular já recebeu
      var sh = aba_(ABA_LEITURAS, COLS_LEITURAS);
      var total = Math.max(sh.getLastRow() - 1, 0);
      var inicio = Math.min(Math.max(Number(p.aPartirDe || 0), 0), total);
      var ls = [];
      if (total > inicio) {
        sh.getRange(inicio + 2, 1, total - inicio, COLS_LEITURAS.length).getValues().forEach(function (r) {
          var o = {}; COLS_LEITURAS.forEach(function (c, i) { o[c] = r[i]; });
          if (String(o.cenarioId) === String(p.cenarioId)) {
            try { ls.push(leituraParaJson_(o)); } catch (err) { /* linha editada à mão: ignora */ }
          }
        });
      }
      return json_({ ok: true, leituras: ls, proximo: total });
    }
    return json_({ ok: true, servico: 'simulador-wms' });
  } catch (err) {
    return json_({ ok: false, erro: String(err) });
  }
}

function senhaOk_(s) {
  var certa = PropertiesService.getScriptProperties().getProperty('SENHA');
  return !!certa && s === certa;
}

function doPost(e) {
  var corpo;
  try { corpo = JSON.parse(e.postData.contents); } catch (err) { return json_({ ok: false, erro: 'corpo' }); }
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    if (corpo.acao === 'leituras') {
      var sh = aba_(ABA_LEITURAS, COLS_LEITURAS);
      var existentes = {};
      linhas_(ABA_LEITURAS, COLS_LEITURAS).forEach(function (l) { existentes[String(l.id)] = true; });
      var novas = [];
      var recebidos = [];
      (corpo.itens || []).forEach(function (l) {
        if (!l || !l.id) return;
        recebidos.push(l.id);
        if (existentes[l.id]) return;
        existentes[l.id] = true;
        novas.push([l.id, l.cenarioId, l.grupo, String(l.aluno || '').slice(0, 30), l.etapa, l.acao,
          l.codigo == null ? '' : String(l.codigo).slice(0, 200), l.qtd == null ? '' : l.qtd, l.problema || '',
          l.escolha ? JSON.stringify(l.escolha) : '', l.ts, new Date().toISOString()]);
      });
      gravar_(sh, novas);
      return json_({ ok: true, recebidos: recebidos });
    }

    if (!senhaOk_(corpo.senha)) return json_({ ok: false, erro: 'senha' });

    if (corpo.acao === 'login') return json_({ ok: true });

    if (corpo.acao === 'criarCenarios') {
      var shc = aba_(ABA_CENARIOS, COLS_CENARIOS);
      desativar_(shc);
      var agora = new Date();
      gravar_(shc, (corpo.cenarios || []).map(function (c) {
        return [c.id, c.grupo, c.nivel, c.regra, c.semente, JSON.stringify(c.problemas || []), c.tempoMin,
          JSON.stringify(corpo.pesos || null), 'TRUE', agora.toISOString()];
      }));
      return json_({ ok: true });
    }

    if (corpo.acao === 'encerrar') {
      desativar_(aba_(ABA_CENARIOS, COLS_CENARIOS));
      return json_({ ok: true });
    }

    return json_({ ok: false, erro: 'acao' });
  } finally {
    lock.releaseLock();
  }
}

function desativar_(sh) {
  var n = sh.getLastRow() - 1;
  if (n < 1) return;
  var col = COLS_CENARIOS.indexOf('ativo') + 1;
  var r = sh.getRange(2, col, n, 1);
  r.setValues(r.getValues().map(function () { return ['FALSE']; }));
}
