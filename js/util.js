import { novoCanvas } from './filtros.js';
export const $ = s => document.querySelector(s);

let tempo;
export function recado(t) { const r = $('#recado'); r.textContent = t; clearTimeout(tempo); tempo = setTimeout(() => { r.textContent = ''; }, 3800); }

// Nesta versão, publicada no Claude, o download passa pelo próprio Claude.
const downloads = window.claude?.use ? window.claude.use('downloads').catch(() => null) : Promise.resolve(null);
export async function salvar(blob, nome) {
  if (!blob) return recado('Não deu para gerar o arquivo. Feche outras abas e tente de novo.');
  const d = await downloads;
  if (d) {
    try { await d.save({ filename: nome, data: blob }); recado('Pronto. Arquivo salvo.'); }
    catch (e) { console.warn(e); recado('O arquivo não foi salvo. Clique em Baixar de novo e confirme o download.'); }
    return;
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = nome;
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
// fotos de celular chegam enormes: reduzir evita travar
export function reduzir(img, lado) {
  const w = img.naturalWidth || img.width, h = img.naturalHeight || img.height, k = Math.min(1, lado / Math.max(w, h)), c = novoCanvas(w * k, h * k), x = c.getContext('2d');
  x.imageSmoothingQuality = 'high'; x.drawImage(img, 0, 0, c.width, c.height);
  return c;
}
export function opaca(c) {
  const p = novoCanvas(64, 64), x = p.getContext('2d'); x.drawImage(c, 0, 0, 64, 64);
  const d = x.getImageData(0, 0, 64, 64).data; let furos = 0;
  for (let i = 3; i < d.length; i += 4) if (d[i] < 128) furos++;
  return furos < 40;
}
export function lerArquivo(arq) {
  return new Promise((ok, erro) => {
    const i = new Image(), u = URL.createObjectURL(arq);
    i.onload = () => { const c = reduzir(i, 2800); URL.revokeObjectURL(u); ok(c); };
    i.onerror = () => { URL.revokeObjectURL(u); erro(); };
    i.src = u;
  });
}
let destino = () => {};
export async function receber(arq, fn = destino) {
  if (!arq) return;
  try { fn(await lerArquivo(arq), arq.name.replace(/\.[^.]+$/, '')); }
  catch { recado(/hei[cf]$/i.test(arq.name) ? 'Este navegador não abre fotos HEIC. Salve a foto como JPG e tente de novo.' : 'Não consegui abrir este arquivo. Use uma foto em JPG ou PNG.'); }
}
$('#arquivo').onchange = e => { receber(e.target.files[0]); e.target.value = ''; };
export function pedirFoto(fn) { destino = fn; $('#arquivo').click(); }
