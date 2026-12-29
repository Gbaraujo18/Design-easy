// Texturas geradas por código (nenhuma imagem para baixar). Sempre iguais para o mesmo tamanho de peça.
import { novoCanvas } from './filtros.js';

function sorteio(semente) {
  return () => { semente |= 0; semente = semente + 0x6D2B79F5 | 0; let t = Math.imul(semente ^ semente >>> 15, 1 | semente); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
function pixels(w, h, fn) {
  const c = novoCanvas(w, h), x = c.getContext('2d'), img = x.createImageData(c.width, c.height), d = img.data;
  for (let y = 0, p = 0; y < c.height; y++) for (let i = 0; i < c.width; i++, p += 4) fn(d, p, i, y);
  x.putImageData(img, 0, 0);
  return c;
}
// ruído suave: ruído pequeno ampliado
function nuvem(w, h, celula, rnd) {
  const gw = Math.ceil(w / celula) + 2, g = Float32Array.from({ length: gw * (Math.ceil(h / celula) + 2) }, rnd);
  return (x, y) => {
    x /= celula; y /= celula;
    const xi = x | 0, yi = y | 0; let fx = x - xi, fy = y - yi; fx *= fx * (3 - 2 * fx); fy *= fy * (3 - 2 * fy);
    const o = yi * gw + xi, a = g[o], b = g[o + 1], c = g[o + gw], e = g[o + gw + 1];
    return a + (b - a) * fx + (c - a + (a - b - c + e) * fx) * fy;
  };
}
const cinza = (d, p, v, a = 255) => { d[p] = d[p + 1] = d[p + 2] = v; d[p + 3] = a; };

export const TEXTURAS = [
  { id: 'nenhuma', nome: 'Nenhuma' },
  { id: 'grao', nome: 'Grão', mistura: 'overlay', criar(w, h) {
    const r = sorteio(7);
    return pixels(w, h, (d, p) => cinza(d, p, 128 + (r() + r() + r() - 1.5) * 118));
  } },
  { id: 'papel', nome: 'Papel', mistura: 'multiply', criar(w, h) {
    const r = sorteio(21), a = nuvem(w + 4, h + 4, 5, r), b = nuvem(w + 4, h + 4, 17, r), c = nuvem(w + 4, h + 4, 220, r);
    const alt = (x, y) => a(x, y) * 0.6 + b(x, y) * 1.4;
    return pixels(w, h, (d, p, x, y) => { const v = 226 + (alt(x + 2, y + 2) - alt(x, y)) * 72 + (c(x, y) - 0.5) * 22 + (r() - 0.5) * 22; d[p] = v; d[p + 1] = v - 3; d[p + 2] = v - 11; d[p + 3] = 255; });
  } },
  { id: 'amassado', nome: 'Amassado', mistura: 'hard-light', criar(w, h) {
    // facetas de papel em três escalas: cada ponto se inclina a partir do centro mais próximo
    const r = sorteio(5), W = w / 2 | 0, H = h / 2 | 0, escalas = [[14, 26, 900], [45, 20, 144], [130, 11, 36]].map(([n, k, s]) => ({ k, s, p: Float32Array.from({ length: Math.round(n * H / 675) * 2 }, (_, i) => r() * ((i % 2 ? H : W) + 120) - 60) }));
    const meia = pixels(W, H, (d, q, x, y) => {
      let v = 128;
      for (const { k, s, p } of escalas) {
        let m = 1e9, o = 0; for (let i = 0; i < p.length; i += 2) { const e = (x - p[i]) ** 2 + (y - p[i + 1]) ** 2; if (e < m) { m = e; o = i; } }
        v += k * ((x - p[o]) * 0.6 + (y - p[o + 1]) * 0.8) / Math.sqrt(m + s);
      }
      cinza(d, q, Math.max(40, Math.min(220, v)));
    });
    const c = novoCanvas(w, h), x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(meia, 0, 0, c.width, c.height);
    return c;
  } },
  { id: 'dobrado', nome: 'Dobrado', mistura: 'hard-light', criar(w, h) {
    const r = sorteio(12), jx = nuvem(w, h, 60, r), jy = nuvem(w, h, 9, r), linhas = [h / 3, h * 2 / 3];
    return pixels(w, h, (d, p, x, y) => {
      let v = 128, gasto = 0;
      const dobra = (dist, seg) => { const a = Math.abs(dist); if (a < 90) v += (dist < 0 ? -1 : 1) * (1 - a / 90) ** 2 * 26; if (a < 5 * seg) gasto = Math.max(gasto, (1 - a / (5 * seg)) * 120 * seg); };
      const s = 0.35 + jx(x, y) * 0.5 + jy(x, y) * 0.35;
      dobra(x - w / 2 + (jy(x, y) - 0.5) * 3, s); for (const l of linhas) dobra(y - l + (jy(x, y) - 0.5) * 3, s);
      cinza(d, p, v + gasto + (r() - 0.5) * 10);
    });
  } },
  { id: 'poeira', nome: 'Poeira', mistura: 'screen', criar(w, h) {
    const r = sorteio(33), c = novoCanvas(w, h), x = c.getContext('2d');
    x.strokeStyle = x.fillStyle = '#fff'; x.lineCap = 'round';
    for (let i = 0; i < w * h / 1900; i++) { x.globalAlpha = 0.2 + r() * 0.7; x.beginPath(); x.arc(r() * w, r() * h, 0.4 + r() ** 5 * 3.4, 0, 7); x.fill(); }
    for (let i = 0; i < 26; i++) { const a = r() * w, b = r() * h, t = 20 + r() * 60; x.globalAlpha = 0.35 + r() * 0.4; x.lineWidth = 0.8 + r(); x.beginPath(); x.moveTo(a, b); x.bezierCurveTo(a + (r() - 0.5) * t, b + (r() - 0.5) * t, a + (r() - 0.5) * t, b + (r() - 0.5) * t, a + (r() - 0.5) * t * 2, b + (r() - 0.5) * t * 2); x.stroke(); }
    for (let i = 0; i < 7; i++) { const a = r() * w, b = r() * h * 0.7; x.globalAlpha = 0.18 + r() * 0.25; x.lineWidth = 1; x.beginPath(); x.moveTo(a, b); x.lineTo(a + (r() - 0.5) * 14, b + h * (0.15 + r() * 0.4)); x.stroke(); }
    return c;
  } },
  { id: 'desgaste', nome: 'Desgaste', mistura: 'screen', criar(w, h) {
    const r = sorteio(90), a = nuvem(w, h, 150, r), b = nuvem(w, h, 11, r), c = nuvem(w, h, 3, r);
    return pixels(w, h, (d, p, x, y) => {
      const e = Math.min(x, y, w - x, h - y) / 130, borda = e < 1 ? (1 - e) * 0.16 : 0;
      const v = a(x, y) * 0.42 + b(x, y) * 0.34 + c(x, y) * 0.34 + borda - 0.735;
      cinza(d, p, 244, v > 0 ? Math.min(1, v * 14) * 235 : 0);
    });
  } },
  { id: 'luz', nome: 'Luz vazada', mistura: 'screen', criar(w, h) {
    const c = novoCanvas(w, h), x = c.getContext('2d');
    for (const [cx, cy, raio, cor] of [[1.05, 0.12, 0.85, '255,106,32'], [1.02, 0.24, 0.36, '255,120,30'], [-0.08, 0.95, 0.6, '232,52,84']]) {
      const g = x.createRadialGradient(cx * w, cy * h, 0, cx * w, cy * h, raio * w);
      g.addColorStop(0, `rgba(${cor},.85)`); g.addColorStop(0.45, `rgba(${cor},.34)`); g.addColorStop(1, `rgba(${cor},0)`);
      x.globalCompositeOperation = 'lighter'; x.fillStyle = g; x.fillRect(0, 0, w, h);
    }
    return c;
  } },
];

const guardadas = new Map();
export function aplicarTextura(ctx, id, forca, w, h) {
  const t = TEXTURAS.find(x => x.id === id);
  if (!t?.criar || forca <= 0) return;
  const chave = `${id}/${w}x${h}`;
  if (!guardadas.has(chave)) {
    if (guardadas.size > 9) guardadas.delete(guardadas.keys().next().value); // não acumular memória no celular
    guardadas.set(chave, t.criar(w, h));
  }
  ctx.save(); ctx.globalCompositeOperation = t.mistura; ctx.globalAlpha = forca;
  ctx.drawImage(guardadas.get(chave), 0, 0, w, h);
  ctx.restore();
}
