// Edição de modelos livres: selecionar na peça, escrever, mover, aumentar, trocar cor.
import { $, pedirFoto, recado, opaca } from './util.js';
import { posicaoFoto } from './desenho.js';
import { FOTOS_EXEMPLO, registrarImagem, FONTES, camadasDe, prepararLivre, serializar, normalizar } from './livre.js';

const peca = $('#peca'), quadro = $('#selecao'), alca = $('#alca');
let p = null, sel = -1, voltas = [], ultimaMarca = '', tempoMarca = 0, aoMudar = () => {}, mostrarPainel = () => {}, tirarFundo = () => {}, alvo = null;
const el = (tag, props = {}, ...filhos) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(props)) k.startsWith('aria') || k === 'for' ? e.setAttribute(k, v) : e[k] = v; e.append(...filhos); return e; };
const editavel = (c, f) => ['texto', 'lista', 'desenho', 'foto'].includes(c.tipo) || (c.tipo === 'forma' && c.w * c.h < f.largura * f.altura * 0.35);
const forma = () => p.formatos.unico;
export const ativo = () => !!p;

function marcar(motivo) { // guarda o estado antes de mexer; toques seguidos do mesmo tipo contam como um
  const agora = Date.now();
  if (motivo !== ultimaMarca || agora - tempoMarca > 1500) { voltas.push(JSON.stringify(serializar(p))); if (voltas.length > 40) voltas.shift(); }
  ultimaMarca = motivo; tempoMarca = agora; $('#voltar-edicao').disabled = false;
}
async function aplicar() { const alvo = p; await prepararLivre(alvo); if (alvo === p) { aoMudar(alvo); posicionar(); } }

export function abrir(modelo, limpar = true) {
  alvo = null;
  if (modelo !== p || limpar) { voltas = []; $('#voltar-edicao').disabled = true; }
  p = modelo; sel = -1; if (!p) { quadro.hidden = true; return; }
  desenharLista(); desenharCores();
}
export function trocarConteudo(novo) { // resultado de um pedido ao Claude, com volta
  marcar('pedido' + Date.now()); Object.assign(p, { nome: novo.nome, cores: novo.cores, formatos: novo.formatos }); sel = -1; desenharLista(); desenharCores(); return aplicar();
}
$('#voltar-edicao').onclick = () => {
  const v = voltas.pop(); if (!v) return; $('#voltar-edicao').disabled = !voltas.length; ultimaMarca = '';
  const n = normalizar(JSON.parse(v)); Object.assign(p, { nome: n.nome, cores: n.cores, formatos: n.formatos }); sel = -1; desenharLista(); desenharCores(); aplicar();
};

function resumo(c) { return c.tipo === 'lista' ? c.itens.map(i => i.nome).join(', ') : c.tipo === 'texto' ? c.texto.replace(/\n/g, ' ') : ''; }
function desenharLista() {
  $('#elemento').hidden = true; const l = $('#lista-elementos'); l.hidden = false;
  const f = forma(), nomeTipo = { texto: 'Texto', lista: 'Lista', desenho: 'Desenho', forma: 'Forma' };
  const linhas = camadasDe(p).map((c, i) => [c, i]).filter(([c]) => editavel(c, f) && !['forma', 'foto'].includes(c.tipo)).sort(([a], [b]) => (a.tipo === 'desenho') - (b.tipo === 'desenho') || a.y - b.y || a.x - b.x);
  const fotos = camadasDe(p).map((c, i) => [c, i]).filter(([c]) => c.tipo === 'foto'), tira = el('div', { className: 'imagens' });
  for (const [c, i] of fotos) { const m = document.createElement('canvas'); m.width = m.height = 120; miniFoto(m, c); tira.append(el('button', { title: 'Trocar imagem', 'aria-label': `Imagem ${tira.children.length + 1}: trocar`, onclick: () => selecionar(i) }, m)); }
  l.replaceChildren(...(fotos.length ? [el('b', { className: 'rotulo', textContent: 'Imagens (toque para trocar)' }), tira, el('b', { className: 'rotulo', textContent: 'Textos e desenhos' })] : []), ...linhas.map(([c, i]) => el('button', { onclick: () => selecionar(i) }, el('b', { textContent: nomeTipo[c.tipo] }), el('span', { textContent: resumo(c) || c.nome || '' }))),
    el('button', { className: 'botao', textContent: 'Adicionar texto', onclick: () => {
      marcar('novo'); const escura = p.cores.length > 1 ? p.cores.find(c => c.id !== f.fundo).id : '#111111';
      camadasDe(p).push({ tipo: 'texto', nome: 'Texto', texto: 'Escreva aqui', x: 240, y: f.altura / 2 - 50, w: 600, h: 100, fonte: 'Schibsted Grotesk', peso: 700, max: 64, min: 24, cor: escura, alinhar: 'centro', vertical: 'meio', entrelinha: 1.15 });
      aplicar().then(() => selecionar(camadasDe(p).length - 1));
    } }));
}
function miniFoto(m, c) { const g = c.foto?.img; if (!g) return; const x = m.getContext('2d'), w = g.width, h = g.height, k = (c.foto.transparente ? Math.min : Math.max)(120 / w, 120 / h); x.clearRect(0, 0, 120, 120); x.drawImage(g, (120 - w * k) / 2, (120 - h * k) / 2, w * k, h * k); }
async function porImagem(c, src) { marcar('imagem' + src + Date.now()); c.src = src; c.zoom = 1; c.dx = c.dy = 0; await aplicar(); const i = camadasDe(p).indexOf(c); if (i >= 0) selecionar(i); }
// foto que chegou de fora (arrastada, colada ou do "Tirar fundo"): vai para a imagem escolhida ou para a primeira
export function receberFoto(img, transparente = !opaca(img)) {
  const cs = camadasDe(p), c = cs.includes(alvo) ? alvo : cs[sel]?.tipo === 'foto' ? cs[sel] : cs.find(q => q.tipo === 'foto');
  if (!c) return recado('Este modelo não tem imagem para trocar.');
  alvo = null; return porImagem(c, registrarImagem(img, transparente));
}
function desenharCores() {
  $('#paleta-cores').replaceChildren(...p.cores.map(c => { const i = el('input', { type: 'color', value: c.cor }); i.oninput = () => { marcar('cor' + c.id); c.cor = i.value; aplicar(); }; return el('label', {}, i, c.nome); }));
}

export function selecionar(i, focar = false) {
  sel = i; if (i < 0) { quadro.hidden = true; desenharLista(); return; }
  const c = camadasDe(p)[i], caixa = $('#elemento'); if (!c) return selecionar(-1);
  $('#lista-elementos').hidden = true; caixa.hidden = false;
  const mudar = (motivo, fn) => { marcar(motivo + i); fn(); aplicar(); };
  const partes = [el('button', { className: 'botao mini', textContent: 'Ver todos os elementos', onclick: () => selecionar(-1) })];
  if (c.tipo === 'texto') { const t = el('textarea', { rows: 3, value: c.texto, maxLength: 600, 'aria-label': 'Texto' }); t.oninput = () => mudar('texto', () => { c.texto = t.value; }); partes.push(t); if (focar) setTimeout(() => t.focus(), 0); }
  if (c.tipo === 'lista') {
    const itens = el('div', { className: 'elementos' });
    const montar = () => itens.replaceChildren(...c.itens.map((it, n) => {
      const campo = (k, nome, cls = '') => { const x = el('input', { type: 'text', value: it[k], placeholder: nome, className: cls, 'aria-label': `${nome} do item ${n + 1}` }); x.oninput = () => mudar(k + n, () => { it[k] = x.value; }); return x; };
      return el('div', { className: 'item' }, campo('nome', 'Nome'), campo('preco', 'Preço'), campo('descricao', 'Descrição', 'desc'), el('button', { textContent: 'Tirar', 'aria-label': `Tirar item ${n + 1}`, onclick: () => { mudar('tirar' + n, () => c.itens.splice(n, 1)); montar(); } }));
    }), el('button', { className: 'botao', textContent: 'Adicionar item', onclick: () => { mudar('mais', () => c.itens.push({ nome: 'Novo item', preco: c.itens[0]?.preco ? 'R$ 0' : '', descricao: '' })); montar(); } }));
    montar(); partes.push(itens);
  }
  if (c.tipo === 'foto') {
    partes.push(el('button', { className: 'botao forte', textContent: 'Trocar imagem', onclick: () => { alvo = c; pedirFoto(img => receberFoto(img)); } }),
      el('button', { className: 'botao', textContent: 'Tirar o fundo', onclick: () => { alvo = c; tirarFundo(c.foto.img); } }));
    if (c.encaixe === 'conter' && !c.foto?.transparente) partes.push(el('p', { className: 'aviso', textContent: 'Esta imagem fica solta na peça. Tire o fundo dela para encaixar melhor.' }));
    const z = el('input', { type: 'range', min: 1, max: 3, step: 0.01, value: c.zoom || 1 }); z.oninput = () => mudar('zoom', () => { c.zoom = +z.value; prender(c); });
    partes.push(el('label', { className: 'regua' }, el('span', { textContent: 'Zoom' }), z), el('p', { className: 'ajuda', textContent: c.encaixe === 'conter' ? 'Arraste na peça para mudar de lugar.' : 'Arraste na peça para enquadrar.' }));
    const tira = el('div', { className: 'fotos' });
    for (const s of Object.keys(FOTOS_EXEMPLO).filter(s => /webp$/.test(s) === (c.encaixe === 'conter'))) { const q = el('button', { 'aria-label': 'Usar foto: ' + FOTOS_EXEMPLO[s], title: FOTOS_EXEMPLO[s], onclick: () => porImagem(c, s) }); q.style.backgroundImage = `url(${s})`; q.setAttribute('aria-pressed', c.src === s); tira.append(q); }
    partes.push(tira);
  }
  if (c.fonte) {
    const s = el('select', { id: 'letra' }, ...Object.keys(FONTES).map(f => el('option', { value: f, textContent: f, selected: f === c.fonte })));
    s.onchange = () => mudar('fonte', () => { c.fonte = s.value; }); partes.push(el('label', { className: 'campo', for: 'letra', textContent: 'Letra' }), s);
  }
  if (c.cor) {
    const cores = el('div', { className: 'cores', role: 'group', 'aria-label': 'Cor' });
    const pintar = v => { mudar('pinta', () => { c.cor = v; }); [...cores.querySelectorAll('button')].forEach(b => b.setAttribute('aria-pressed', b.dataset.cor === v)); };
    for (const q of p.cores) { const b = el('button', { title: q.nome, 'aria-label': q.nome, 'aria-pressed': c.cor === q.id, onclick: () => pintar(q.id) }); b.dataset.cor = q.id; b.style.setProperty('--c', q.cor); cores.append(b); }
    const livre = el('input', { type: 'color', value: /^#/.test(c.cor) ? c.cor.slice(0, 7) : '#ffffff', title: 'Outra cor', 'aria-label': 'Outra cor' }); livre.oninput = () => pintar(livre.value); cores.append(livre);
    partes.push(cores);
  }
  if (c.tipo === 'texto') { const g = el('div', { className: 'linha tres', role: 'group', 'aria-label': 'Alinhamento' }); for (const [v, n] of [['esquerda', 'Esquerda'], ['centro', 'Centro'], ['direita', 'Direita']]) { const b = el('button', { className: 'botao', textContent: n, 'aria-pressed': c.alinhar === v }); b.onclick = () => { mudar('alinha', () => { c.alinhar = v; }); [...g.children].forEach(q => q.setAttribute('aria-pressed', q === b)); }; g.append(b); } partes.push(g); }
  const b = (texto, fn) => el('button', { className: 'botao', textContent: texto, onclick: fn });
  partes.push(el('div', { className: 'linha quatro' },
    b('Menor', () => mudar('escala', () => escalar(c, 1 / 1.08))), b('Maior', () => mudar('escala', () => escalar(c, 1.08))),
    b('Copiar', () => { marcar('copia'); const { img, chave, foto, ...x } = c; camadasDe(p).splice(i + 1, 0, structuredClone({ ...x, x: x.x + 40, y: x.y + 40 })); aplicar().then(() => selecionar(i + 1)); }),
    b('Apagar', () => { marcar('apaga'); camadasDe(p).splice(i, 1); selecionar(-1); aplicar(); })));
  caixa.replaceChildren(...partes); posicionar();
}
function prender(c) { const q = posicaoFoto(c, { img: c.foto.img, zoom: c.zoom || 1, dx: c.dx || 0, dy: c.dy || 0 }); c.dx = q.dx; c.dy = q.dy; }
function escalar(c, k, canto = false) {
  k = Math.max(k, 24 / Math.max(c.w, 1)); if (!canto) { c.x -= c.w * (k - 1) / 2; c.y -= c.h * (k - 1) / 2; }
  c.w *= k; c.h *= k; if (c.max) { c.max = Math.min(700, c.max * k); c.min = Math.min(c.max, Math.max(8, c.min * k)); }
}

export function posicionar() {
  const c = p && camadasDe(p)[sel]; quadro.hidden = !c; if (!c) return;
  const a = peca.getBoundingClientRect(), b = peca.parentElement.getBoundingClientRect(), k = a.width / forma().largura;
  Object.assign(quadro.style, { left: a.left - b.left + c.x * k + 'px', top: a.top - b.top + c.y * k + 'px', width: c.w * k + 'px', height: c.h * k + 'px', transform: c.giro ? `rotate(${c.giro}deg)` : '' });
}
const ponto = e => { const a = peca.getBoundingClientRect(), k = forma().largura / a.width; return { x: (e.clientX - a.left) * k, y: (e.clientY - a.top) * k }; };
export function achar(e) {
  const q = ponto(e), cs = camadasDe(p), f = forma();
  for (let i = cs.length - 1; i >= 0; i--) { const c = cs[i]; if (editavel(c, f) && q.x >= c.x - 8 && q.x <= c.x + c.w + 8 && q.y >= c.y - 8 && q.y <= c.y + c.h + 8) return i; }
  return -1;
}
// true quando o gesto começou em cima do elemento já selecionado
export const pegou = e => { const c = p && camadasDe(p)[sel]; if (!c) return false; const q = ponto(e); return q.x >= c.x && q.x <= c.x + c.w && q.y >= c.y && q.y <= c.y + c.h; };
export function mover(dx, dy) { const c = camadasDe(p)[sel]; if (!c) return false; marcar('move' + sel); if (c.tipo === 'foto' && c.encaixe !== 'conter') { c.dx = (c.dx || 0) + dx / c.w; c.dy = (c.dy || 0) + dy / c.h; prender(c); } else { c.x += dx; c.y += dy; } aoMudar(p); posicionar(); return true; }
export function tocar(e) { if (!p) return; const i = achar(e); if (i === sel && i < 0) return; if (i >= 0) mostrarPainel(); selecionar(i, i >= 0 && matchMedia('(pointer:fine)').matches); }
export function tecla(e) {
  if (sel < 0) return false;
  const m = { ArrowLeft: [-8, 0], ArrowRight: [8, 0], ArrowUp: [0, -8], ArrowDown: [0, 8] }[e.key];
  if (m) { mover(...m); return true; }
  if (e.key === 'Escape') { selecionar(-1); return true; }
  if (e.key === 'Delete' || e.key === 'Backspace') { marcar('apaga'); camadasDe(p).splice(sel, 1); selecionar(-1); aplicar(); return true; }
  return false;
}
let puxando = null;
alca.addEventListener('pointerdown', e => { e.preventDefault(); alca.setPointerCapture(e.pointerId); const c = camadasDe(p)[sel]; marcar('puxa' + sel + Date.now()); puxando = { c, x: ponto(e).x, w: c.w }; });
alca.addEventListener('pointermove', e => { if (!puxando) return; const { c, x, w } = puxando; escalar(c, Math.max(30, w + ponto(e).x - x) / c.w, true); aoMudar(p); posicionar(); });
for (const t of ['pointerup', 'pointercancel']) alca.addEventListener(t, () => { if (puxando) { puxando = null; aplicar(); } });

export function iniciarEditor(o) { aoMudar = o.aoMudar; mostrarPainel = o.mostrarPainel; tirarFundo = o.tirarFundo; }
