import { novoCanvas } from './filtros.js';
import { $, recado, salvar, pedirFoto, reduzir, opaca } from './util.js';

const LADO_MASCARA = 1200;
const PARTES = [['motor-01.bin', 5000000], ['motor-02.bin', 5000000], ['motor-03.bin', 4848852], ['modelo-01.bin', 5000000], ['modelo-02.bin', 5000000], ['modelo-03.bin', 5000000], ['modelo-04.bin', 5000000], ['modelo-05.bin', 5000000], ['modelo-06.bin', 5000000], ['modelo-07.bin', 5000000], ['modelo-08.bin', 5000000], ['modelo-09.bin', 4173029]]; // [arquivo, tamanho em bytes]
const TOTAL = PARTES.reduce((s, p) => s + p[1], 0), GUARDADO = 'recorte-v1';
function juntar(lista, inicio) { const p = lista.filter((_, i) => PARTES[i][0].startsWith(inicio)), t = new Uint8Array(p.reduce((s, q) => s + q.length, 0)); let n = 0; for (const q of p) { t.set(q, n); n += q.length; } return t; }
async function baixar([nome, soma], feito, avisar) {
  const url = 'vendor/' + nome;
  let guarda = null, r = null;
  try { guarda = await caches.open(GUARDADO); r = await guarda.match(url); } catch { /* sem cache: baixa normalmente */ }
  const novo = !r; r ??= await fetch(url);
  if (!r.ok) throw new Error('rede');
  const buf = new Uint8Array(soma), leitor = r.body.getReader(); let n = 0;
  for (;;) {
    const { done, value } = await leitor.read(); if (done) break;
    buf.set(value, n); n += value.length; feito.n += value.length;
    if (novo) avisar(feito.n / TOTAL);
  }
  if (n !== soma) throw new Error('arquivo incompleto: ' + nome);
  if (novo && guarda) guarda.put(url, new Response(buf)).catch(() => {});
  return buf;
}

const tela = $('#recorte'), r = { foto: null, cor: null, mascara: null, fundo: '', pincel: '', volta: [], nome: 'foto' };
let trabalhador, entregue = false, vez = 0, aoUsar = () => {};

function mostrar(estado) { // vazio | espera | pronto
  $('#recorte-vazio').hidden = estado !== 'vazio';
  $('#recorte-area').hidden = estado === 'vazio';
  $('#progresso').hidden = estado !== 'espera';
  $('#recorte-controles').hidden = estado !== 'pronto';
}
function progresso(txt, parte) {
  $('#progresso-texto').textContent = txt;
  $('#progresso-barra').parentElement.classList.toggle('pensando', parte == null);
  if (parte != null) $('#progresso-barra').style.width = `${parte * 100}%`;
}

export async function recortar(img, nome = 'foto') {
  const minha = ++vez, foto = reduzir(img, 2400);
  Object.assign(r, { foto, cor: null, mascara: null, volta: [], nome }); escolherPincel(''); escolherFundo('');
  tela.width = foto.width; tela.height = foto.height;
  tela.style.setProperty('--prop', foto.width / foto.height);
  tela.getContext('2d').drawImage(foto, 0, 0);
  mostrar('espera'); progresso('Preparando', 0);

  const k = Math.min(1, LADO_MASCARA / Math.max(foto.width, foto.height)), g = novoCanvas(foto.width * k, foto.height * k), p = novoCanvas(320, 320);
  for (const c of [g, p]) { const x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high'; x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(foto, 0, 0, c.width, c.height); }
  const falhou = () => { trabalhador?.terminate(); trabalhador = null; entregue = false; if (minha === vez) { mostrar('vazio'); recado('Não deu para tirar o fundo. Confira a internet e tente de novo.'); } };
  trabalhador ??= new Worker(new URL('./recorte-worker.js', import.meta.url), { type: 'module' });
  trabalhador.onerror = falhou;
  trabalhador.onmessage = ({ data: d }) => {
    if (minha !== vez) return;
    if (d.tipo === 'recortando') progresso('Tirando o fundo');
    else if (d.tipo === 'erro') { console.error(d.motivo); falhou(); }
    else if (d.tipo === 'pronto') {
      const m = novoCanvas(d.w, d.h); m.getContext('2d').putImageData(new ImageData(d.px, d.w, d.h), 0, 0);
      r.mascara = m; r.cor = limparBorda(foto, m); mostrar('pronto'); pintar();
      if (d.cheio < 0.01) { escolherPincel('recuperar'); recado('Não achei nada em destaque nesta foto. Pinte com Recuperar o que quer manter.'); }
    }
  };
  const ler = c => c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
  // uma troca de foto no meio do caminho: respostas antigas são ignoradas por "vez"
  const a = ler(p), b = ler(g);
  let arquivos;
  if (!entregue) try {
    const feito = { n: 0 };
    const lista = await Promise.all(PARTES.map(q => baixar(q, feito, n => { if (minha === vez) progresso('Baixando a ferramenta de recorte (60 MB, só na primeira vez)', n); })));
    arquivos = [juntar(lista, 'motor'), juntar(lista, 'modelo'), new Uint8Array(0)];
  } catch (x) { console.error(x); return falhou(); }
  if (minha !== vez) return;
  entregue = true;
  trabalhador.postMessage({ foto320: a, guia: b, w: g.width, h: g.height, arquivos }, [a.buffer, b.buffer, ...(arquivos || []).map(q => q.buffer)]);
}

// Tira o "halo": nos pixels da borda, troca a cor misturada com o fundo pela cor de dentro do objeto.
function limparBorda(foto, mascara) {
  const w = foto.width, h = foto.height, dentro = novoCanvas(w, h), x = dentro.getContext('2d');
  x.drawImage(mascara, 0, 0, w, h); x.globalCompositeOperation = 'source-in'; x.drawImage(foto, 0, 0);
  const k = Math.min(1, 160 / Math.max(w, h)), p = novoCanvas(w * k, h * k), px = p.getContext('2d'); px.imageSmoothingQuality = 'high'; px.drawImage(dentro, 0, 0, p.width, p.height);
  const est = novoCanvas(w, h), ex = est.getContext('2d', { willReadFrequently: true }); ex.imageSmoothingQuality = 'high'; ex.drawImage(p, 0, 0, w, h);
  const mm = novoCanvas(w, h), mx = mm.getContext('2d', { willReadFrequently: true }); mx.drawImage(mascara, 0, 0, w, h);
  const sai = novoCanvas(w, h), sx = sai.getContext('2d', { willReadFrequently: true }); sx.drawImage(foto, 0, 0);
  const E = ex.getImageData(0, 0, w, h).data, A = mx.getImageData(0, 0, w, h).data, img = sx.getImageData(0, 0, w, h), S = img.data;
  for (let i = 0; i < S.length; i += 4) { const a = A[i + 3] / 255; if (a < 0.03 || a > 0.97 || E[i + 3] < 12) continue; const q = (1 - a) * 0.85; for (let c = 0; c < 3; c++) S[i + c] += (E[i + c] - S[i + c]) * q; }
  sx.putImageData(img, 0, 0);
  return sai;
}

function pintar(destino = tela, fundo = r.fundo, final = false) {
  const x = destino.getContext('2d'), w = destino.width, h = destino.height;
  x.save(); x.clearRect(0, 0, w, h);
  x.imageSmoothingQuality = 'high'; x.drawImage(r.mascara, 0, 0, w, h);
  x.globalCompositeOperation = 'source-in'; x.drawImage(r.cor, 0, 0, w, h);
  x.globalCompositeOperation = 'destination-over';
  if (!final && r.pincel === 'recuperar') { x.globalAlpha = 0.35; x.drawImage(r.foto, 0, 0, w, h); x.globalAlpha = 1; }
  if (fundo) { x.fillStyle = fundo; x.fillRect(0, 0, w, h); }
  x.restore();
}
function resultado(fundo) {
  const t = novoCanvas(r.foto.width, r.foto.height); pintar(t, '', true);
  let caixa = { x: 0, y: 0, w: t.width, h: t.height };
  if ($('#aparar').checked) {
    const m = r.mascara, d = m.getContext('2d').getImageData(0, 0, m.width, m.height).data; let a = m.width, b = m.height, c = -1, e = -1;
    for (let y = 0; y < m.height; y++) for (let x = 0; x < m.width; x++) if (d[(y * m.width + x) * 4 + 3] > 12) { if (x < a) a = x; if (x > c) c = x; if (y < b) b = y; if (y > e) e = y; }
    if (c < 0) return null;
    const k = t.width / m.width; caixa = { x: Math.floor(a * k), y: Math.floor(b * k), w: Math.ceil((c - a + 1) * k), h: Math.ceil((e - b + 1) * k) };
  }
  const o = novoCanvas(caixa.w, caixa.h), x = o.getContext('2d');
  if (fundo) { x.fillStyle = fundo; x.fillRect(0, 0, o.width, o.height); }
  x.drawImage(t, -caixa.x, -caixa.y);
  return o;
}

function escolherPincel(p) {
  r.pincel = p;
  document.querySelectorAll('[data-pincel]').forEach(b => b.setAttribute('aria-pressed', b.dataset.pincel === p));
  tela.classList.toggle('pintando', !!p);
  $('#desfazer').disabled = !r.volta.length;
  if (r.mascara) pintar();
}
function escolherFundo(c) {
  r.fundo = c;
  document.querySelectorAll('#cores button').forEach(b => b.setAttribute('aria-pressed', b.dataset.cor === c));
  if (r.mascara) pintar();
}

let ultimo = null;
function ponto(e) { const b = tela.getBoundingClientRect(); return { x: (e.clientX - b.left) / b.width * r.mascara.width, y: (e.clientY - b.top) / b.height * r.mascara.height }; }
function traco(a, b) {
  const x = r.mascara.getContext('2d'), raio = Math.max(r.mascara.width, r.mascara.height) * $('#tam-pincel').value / 200;
  const passos = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / (raio * 0.3)));
  x.save(); x.globalCompositeOperation = r.pincel === 'apagar' ? 'destination-out' : 'source-over';
  for (let i = 0; i <= passos; i++) {
    const px = a.x + (b.x - a.x) * i / passos, py = a.y + (b.y - a.y) * i / passos, g = x.createRadialGradient(px, py, raio * 0.72, px, py, raio);
    g.addColorStop(0, '#fff'); g.addColorStop(1, '#fff0'); x.fillStyle = g; x.beginPath(); x.arc(px, py, raio, 0, 7); x.fill();
  }
  x.restore(); pintar();
}
tela.addEventListener('pointerdown', e => {
  if (!r.pincel || !r.mascara || !e.isPrimary || e.button) return;
  const c = novoCanvas(r.mascara.width, r.mascara.height); c.getContext('2d').drawImage(r.mascara, 0, 0);
  r.volta.push(c); if (r.volta.length > 10) r.volta.shift(); $('#desfazer').disabled = false;
  tela.setPointerCapture(e.pointerId); ultimo = ponto(e); traco(ultimo, ultimo);
});
tela.addEventListener('pointermove', e => { if (!ultimo || !e.isPrimary) return; const p = ponto(e); traco(ultimo, p); ultimo = p; });
for (const t of ['pointerup', 'pointercancel']) tela.addEventListener(t, () => { ultimo = null; });

export function iniciarRecorte({ exemplos, usar }) {
  aoUsar = usar;
  document.querySelectorAll('[data-pincel]').forEach(b => b.onclick = () => escolherPincel(r.pincel === b.dataset.pincel ? '' : b.dataset.pincel));
  $('#desfazer').onclick = () => { const v = r.volta.pop(); if (v) { r.mascara = v; $('#desfazer').disabled = !r.volta.length; pintar(); } };
  const cores = [['', 'Sem fundo'], ['#ffffff', 'Branco'], ['#111111', 'Preto'], ['#ffc629', 'Amarelo'], ['#e8402a', 'Vermelho'], ['#1d3a8a', 'Azul'], ['#ffc2d4', 'Rosa']];
  for (const [c, n] of cores) { const b = document.createElement('button'); b.dataset.cor = c; b.title = n; b.setAttribute('aria-label', n); b.setAttribute('aria-pressed', !c); c ? b.style.setProperty('--c', c) : b.classList.add('nada'); b.onclick = () => escolherFundo(c); $('#cores').append(b); }
  const livre = Object.assign(document.createElement('input'), { type: 'color', value: '#7fb7a5', title: 'Outra cor' }); livre.setAttribute('aria-label', 'Outra cor'); livre.oninput = () => escolherFundo(livre.value); $('#cores').append(livre);
  const abrir = () => pedirFoto((img, nome) => recortar(img, nome));
  $('#recorte-escolher').onclick = $('#recorte-trocar').onclick = abrir;
  for (const [src, img] of exemplos) { const b = document.createElement('button'); b.style.backgroundImage = `url(${src})`; b.setAttribute('aria-label', 'Testar com esta foto'); b.onclick = async () => recortar(await img(), 'exemplo'); $('#recorte-fotos').append(b); }
  const vazio = () => recado('O recorte está vazio. Use Recuperar para trazer a foto de volta.');
  $('#recorte-baixar').onclick = () => { const o = resultado(r.fundo); if (!o) return vazio(); o.toBlob(b => salvar(b, `${r.nome}-sem-fundo.png`), 'image/png'); };
  $('#recorte-usar').onclick = () => { const o = resultado(''); if (!o) return vazio(); aoUsar(o, !opaca(o)); };
}
