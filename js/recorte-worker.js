// Tira o fundo no próprio aparelho: a foto nunca sai do navegador.
import * as ort from '../vendor/ort.wasm.bundle.min.js';
const LADO = 320;
let sessao, partes; // a página baixa os arquivos e entrega aqui

function iniciar() {
  sessao ??= (async () => {
    const [w, a, b] = partes; partes = null;
    const m = new Uint8Array(a.length + b.length); m.set(a); m.set(b, a.length); // em duas partes por causa do limite do GitHub
    ort.env.wasm.numThreads = 1; ort.env.wasm.wasmBinary = w;
    return ort.InferenceSession.create(m, { executionProviders: ['wasm'] });
  })().catch(e => { sessao = null; throw e; });
  return sessao;
}

// média em janela (r) por somas acumuladas
function media(src, w, h, r) {
  const t = new Float32Array(src.length), o = new Float32Array(src.length);
  for (let y = 0; y < h; y++) { let s = 0; for (let x = -r; x < w; x++) { if (x + r < w) s += src[y * w + x + r]; if (x - r - 1 >= 0) s -= src[y * w + x - r - 1]; if (x >= 0) t[y * w + x] = s / (Math.min(w - 1, x + r) - Math.max(0, x - r) + 1); } }
  for (let x = 0; x < w; x++) { let s = 0; for (let y = -r; y < h; y++) { if (y + r < h) s += t[(y + r) * w + x]; if (y - r - 1 >= 0) s -= t[(y - r - 1) * w + x]; if (y >= 0) o[y * w + x] = s / (Math.min(h - 1, y + r) - Math.max(0, y - r) + 1); } }
  return o;
}
// Filtro guiado: puxa a borda borrada da máscara para a borda real da foto.
function guiar(I, p, w, h, r, eps) {
  const mul = (a, b) => a.map((v, i) => v * b[i]);
  const mI = media(I, w, h, r), mp = media(p, w, h, r), cII = media(mul(I, I), w, h, r), cIp = media(mul(I, p), w, h, r);
  const a = cII.map((v, i) => (cIp[i] - mI[i] * mp[i]) / (v - mI[i] * mI[i] + eps)), b = mp.map((v, i) => v - a[i] * mI[i]);
  const ma = media(a, w, h, r), mb = media(b, w, h, r);
  return ma.map((v, i) => v * I[i] + mb[i]);
}
const degrau = (v, a, b) => { v = Math.min(1, Math.max(0, (v - a) / (b - a))); return v * v * (3 - 2 * v); };

async function inferir(s, px) { // px: 320x320 RGBA
  const n = LADO * LADO, e = new Float32Array(n * 3), M = [0.485, 0.456, 0.406], D = [0.229, 0.224, 0.225];
  let max = 1; for (let i = 0; i < px.length; i++) if (i % 4 < 3 && px[i] > max) max = px[i];
  for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) e[c * n + i] = (px[i * 4 + c] / max - M[c]) / D[c];
  const saida = await s.run({ [s.inputNames[0]]: new ort.Tensor('float32', e, [1, 3, LADO, LADO]) }), r = saida[s.outputNames[0]].data;
  let lo = Infinity, hi = -Infinity; for (const v of r) { if (v < lo) lo = v; if (v > hi) hi = v; }
  return r.map(v => (v - lo) / (hi - lo || 1));
}
// recorta um pedaço da foto e reduz para 320x320, pela média dos pixels
function amostrar(g, w, h, c) {
  const o = new Float32Array(LADO * LADO * 4);
  for (let y = 0; y < LADO; y++) for (let x = 0; x < LADO; x++) {
    const x0 = Math.min(w - 1, c.x + x * c.w / LADO | 0), x1 = Math.min(w, Math.max(x0 + 1, c.x + (x + 1) * c.w / LADO | 0)), y0 = Math.min(h - 1, c.y + y * c.h / LADO | 0), y1 = Math.min(h, Math.max(y0 + 1, c.y + (y + 1) * c.h / LADO | 0));
    let R = 0, G = 0, B = 0; for (let j = y0; j < y1; j++) for (let i = x0; i < x1; i++) { const k = (j * w + i) * 4; R += g[k]; G += g[k + 1]; B += g[k + 2]; }
    const n = (x1 - x0) * (y1 - y0), k = (y * LADO + x) * 4; o[k] = R / n; o[k + 1] = G / n; o[k + 2] = B / n;
  }
  return o;
}
function ler(m, u, v) { // leitura suave da máscara 320x320 (u, v de 0 a 1)
  u = Math.min(LADO - 1.001, Math.max(0, u * LADO - 0.5)); v = Math.min(LADO - 1.001, Math.max(0, v * LADO - 0.5));
  const a = u | 0, b = v | 0, fx = u - a, fy = v - b, o = b * LADO + a;
  return (m[o] * (1 - fx) + m[o + 1] * fx) * (1 - fy) + (m[o + LADO] * (1 - fx) + m[o + LADO + 1] * fx) * fy;
}
// apaga restos soltos: pedaços bem menores que o principal
function limparRestos(m, w, h, corte = 0.3) {
  const id = new Int32Array(w * h), tam = [0], pilha = [];
  for (let i = 0; i < id.length; i++) if (!id[i] && m[i] > corte) {
    const n = tam.length; let q = 0; id[i] = n; pilha.push(i);
    while (pilha.length) { const k = pilha.pop(), x = k % w; q++; if (x && !id[k - 1] && m[k - 1] > corte) { id[k - 1] = n; pilha.push(k - 1); } if (x < w - 1 && !id[k + 1] && m[k + 1] > corte) { id[k + 1] = n; pilha.push(k + 1); } if (k >= w && !id[k - w] && m[k - w] > corte) { id[k - w] = n; pilha.push(k - w); } if (k + w < id.length && !id[k + w] && m[k + w] > corte) { id[k + w] = n; pilha.push(k + w); } }
    tam.push(q);
  }
  const min = tam.reduce((a, b) => Math.max(a, b), 0) * 0.12;
  for (let i = 0; i < id.length; i++) if (id[i] && tam[id[i]] < min) m[i] = 0;
}

onmessage = async ({ data: { foto320, guia, w, h, arquivos } }) => {
  if (arquivos) partes = arquivos;
  try {
    const s = await iniciar();
    postMessage({ tipo: 'recortando' });
    const m = await inferir(s, foto320); limparRestos(m, LADO, LADO);
    // segunda passada, com a câmera "mais perto" do que foi encontrado
    let a = LADO, b = LADO, c = -1, d = -1, perto = null, cx;
    for (let i = 0; i < m.length; i++) if (m[i] > 0.4) { const x = i % LADO, y = i / LADO | 0; if (x < a) a = x; if (x > c) c = x; if (y < b) b = y; if (y > d) d = y; }
    if (c > a && d > b) {
      const mx = (c - a) * 0.12 + 4, my = (d - b) * 0.12 + 4; a = Math.max(0, a - mx); b = Math.max(0, b - my); c = Math.min(LADO, c + mx); d = Math.min(LADO, d + my);
      cx = { x: a / LADO * w, y: b / LADO * h, w: (c - a) / LADO * w, h: (d - b) / LADO * h };
      if (cx.w * cx.h < w * h * 0.4 && cx.w > 40 && cx.h > 40) perto = await inferir(s, amostrar(guia, w, h, cx));
    }
    const p = new Float32Array(w * h), I = new Float32Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const k = y * w + x; let v = ler(m, (x + 0.5) / w, (y + 0.5) / h);
      if (perto) { const u = (x + 0.5 - cx.x) / cx.w, t = (y + 0.5 - cx.y) / cx.h; v = u < 0 || t < 0 || u > 1 || t > 1 ? 0 : v * 0.5 + ler(perto, u, t) * 0.5; }
      p[k] = degrau(v, 0.14, 0.6);
      I[k] = (guia[k * 4] * 0.3 + guia[k * 4 + 1] * 0.59 + guia[k * 4 + 2] * 0.11) / 255;
    }
    limparRestos(p, w, h);
    const f = guiar(I, p, w, h, Math.max(2, Math.round(Math.max(w, h) / 200)), 5e-4);
    const px = new Uint8ClampedArray(w * h * 4); let cheio = 0;
    for (let k = 0; k < f.length; k++) { const a = degrau(f[k], 0.28, 0.9); cheio += a; px[k * 4] = px[k * 4 + 1] = px[k * 4 + 2] = 255; px[k * 4 + 3] = a * 255; }
    postMessage({ tipo: 'pronto', px, w, h, cheio: cheio / f.length }, [px.buffer]);
  } catch (e) { postMessage({ tipo: 'erro', motivo: String(e?.message || e) }); }
};
