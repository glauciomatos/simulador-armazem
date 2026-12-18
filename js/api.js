// Conversa com a planilha (Apps Script) e guarda as leituras quando falta internet.
const CHAVE = 'simwms_fila';

export function criarApi({ url, fetchFn = globalThis.fetch?.bind(globalThis), storage = globalThis.localStorage }) {
  const ler = () => { try { return JSON.parse(storage.getItem(CHAVE) || '[]'); } catch { return []; } };
  const gravar = f => storage.setItem(CHAVE, JSON.stringify(f));
  let enviando = null;

  async function post(corpo) {
    const r = await fetchFn(url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(corpo) });
    return r.json();
  }
  async function get(params) {
    const r = await fetchFn(`${url}?${new URLSearchParams(params)}`);
    return r.json();
  }

  async function sincronizar() {
    if (enviando) return enviando;
    enviando = (async () => {
      const fila = ler();
      if (!fila.length) return { ok: true, pendentes: 0 };
      try {
        const resp = await post({ acao: 'leituras', itens: fila });
        if (!resp?.ok || !Array.isArray(resp.recebidos)) return { ok: false, pendentes: fila.length };
        const recebidos = new Set(resp.recebidos);
        const resto = ler().filter(l => !recebidos.has(l.id));
        gravar(resto);
        return { ok: true, pendentes: resto.length };
      } catch {
        return { ok: false, pendentes: ler().length };
      }
    })();
    try { return await enviando; } finally { enviando = null; }
  }

  return {
    _storage: storage,
    pendentes: () => ler(),
    async enviarLeitura(l) {
      const fila = ler();
      if (!fila.some(x => x.id === l.id)) { fila.push(l); gravar(fila); }
      return sincronizar();
    },
    sincronizar,
    buscarCenario: grupo => get({ acao: 'cenarioAtivo', grupo }),
    buscarCenarios: () => get({ acao: 'cenariosAtivos' }),
    buscarLeituras: (cenarioId, aPartirDe = 0) => get({ acao: 'leituras', cenarioId, aPartirDe }),
    admin: (acao, senha, dados = {}) => post({ acao, senha, ...dados }),
  };
}

// Modo demonstração: tudo fica guardado neste aparelho (sem planilha). Mesma interface de criarApi.
export function criarApiLocal({ storage = globalThis.localStorage } = {}) {
  const CHAVE_DB = 'simwms_local_db';
  const ler = () => { try { return JSON.parse(storage.getItem(CHAVE_DB) || 'null') ?? { cenarios: [], leituras: [] }; } catch { return { cenarios: [], leituras: [] }; } };
  const gravar = db => storage.setItem(CHAVE_DB, JSON.stringify(db));
  return {
    local: true,
    _storage: storage,
    pendentes: () => [],
    async enviarLeitura(l) {
      const db = ler();
      if (!db.leituras.some(x => x.id === l.id)) { db.leituras.push(l); gravar(db); }
      return { ok: true, pendentes: 0 };
    },
    sincronizar: async () => ({ ok: true, pendentes: 0 }),
    buscarCenario: async grupo => ({ ok: true, cenario: ler().cenarios.find(c => c.grupo === Number(grupo)) ?? null }),
    buscarCenarios: async () => ({ ok: true, cenarios: ler().cenarios }),
    async buscarLeituras(cenarioId, aPartirDe = 0) {
      const db = ler();
      return { ok: true, leituras: db.leituras.slice(Number(aPartirDe)).filter(l => l.cenarioId === cenarioId), proximo: db.leituras.length };
    },
    async admin(acao, _senha, dados = {}) {
      const db = ler();
      if (acao === 'criarCenarios') db.cenarios = (dados.cenarios ?? []).map(c => ({ ...c, pesos: dados.pesos ?? null }));
      else if (acao === 'encerrar') db.cenarios = [];
      else if (acao !== 'login') return { ok: false, erro: 'acao' };
      gravar(db);
      return { ok: true };
    },
  };
}
