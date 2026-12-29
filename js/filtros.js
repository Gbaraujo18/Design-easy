// Filtros de cor. Cada um é uma matriz de cor + uma curva por canal, então são rápidos até no celular.
const LUM = [0.2126, 0.7152, 0.0722];
const limita = v => (v < 0 ? 0 : v > 255 ? 255 : v);

function matrizSaturacao(s) {
  return [0, 1, 2].flatMap(i => LUM.map((l, j) => l * (1 - s) + (i === j ? s : 0)));
}
// contraste em S, com pretos levantados (fade) e ganho por canal
function curva({ contraste = 1, brilho = 0, preto = 0, branco = 255, ganho = 1 }) {
  return Uint8ClampedArray.from({ length: 256 }, (_, i) => {
    let v = ((i / 255 - 0.5) * contraste + 0.5 + brilho) * ganho;
    v = Math.min(1, Math.max(0, v));
    return preto + v * (branco - preto);
  });
}
function duasCores(escura, clara, contraste = 1.25) {
  const base = curva({ contraste });
  return [0, 1, 2].map(c => Uint8ClampedArray.from({ length: 256 }, (_, i) => escura[c] + (clara[c] - escura[c]) * base[i] / 255));
}
const igual = o => { const c = curva(o); return [c, c, c]; };

export const FILTROS = [
  { id: 'original', nome: 'Original' },
  { id: 'vivo', nome: 'Vivo', m: matrizSaturacao(1.35), l: igual({ contraste: 1.12 }) },
  { id: 'quente', nome: 'Quente', m: matrizSaturacao(1.08), l: [curva({ ganho: 1.1, preto: 8 }), curva({ ganho: 1.01 }), curva({ ganho: 0.82, preto: 6 })] },
  { id: 'frio', nome: 'Frio', m: matrizSaturacao(0.9), l: [curva({ ganho: 0.86 }), curva({ ganho: 0.99, preto: 6 }), curva({ ganho: 1.1, preto: 16 })] },
  { id: 'filme', nome: 'Filme', m: matrizSaturacao(0.82), l: [curva({ contraste: 1.12, preto: 26, branco: 250 }), curva({ contraste: 1.08, preto: 30, branco: 240 }), curva({ contraste: 0.95, preto: 42, branco: 214 })] },
  { id: 'desbotado', nome: 'Desbotado', m: matrizSaturacao(0.55), l: igual({ contraste: 0.82, preto: 34, branco: 244, brilho: 0.03 }) },
  { id: 'pb', nome: 'Preto e branco', m: matrizSaturacao(0), l: igual({ contraste: 1.22 }) },
  { id: 'uva', nome: 'Uva', m: matrizSaturacao(0), l: duasCores([44, 12, 82], [255, 196, 168]) },
  { id: 'mar', nome: 'Mar', m: matrizSaturacao(0), l: duasCores([6, 32, 92], [188, 246, 214]) },
  { id: 'reticula', nome: 'Retícula', reticula: true },
];

export function aplicarFiltro(canvas, id, forca, escala = 1) {
  const f = FILTROS.find(x => x.id === id);
  if (!f || f.id === 'original' || forca <= 0) return;
  const { width: w, height: h } = canvas;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (f.reticula) return reticula(canvas, ctx, forca, escala);
  const img = ctx.getImageData(0, 0, w, h), d = img.data;
  const [a, b, c, e, g, i, j, k, l] = f.m, [R, G, B] = f.l, q = 1 - forca;
  for (let p = 0; p < d.length; p += 4) {
    if (!d[p + 3]) continue;
    const r = d[p], v = d[p + 1], z = d[p + 2];
    d[p] = r * q + R[limita(a * r + b * v + c * z) | 0] * forca;
    d[p + 1] = v * q + G[limita(e * r + g * v + i * z) | 0] * forca;
    d[p + 2] = z * q + B[limita(j * r + k * v + l * z) | 0] * forca;
  }
  ctx.putImageData(img, 0, 0);
}

// Pontos de impressão: o tamanho de cada ponto segue o quanto a foto é escura ali.
function reticula(canvas, ctx, forca, escala) {
  const { width: w, height: h } = canvas, passo = Math.max(2.5, 11 * escala), ang = Math.PI / 4;
  const pw = Math.max(1, Math.round(w / passo)), ph = Math.max(1, Math.round(h / passo));
  const peq = novoCanvas(pw, ph), pc = peq.getContext('2d', { willReadFrequently: true });
  pc.imageSmoothingQuality = 'high';
  pc.drawImage(canvas, 0, 0, pw, ph);
  const d = pc.getImageData(0, 0, pw, ph).data;
  // estica a luz da foto para que imagem escura não vire um borrão preto
  const luz = [];
  for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 128) luz.push((d[i] * LUM[0] + d[i + 1] * LUM[1] + d[i + 2] * LUM[2]) / 255);
  luz.sort((a, b) => a - b);
  const lo = luz[luz.length * 0.04 | 0] ?? 0, hi = Math.max(lo + 0.2, luz[luz.length * 0.96 | 0] ?? 1), meio = Math.min(0.8, Math.max(0.2, ((luz[luz.length >> 1] ?? 0.5) - lo) / (hi - lo))), gama = Math.log(0.52) / Math.log(meio);
  const sai = novoCanvas(w, h), s = sai.getContext('2d');
  s.fillStyle = '#f7f5ee'; s.fillRect(0, 0, w, h);
  s.fillStyle = '#16181d'; s.beginPath();
  const n = Math.ceil(Math.hypot(w, h) / passo / 2) + 1, cos = Math.cos(ang), sen = Math.sin(ang);
  for (let y = -n; y <= n; y++) for (let x = -n; x <= n; x++) {
    const cx = w / 2 + (x * cos - y * sen) * passo, cy = h / 2 + (x * sen + y * cos) * passo;
    if (cx < -passo || cy < -passo || cx > w + passo || cy > h + passo) continue;
    const px = Math.min(pw - 1, Math.max(0, cx / w * pw | 0)), py = Math.min(ph - 1, Math.max(0, cy / h * ph | 0)), o = (py * pw + px) * 4;
    const v = Math.min(1, Math.max(0, ((d[o] * LUM[0] + d[o + 1] * LUM[1] + d[o + 2] * LUM[2]) / 255 - lo) / (hi - lo)));
    const t = 1 - v ** gama;
    const r = Math.sqrt(t) * passo * 0.74;
    if (r < 0.25) continue;
    s.moveTo(cx + r, cy); s.arc(cx, cy, r, 0, 6.2832);
  }
  s.fill();
  s.globalCompositeOperation = 'destination-in'; s.drawImage(canvas, 0, 0);
  ctx.save(); ctx.globalCompositeOperation = 'source-atop'; ctx.globalAlpha = forca; ctx.drawImage(sai, 0, 0); ctx.restore();
}

export function novoCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h));
  return c;
}
