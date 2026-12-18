// Acuracidade, nota sugerida e feedback do grupo.
export const PESOS_PADRAO = { acuracidade: 60, problemas: 30, tempo: 10 };

export const NOMES_ERRO = {
  outro_grupo: 'etiqueta de outro grupo', produto_trocado: 'produto trocado', qtd_errada: 'quantidade divergente não apontada',
  endereco_errado: 'endereço errado', validade_nao_conferida: 'validade não conferida', avaria_nao_apontada: 'avaria não apontada',
  documento_nao_conferido: 'documento não conferido', lacre_esquecido: 'lacre esquecido', fifo: 'FIFO não respeitado',
  agendamento: 'agendamento errado', problema_inexistente: 'problema apontado sem existir',
};

const umaCasa = n => Math.round(n * 10) / 10;

export function calcularNota(cenario, estado, leituras, pesos = PESOS_PADRAO) {
  const contam = estado.resultados.filter(r => r.conta);
  const certas = contam.filter(r => r.ok).length;
  const total = contam.length;
  const acuracidade = total ? umaCasa((certas / total) * 100) : 0;

  const plantados = cenario.problemas.filter(p => p.tipo !== 'pedido_urgente').length;
  const descobertos = estado.apontados.length;
  const terminou = estado.etapa === 'fim' && estado.fimTs != null;
  const minutos = estado.inicioTs == null ? 0 : Math.round(((estado.fimTs ?? Math.max(...leituras.map(l => l.ts), estado.inicioTs)) - estado.inicioTs) / 60000);

  const brutos = {
    acuracidade: total ? (certas / total) * pesos.acuracidade : 0,
    problemas: plantados ? (descobertos / plantados) * pesos.problemas : pesos.problemas,
    tempo: terminou && minutos <= cenario.tempoMin ? pesos.tempo : 0,
  };
  const pontos = { acuracidade: umaCasa(brutos.acuracidade), problemas: umaCasa(brutos.problemas), tempo: umaCasa(brutos.tempo) };
  const nota = Math.round(brutos.acuracidade + brutos.problemas + brutos.tempo);

  const errosPorTipo = {};
  for (const r of contam) if (r.tipoErro) errosPorTipo[r.tipoErro] = (errosPorTipo[r.tipoErro] ?? 0) + 1;
  const vistos = new Set();
  const leiturasPorAluno = {};
  for (const l of leituras) {
    if (vistos.has(l.id)) continue;
    vistos.add(l.id);
    leiturasPorAluno[l.aluno] = (leiturasPorAluno[l.aluno] ?? 0) + 1;
  }

  const partes = [`Nota sugerida: ${nota}.`, `Acuracidade de ${String(acuracidade).replace('.', ',')}% (${certas} de ${total} leituras certas).`];
  if (plantados) partes.push(`Descobriram ${descobertos} de ${plantados} problema(s).`);
  partes.push(terminou ? (brutos.tempo ? `Terminaram em ${minutos} min, dentro do tempo.` : `Terminaram em ${minutos} min, fora do tempo de ${cenario.tempoMin} min.`)
    : 'Não terminaram a operação.');
  const pior = Object.entries(errosPorTipo).sort((a, b) => b[1] - a[1])[0];
  partes.push(pior ? `Erro mais frequente: ${NOMES_ERRO[pior[0]] ?? pior[0]} (${pior[1]}×).` : 'Nenhum erro registrado.');

  return { acuracidade, certas, total, problemasPlantados: plantados, problemasDescobertos: descobertos, pontos, nota, errosPorTipo, leiturasPorAluno, minutos, feedback: partes.join(' ') };
}
