// Modelos "livres": tudo dentro deles pode ser editado (textos, listas, cores, desenhos).
// O conteúdo pode vir da IA ou do banco, então passa sempre por normalizar() antes de ser usado.
export const FONTES = {
  'Schibsted Grotesk': 'neutra, moderna', 'Archivo': 'sem serifa firme', 'Archivo Black': 'pesada', 'Nunito': 'arredondada, boa para leitura', 'Oswald': 'estreita', 'Bebas Neue': 'estreita só em maiúsculas', 'Anton': 'estreita e pesada',
  'Fraunces': 'serifada com personalidade', 'Playfair Display': 'serifada elegante', 'DM Serif Display': 'serifada de título', 'Abril Fatface': 'serifada gorda',
  'Fredoka': 'infantil, redonda', 'Chewy': 'cartum', 'Bungee': 'letreiro urbano', 'Monoton': 'neon retrô', 'Press Start 2P': 'pixel, videogame', 'Poiret One': 'art déco fina', 'Special Elite': 'máquina de escrever', 'Rye': 'faroeste', 'UnifrakturCook': 'gótica medieval',
  'Creepster': 'terror divertido, Halloween', 'Eater': 'terror corroído', 'Nosifer': 'sangue escorrendo, só título curto', 'Metal Mania': 'metal, sombria', 'Mountains of Christmas': 'Natal lúdico',
  'Lobster': 'manuscrita encorpada', 'Pacifico': 'manuscrita de praia', 'Great Vibes': 'manuscrita de convite', 'Caveat Brush': 'pincel à mão',
};
export const FOTOS_EXEMPLO = { 'fotos/barista.jpg': 'barista sorrindo em um café', 'fotos/croissant.jpg': 'croissant em tábua de madeira', 'fotos/graos-de-cafe.jpg': 'grãos de café, textura escura', 'fotos/montanha.jpg': 'montanhas na neblina, preto e branco', 'fotos/viagem.jpg': 'mapa, câmera e mochila', 'fotos/mesa-amarela.jpg': 'mesa amarela com papelaria' };
Object.assign(FOTOS_EXEMPLO, { 'fotos/burger-duplo.webp': 'hambúrguer duplo alto, recortado sem fundo', 'fotos/burger-cheddar.webp': 'hambúrguer com cheddar escorrendo, recortado', 'fotos/batatas.webp': 'batata frita vista de cima, recortada', 'fotos/chope.webp': 'caneca de chope, recortada', 'fotos/refrigerante.webp': 'copo de refrigerante com gelo, recortado', 'fotos/frango-a.jpg': 'frango frito em prato branco', 'fotos/frango-b.jpg': 'pedaços de frango frito, fundo escuro', 'fotos/prato-nuggets.jpg': 'nuggets com batata em prato, de cima', 'fotos/tigela-massa.jpg': 'tigela de macarrão oriental, de cima', 'fotos/prato-massa.jpg': 'massa com frutos do mar, de cima', 'fotos/arroz-frango.jpg': 'arroz com frango agridoce, de cima', 'fotos/cachorro-quente.jpg': 'cachorro-quente com molhos', 'fotos/espeto-grelha.jpg': 'espetinhos na grelha', 'fotos/espeto-porcao.jpg': 'espetinhos com fritas e tomate', 'fotos/espeto-largo.jpg': 'espetos na churrasqueira, horizontal', 'fotos/carne-brasa.jpg': 'carne na brasa, escura, horizontal', 'fotos/show.jpg': 'plateia de show, luz vermelha', 'fotos/sorriso.jpg': 'mulher de cabelo cacheado sorrindo', 'fotos/pele.jpg': 'close de rosto, pele iluminada', 'fotos/perfume.jpg': 'perfume e cremes em fundo dourado', 'fotos/arquitetura.jpg': 'arquitetura minimalista com árvores', 'fotos/futebol.jpg': 'jogador chutando bola em campo', 'fotos/natal.jpg': 'enfeite de Natal vermelho com luzes' });

// Imagens que a pessoa enviou nesta visita. Ficam na memória; o modelo guarda só o código delas.
export const enviadas = new Map();
export function registrarImagem(img, transparente) { const id = 'pessoa:' + Math.random().toString(36).slice(2, 10); enviadas.set(id, { img, transparente }); return id; }
const arquivos = new Map();
function abrirFoto(src) {
  if (enviadas.has(src)) return Promise.resolve(enviadas.get(src));
  if (!arquivos.has(src)) arquivos.set(src, new Promise((ok, erro) => { const i = new Image(); i.onload = () => ok({ img: i, transparente: /\.webp$/.test(src) }); i.onerror = () => { arquivos.delete(src); erro(new Error(src)); }; i.src = src; }));
  return arquivos.get(src);
}
const PESO_FIXO = { 'UnifrakturCook': 700 };

const num = (v, a, b, padrao) => { v = Number(v); return Number.isFinite(v) ? Math.min(b, Math.max(a, v)) : padrao; };
const txt = (v, n) => String(v ?? '').replace(/\u0000/g, '').slice(0, n);
const HEX = /^#[0-9a-f]{6}([0-9a-f]{2})?$/i;

export function limparSvg(s) {
  s = txt(s, 14000);
  const m = s.match(/<svg[^>]*>([\s\S]*)<\/svg>/i); if (m) s = m[1];
  return s.replace(/<\s*(script|foreignObject|style|iframe|image|animate\w*|set)\b[\s\S]*?(<\/\s*\1\s*>|\/>)/gi, '').replace(/\son\w+\s*=\s*("[^"]*"|'[^']*')/gi, '').replace(/(xlink:)?href\s*=\s*("(?!#)[^"]*"|'(?!#)[^']*')/gi, '').replace(/url\(\s*(?!['"]?#)[^)]*\)/gi, 'none').replace(/&(?!(amp|lt|gt|quot|apos|#\d+|#x[\da-f]+);)/gi, '&amp;');
}

export function normalizarCamada(c, larg, alt, nomes) {
  if (!c || typeof c !== 'object') return null;
  const cor = (v, p) => typeof v === 'string' && (nomes.has(v.replace(/\/\d{1,3}$/, '')) || HEX.test(v)) ? v : p;
  const o = { tipo: c.tipo, x: num(c.x, -larg, larg * 2, 0), y: num(c.y, -alt, alt * 2, 0), w: num(c.w, 4, larg * 3, larg), h: num(c.h, 2, alt * 3, 100) };
  if (c.nome) o.nome = txt(c.nome, 40);
  if (c.opacidade != null) o.opacidade = num(c.opacidade, 0, 1, 1);
  if (c.giro) o.giro = num(c.giro, -180, 180, 0);
  if (['multiply', 'screen', 'overlay'].includes(c.mistura)) o.mistura = c.mistura;
  const letra = () => { o.fonte = Object.hasOwn(FONTES, c.fonte) ? c.fonte : 'Schibsted Grotesk'; o.peso = PESO_FIXO[o.fonte] || Math.round(num(c.peso, 200, 900, 400)); o.max = num(c.max ?? c.tam, 10, 700, 48); o.min = num(c.min, 8, o.max, Math.max(8, o.max * 0.45)); o.cor = cor(c.cor, '#111111'); if (c.caixa === 'alta') o.caixa = 'alta'; };
  const contorno = () => { if (c.raio) o.raio = num(c.raio, 0, 2000, 0); if (['arco', 'circulo'].includes(c.mascara)) o.mascara = c.mascara; if (Array.isArray(c.pontos) && c.pontos.length > 2) o.pontos = c.pontos.slice(0, 200).map(p => [num(p?.[0], -larg, larg * 2, 0), num(p?.[1], -alt, alt * 2, 0)]); };
  if (c.tipo === 'texto') {
    letra(); o.texto = txt(c.texto, 600); o.alinhar = ['esquerda', 'centro', 'direita'].includes(c.alinhar) ? c.alinhar : 'esquerda'; o.vertical = ['topo', 'meio', 'base'].includes(c.vertical) ? c.vertical : 'topo'; o.entrelinha = num(c.entrelinha, 0.7, 2.5, 1.15); if (c.italico) o.italico = true;
    if (c.marca) o.marca = { cor: cor(c.marca.cor, '#ffffff'), x: num(c.marca.x, 0, 200, 20), y: num(c.marca.y, 0, 200, 14), raio: num(c.marca.raio, 0, 200, 0) };
  } else if (c.tipo === 'lista') {
    letra(); o.itens = (Array.isArray(c.itens) ? c.itens : []).slice(0, 40).map(i => ({ nome: txt(i?.nome, 120), preco: txt(i?.preco, 24), descricao: txt(i?.descricao, 240) }));
    if (Object.hasOwn(FONTES, c.fonteDescricao)) o.fonteDescricao = c.fonteDescricao; o.corPreco = cor(c.corPreco, o.cor); o.corDescricao = cor(c.corDescricao, o.cor); o.pontilhado = !!c.pontilhado;
  } else if (c.tipo === 'forma') { contorno(); o.cor = cor(c.cor, '#cccccc'); if (c.traco) o.traco = num(c.traco, 0.5, 200, 2); }
  else if (c.tipo === 'degrade') { contorno(); const p = v => [num(v?.[0], -larg, larg * 2, 0), num(v?.[1], -alt, alt * 2, 0)]; o.de = p(c.de); o.ate = p(c.ate); o.cores = (Array.isArray(c.cores) ? c.cores : []).slice(0, 8).map(q => [num(q?.[0], 0, 1, 0), cor(q?.[1], '#00000000')]); if (o.cores.length < 2) return null; }
  else if (c.tipo === 'foto') { contorno(); if (c.encaixe === 'conter') o.encaixe = 'conter';
    const certo = v => Object.hasOwn(FOTOS_EXEMPLO, v ?? ''); o.padrao = certo(c.padrao) ? c.padrao : certo(c.src) ? c.src : ''; o.src = /^pessoa:\w+$/.test(c.src || '') && enviadas.has(c.src) ? c.src : o.padrao;
    o.zoom = num(c.zoom, 1, 3, 1); o.dx = num(c.dx, -3, 3, 0); o.dy = num(c.dy, -3, 3, 0); }
  else if (c.tipo === 'desenho') { o.vb = /^[-\d.\s]+$/.test(c.vb || '') ? c.vb : '0 0 100 100'; o.svg = limparSvg(c.svg); if (!o.svg) return null; }
  else return null;
  return o;
}

export function normalizar(b) {
  const f = b.formatos ? Object.values(b.formatos)[0] : b;
  const largura = Math.round(num(f.largura, 540, 1920, 1080)), altura = Math.round(num(f.altura, 540, 2700, 1350));
  const cores = (Array.isArray(b.cores) ? b.cores : []).slice(0, 10).map((c, i) => ({ id: /^[a-z][a-z0-9]{0,20}$/.test(c?.id || '') ? c.id : 'cor' + i, nome: txt(c?.nome || c?.id, 24), cor: HEX.test(c?.cor || '') ? c.cor.slice(0, 7) : '#888888' }));
  const nomes = new Set(cores.map(c => c.id));
  const p = { livre: true, nome: txt(b.nome || 'Modelo novo', 40), cores, foto: Object.hasOwn(FOTOS_EXEMPLO, b.foto) ? b.foto : 'fotos/barista.jpg', titulo: '', formatos: {} };
  p.formatos.unico = { nome: 'Peça', largura, altura, fundo: typeof f.fundo === 'string' && (nomes.has(f.fundo) || HEX.test(f.fundo)) ? f.fundo : '#ffffff', camadas: (Array.isArray(f.camadas) ? f.camadas : []).slice(0, 120).map(c => normalizarCamada(c, largura, altura, nomes)).filter(Boolean) };
  return p;
}
export const camadasDe = p => p.formatos.unico.camadas;
export const nomesDeCor = p => new Set(p.cores.map(c => c.id));

// desenha os SVGs com as cores atuais e garante as fontes
export async function prepararLivre(p) {
  p.mapa = Object.fromEntries(p.cores.map(c => [c.id, c.cor]));
  const espera = [];
  for (const c of camadasDe(p)) {
    if (c.fonte) { espera.push(document.fonts.load(`${c.peso} 40px "${c.fonte}"`, 'Aã')); if (c.fonteDescricao) espera.push(document.fonts.load(`400 40px "${c.fonteDescricao}"`, 'Aã')); }
    if (c.tipo === 'foto') { const src = c.src || p.foto; if (c.foto?.id !== src) espera.push(abrirFoto(src).catch(() => abrirFoto(p.foto)).then(f => { c.foto = { ...f, id: src }; })); }
    if (c.tipo !== 'desenho') continue;
    const k = Math.min(3, Math.max(1, 1400 / Math.max(c.w, c.h))), corpo = c.svg.replace(/\{([a-z][a-z0-9]*)\}/g, (_, n) => p.mapa[n] || '#888888');
    const chave = corpo + c.vb + Math.round(c.w / 60);
    if (c.chave === chave) continue;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="${c.vb}" width="${Math.round(c.w * k)}" height="${Math.round(c.h * k)}">${corpo}</svg>`;
    espera.push(new Promise(ok => { const i = new Image(); i.onload = () => { c.img = i; c.chave = chave; ok(); }; i.onerror = () => { c.chave = chave; ok(); }; i.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg); }));
  }
  await Promise.all(espera);
  return p;
}
export function serializar(p) {
  const { nome, cores, foto } = p, f = p.formatos.unico;
  return { livre: true, nome, foto, cores, formatos: { unico: { nome: f.nome, largura: f.largura, altura: f.altura, fundo: f.fundo, camadas: f.camadas.map(({ img, chave, foto: _, ...c }) => c) } } };
}
