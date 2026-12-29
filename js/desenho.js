// Transforma um preset (JSON) + título + foto em imagem.
import { aplicarFiltro, novoCanvas } from './filtros.js';
import { aplicarTextura } from './texturas.js';

import { normalizar, prepararLivre } from './livre.js';

let paleta = {}; // cores com nome do modelo que está sendo desenhado
function cor(c) { // "fundo", "#aabbcc" ou "fundo/0" (a mesma cor, transparente)
  if (paleta[c]) return paleta[c];
  const m = /^(\w+)\/(\d+)$/.exec(c);
  return m && paleta[m[1]] ? paleta[m[1]] + Math.round(Math.min(100, m[2]) * 2.55).toString(16).padStart(2, '0') : c;
}

const imagens = new Map();
export function carregarImagem(src) {
  if (!imagens.has(src)) imagens.set(src, new Promise((ok, erro) => {
    const i = new Image(); i.onload = () => ok(i); i.onerror = () => { imagens.delete(src); erro(new Error(src)); }; i.src = src;
  }));
  return imagens.get(src);
}

export async function prepararPreset(id) {
  const base = `presets/${id}/`;
  const r = await fetch(base + 'preset.json');
  if (!r.ok) throw new Error(`Não achei ${base}preset.json`);
  const bruto = await r.json();
  if (bruto.livre) return prepararLivre(Object.assign(normalizar(bruto), { id, base }));
  const p = { ...bruto, id, base };
  const camadas = Object.values(p.formatos).flatMap(f => f.camadas), prontas = [];
  for (const c of camadas) {
    if (c.tipo === 'imagem') prontas.push(carregarImagem(base + c.arquivo).then(i => { c.img = i; }));
    if (c.fonte) prontas.push(document.fonts.load(fonte(c, 40), 'Aã'));
  }
  await Promise.all(prontas);
  return p;
}

export const fonte = (c, t) => `${c.italico ? 'italic ' : ''}${c.peso || 400} ${t}px "${c.fonte}", sans-serif`;

function contorno(ctx, c) {
  const { x, y, w, h } = c;
  ctx.beginPath();
  if (c.mascara === 'circulo') ctx.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, 7);
  else if (c.mascara === 'arco') { ctx.moveTo(x, y + h); ctx.lineTo(x, y + w / 2); ctx.arc(x + w / 2, y + w / 2, w / 2, Math.PI, 0); ctx.lineTo(x + w, y + h); ctx.closePath(); }
  else if (c.pontos) { c.pontos.forEach(([a, b], i) => ctx[i ? 'lineTo' : 'moveTo'](a, b)); ctx.closePath(); }
  else if (c.raio) { const r = Math.min(c.raio, w / 2, h / 2); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
  else ctx.rect(x, y, w, h);
}

// Onde a foto cai dentro da caixa. Em "cobrir", nunca deixa buraco.
export function posicaoFoto(c, foto) {
  const { x, y, w, h } = c, iw = foto.img.width, ih = foto.img.height;
  const conter = c.encaixe === 'conter';
  const s = (conter ? Math.min : Math.max)(w / iw, h / ih) * foto.zoom, fw = iw * s, fh = ih * s;
  const lx = conter ? w * 0.6 : (fw - w) / 2, ly = conter ? h * 0.6 : (fh - h) / 2;
  const dx = Math.max(-lx, Math.min(lx, foto.dx * w)), dy = Math.max(-ly, Math.min(ly, foto.dy * h));
  return { x: x + (w - fw) / 2 + dx, y: y + (h - fh) / 2 + dy, w: fw, h: fh, dx: dx / w, dy: dy / h };
}

const tratadas = new WeakMap(); // por camada: última versão já filtrada
function fotoTratada(c, e, k, guardar) {
  const f = c.foto ? { ...c.foto, zoom: c.zoom || 1, dx: c.dx || 0, dy: c.dy || 0 } : e.foto, chave = [f.id, f.zoom, f.dx, f.dy, e.filtro, e.forcaFiltro, c.x, c.y, c.w, c.h, c.encaixe, k].join();
  const ultima = tratadas.get(c);
  if (guardar && ultima?.chave === chave) return ultima.canvas;
  const o = novoCanvas(c.w * k, c.h * k), x = o.getContext('2d', { willReadFrequently: true }), p = posicaoFoto(c, f);
  x.imageSmoothingQuality = 'high';
  x.drawImage(f.img, (p.x - c.x) * k, (p.y - c.y) * k, p.w * k, p.h * k);
  aplicarFiltro(o, e.filtro, e.forcaFiltro, k);
  if (guardar) tratadas.set(c, { chave, canvas: o });
  return o;
}

// ---- título ----
function quebrar(ctx, texto, larg) {
  const linhas = [];
  let coube = true;
  for (const par of texto.split('\n')) {
    let atual = '';
    for (const p of par.split(/\s+/).filter(Boolean)) {
      const t = atual ? atual + ' ' + p : p;
      if (ctx.measureText(t).width <= larg) { atual = t; continue; }
      if (atual) linhas.push(atual);
      atual = p;
      if (ctx.measureText(p).width > larg) coube = false;
    }
    linhas.push(atual);
  }
  return { linhas, coube };
}
// Maior tamanho que cabe na caixa, com linhas equilibradas.
export function ajustarTitulo(ctx, c, bruto) {
  const txt = (c.caixa === 'alta' ? bruto.toLocaleUpperCase('pt-BR') : bruto).trim();
  if (!txt) return { linhas: [], tam: c.max, cabe: true };
  const px = c.marca ? c.marca.x * 2 : 0, py = c.marca ? c.marca.y * 2 : 0, larg = c.w - px;
  const medir = t => {
    ctx.font = fonte(c, t);
    const q = quebrar(ctx, txt, larg), cap = ctx.measureText('H').actualBoundingBoxAscent, desce = c.caixa === 'alta' ? 0 : t * 0.2;
    const alt = cap + desce + (q.linhas.length - 1) * t * c.entrelinha + py;
    return { ...q, tam: t, cap, desce, alt, cabe: q.coube && alt <= c.h };
  };
  let a = c.min, b = c.max, bom = medir(b);
  if (!bom.cabe) {
    bom = medir(a);
    while (bom.cabe && b - a > 1) { const m = (a + b) / 2, r = medir(m); if (r.cabe) { bom = r; a = m; } else b = m; }
  }
  if (bom.linhas.length > 1) { // evita linha órfã
    ctx.font = fonte(c, bom.tam);
    let lo = larg * 0.4, hi = larg, melhor = bom.linhas;
    while (hi - lo > 4) { const m = (lo + hi) / 2, q = quebrar(ctx, txt, m); if (q.coube && q.linhas.length <= bom.linhas.length) { hi = m; melhor = q.linhas; } else lo = m; }
    bom.linhas = melhor;
  }
  return bom;
}
function desenharTitulo(ctx, c, texto) {
  const a = ajustarTitulo(ctx, c, texto);
  if (!a.linhas.length) return true;
  const m = c.marca, lh = a.tam * c.entrelinha;
  const total = a.cap + a.desce + (a.linhas.length - 1) * lh + (m ? m.y * 2 : 0);
  let y = c.y + (c.vertical === 'meio' ? (c.h - total) / 2 : c.vertical === 'base' ? c.h - total : 0) + (m ? m.y : 0) + a.cap;
  ctx.font = fonte(c, a.tam); ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  const pos = a.linhas.map((l, i) => {
    const w = ctx.measureText(l).width, folga = c.w - w - (m ? m.x * 2 : 0);
    return { l, w, x: c.x + (m ? m.x : 0) + (c.alinhar === 'centro' ? folga / 2 : c.alinhar === 'direita' ? folga : 0), y: y + i * lh };
  });
  if (m) for (const p of pos) if (p.l) { ctx.fillStyle = cor(m.cor); contorno(ctx, { x: p.x - m.x, y: p.y - a.cap - m.y, w: p.w + m.x * 2, h: a.cap + a.desce * 0.55 + m.y * 2, raio: m.raio }); ctx.fill(); }
  ctx.fillStyle = cor(c.cor);
  for (const p of pos) ctx.fillText(p.l, p.x, p.y);
  return a.cabe;
}

// ---- lista com preços: nome, pontinhos, preço e descrição ----
function medirLista(ctx, c, t) {
  const f = { fonte: c.fonte, peso: c.peso }, d = { fonte: c.fonteDescricao || c.fonte, peso: c.pesoDescricao || 400 }, td = t * 0.7;
  let coube = true, alt = 0;
  const linhas = c.itens.map((it, i) => {
    ctx.font = fonte(f, t);
    const lp = it.preco ? ctx.measureText(it.preco).width : 0, n = quebrar(ctx, c.caixa === 'alta' ? it.nome.toLocaleUpperCase('pt-BR') : it.nome, c.w - (lp ? lp + t * 0.9 : 0));
    ctx.font = fonte(d, td);
    const e = it.descricao ? quebrar(ctx, it.descricao, c.w * (lp ? 0.82 : 1)) : { linhas: [], coube: true };
    coube &&= n.coube && e.coube;
    const h = n.linhas.length * t * 1.12 + e.linhas.length * td * 1.25;
    alt += h + (i ? t * 0.5 : 0);
    return { it, lp, n: n.linhas, e: e.linhas, h };
  });
  return { linhas, t, td, f, d, alt, cabe: coube && alt <= c.h };
}
function desenharLista(ctx, c) {
  if (!c.itens.length) return true;
  let a = c.min, b = c.max, m = medirLista(ctx, c, b);
  if (!m.cabe) { m = medirLista(ctx, c, a); while (m.cabe && b - a > 0.7) { const x = (a + b) / 2, q = medirLista(ctx, c, x); if (q.cabe) { m = q; a = x; } else b = x; } }
  const folga = m.linhas.length > 1 ? Math.max(0, Math.min(m.t * 0.9, (c.h - m.alt) / (m.linhas.length - 1))) : 0, { t, td } = m;
  let y = c.y; ctx.textBaseline = 'alphabetic';
  for (const l of m.linhas) {
    ctx.font = fonte(m.f, t); ctx.fillStyle = cor(c.cor); ctx.textAlign = 'left';
    let w = 0; for (const s of l.n) { y += t * 1.12; ctx.fillText(s, c.x, y - t * 0.24); w = ctx.measureText(s).width; }
    if (l.lp) {
      ctx.fillStyle = cor(c.corPreco || c.cor); ctx.fillText(l.it.preco, c.x + c.w - l.lp, y - t * 0.24);
      if (c.pontilhado) { ctx.globalAlpha *= 0.6; const r = Math.max(1, t * 0.045); for (let x = c.x + c.w - l.lp - t * 0.45; x > c.x + w + t * 0.35; x -= t * 0.3) { ctx.beginPath(); ctx.arc(x, y - t * 0.28, r, 0, 7); ctx.fill(); } ctx.globalAlpha = c.opacidade ?? 1; }
    }
    ctx.font = fonte(m.d, td); ctx.fillStyle = cor(c.corDescricao || c.cor);
    for (const s of l.e) { y += td * 1.25; ctx.fillText(s, c.x, y - td * 0.3); }
    y += t * 0.5 + folga;
  }
  return m.cabe;
}

// Foto recortada fica na frente do título; foto comum vai para trás, senão taparia o texto.
export function ordemCamadas(formato, foto) {
  const cs = formato.camadas, i = cs.findIndex(c => c.tipo === 'foto' && c.pedeRecorte), t = cs.findIndex(c => c.tipo === 'titulo');
  if (i < 0 || foto?.transparente || i < t) return cs;
  const r = cs.filter((_, n) => n !== i); r.splice(t, 0, cs[i]);
  return r;
}

export function desenhar(canvas, preset, idFormato, e, { escala = 1, guardar = false } = {}) {
  const f = preset.formatos[idFormato] || Object.values(preset.formatos)[0];
  const W = Math.round(f.largura * escala), H = Math.round(f.altura * escala);
  if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
  const ctx = canvas.getContext('2d');
  ctx.save(); ctx.scale(escala, escala); ctx.imageSmoothingQuality = 'high';
  paleta = preset.mapa || {};
  ctx.fillStyle = cor(f.fundo || '#ffffff'); ctx.fillRect(0, 0, f.largura, f.altura);
  let cabe = true;
  for (const c of ordemCamadas(f, e.foto)) {
    ctx.save();
    ctx.globalAlpha = c.opacidade ?? 1;
    if (c.giro) { const mx = c.x + c.w / 2, my = c.y + c.h / 2; ctx.translate(mx, my); ctx.rotate(c.giro * Math.PI / 180); ctx.translate(-mx, -my); }
    if (c.mistura) ctx.globalCompositeOperation = c.mistura;
    if (c.tipo === 'foto') { contorno(ctx, c); ctx.clip(); ctx.drawImage(fotoTratada(c, e, escala, guardar), c.x, c.y, c.w, c.h); }
    else if (c.tipo === 'imagem') ctx.drawImage(c.img, c.x ?? 0, c.y ?? 0, c.w ?? f.largura, c.h ?? f.altura);
    else if (c.tipo === 'forma') { contorno(ctx, c); if (c.traco) { ctx.strokeStyle = cor(c.cor); ctx.lineWidth = c.traco; ctx.stroke(); } else { ctx.fillStyle = cor(c.cor); ctx.fill(); } }
    else if (c.tipo === 'degrade') { const g = ctx.createLinearGradient(...c.de, ...c.ate); c.cores.forEach(([p, q]) => g.addColorStop(p, cor(q))); ctx.fillStyle = g; contorno(ctx, c); ctx.fill(); }
    else if (c.tipo === 'texto') cabe = desenharTitulo(ctx, c, c.texto) && cabe;
    else if (c.tipo === 'lista') cabe = desenharLista(ctx, c) && cabe;
    else if (c.tipo === 'desenho') { if (c.img) ctx.drawImage(c.img, c.x, c.y, c.w, c.h); }
    else if (c.tipo === 'titulo') cabe = desenharTitulo(ctx, c, e.titulo) && cabe;
    ctx.restore();
  }
  ctx.restore();
  if (e.textura !== 'nenhuma') {
    // miniaturas usam a textura em tamanho real reduzida, para mostrar o mesmo resultado
    ctx.save(); ctx.scale(escala, escala); aplicarTextura(ctx, e.textura, e.forcaTextura, f.largura, f.altura); ctx.restore();
  }
  return cabe;
}
