// Câmera do celular como coletor de dados (biblioteca html5-qrcode, carregada só quando preciso).
let carregando = null;
function carregarBiblioteca() {
  if (window.Html5Qrcode) return Promise.resolve();
  carregando ??= new Promise((ok, falha) => {
    const s = document.createElement('script');
    s.src = new URL('../vendor/html5-qrcode.min.js', import.meta.url).href;
    s.onload = ok; s.onerror = () => { carregando = null; falha(new Error('Não foi possível carregar o leitor.')); };
    document.head.appendChild(s);
  });
  return carregando;
}

// Abre a câmera dentro do elemento e chama onCodigo(texto) na primeira leitura.
export async function abrirLeitor(elemento, onCodigo) {
  await carregarBiblioteca();
  if (!elemento.id) elemento.id = 'leitor-' + Math.random().toString(36).slice(2);
  const F = window.Html5QrcodeSupportedFormats;
  const leitor = new window.Html5Qrcode(elemento.id, { formatsToSupport: [F.QR_CODE, F.CODE_128], verbose: false });
  let lido = false;
  await leitor.start({ facingMode: 'environment' }, { fps: 10, qrbox: { width: 260, height: 180 } }, texto => {
    if (lido) return;
    lido = true;
    if (navigator.vibrate) navigator.vibrate(60);
    fechar().finally(() => onCodigo(texto));
  }, () => {});
  async function fechar() { try { if (leitor.isScanning) await leitor.stop(); leitor.clear(); } catch { /* já fechado */ } }
  return { fechar };
}
