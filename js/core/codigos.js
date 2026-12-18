// Formato do texto gravado em cada etiqueta: SIM|G{grupo}|{TIPO}|{valor}
export const TIPOS = ['CX', 'END', 'NF', 'PC', 'NFS', 'ROM', 'CTE', 'LAC', 'CAN'];

export function montarCodigo({ grupo, tipo, valor }) {
  return `SIM|G${grupo}|${tipo}|${valor}`;
}

export function lerCodigo(texto) {
  if (typeof texto !== 'string') return null;
  const partes = texto.trim().split('|');
  if (partes.length !== 4 || partes[0] !== 'SIM') return null;
  const m = /^G([1-3])$/.exec(partes[1]);
  if (!m || !TIPOS.includes(partes[2]) || !partes[3]) return null;
  return { grupo: Number(m[1]), tipo: partes[2], valor: partes[3] };
}
