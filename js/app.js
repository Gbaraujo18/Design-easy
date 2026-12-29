import './temas.js';
import { FILTROS, aplicarFiltro, novoCanvas } from './filtros.js';
import { TEXTURAS, aplicarTextura } from './texturas.js';
import { carregarImagem, prepararPreset, desenhar, posicaoFoto } from './desenho.js';
import * as editor from './editor.js';
import { iniciarGeracao, guardar } from './modelos.js';
import { iniciarRecorte, recortar } from './recorte.js';
import { $, recado, salvar, reduzir, opaca, pedirFoto, receber } from './util.js';

const FOTOS = ['fotos/barista.jpg', 'fotos/croissant.jpg', 'fotos/graos-de-cafe.jpg', 'fotos/montanha.jpg', 'fotos/viagem.jpg', 'fotos/mesa-amarela.jpg', 'fotos/telefone.webp'];
const peca = $('#peca'), campo = $('#titulo'), criar = $('#criar');
const presets = new Map();
// titulo/foto ficam null enquanto a pessoa não mexeu: cada modelo mostra o próprio exemplo
const e = { preset: null, formato: 'post', titulo: null, foto: null, filtro: 'original', forcaFiltro: 1, textura: 'nenhuma', forcaTextura: 0.6 };
let nFoto = 0;

const prontas = new Map();
async function fotoExemplo(src) {
  if (!prontas.has(src)) prontas.set(src, carregarImagem(src).then(i => { const c = reduzir(i, 1900); return { id: src, src, img: c, transparente: !opaca(c), zoom: 1, dx: 0, dy: 0 }; }));
  return prontas.get(src);
}
const revisao = new WeakMap(); // modelos livres: quantas vezes mudaram
const estado = p => ({ ...e, titulo: e.titulo ?? p.titulo, foto: p.livre ? null : e.foto ?? p.fotoPronta });
const forma = p => p.formatos[e.formato] || Object.values(p.formatos)[0];
const caixaFoto = () => forma(e.preset).camadas.find(c => c.tipo === 'foto');

let pedido;
const atualizar = (miniaturas = true) => { if (!pedido) pedido = requestAnimationFrame(() => { pedido = 0; pintar(); }); if (miniaturas) agendarMiniaturas(); };
function pintar() {
  const s = estado(e.preset), f = forma(e.preset);
  const cabe = desenhar(peca, e.preset, e.formato, s, { guardar: true });
  peca.style.setProperty('--prop', f.largura / f.altura);
  if (e.preset.livre) { editor.posicionar(); requestAnimationFrame(editor.posicionar); }
  peca.setAttribute('aria-label', e.preset.livre ? `Peça ${e.preset.nome}. Toque em um texto ou desenho para editar.` : `Peça no modelo ${e.preset.nome} com o título: ${s.titulo || 'sem título'}. Use as setas para mover a foto.`);
  $('#aviso-titulo').hidden = cabe;
  if (s.foto) { $('#aviso-recorte').hidden = !(caixaFoto()?.pedeRecorte && !s.foto.transparente); $('#zoom').value = s.foto.zoom; }
}

// ---- miniaturas: já mostram o título e a foto da pessoa ----
let tMini;
function agendarMiniaturas() { clearTimeout(tMini); tMini = setTimeout(miniaturas, 220); }
function visivel(el) { return el.offsetParent !== null; }
function miniaturas() {
  if (visivel($('#modelos'))) for (const p of presets.values()) {
    const f = forma(p), s = estado(p), chave = p.livre ? [revisao.get(p) || 0, e.filtro].join() : [s.titulo, s.foto.id, s.foto.zoom, s.foto.dx, s.foto.dy, e.filtro, e.formato].join();
    if (p.chaveMini === chave || !visivel(p.mini)) continue; // só redesenha o que mudou e está à vista
    p.chaveMini = chave;
    desenhar(p.mini, p, e.formato, { ...estado(p), textura: 'nenhuma' }, { escala: 220 / f.largura });
  }
  if (visivel($('#filtros'))) {
    const img = (estado(e.preset).foto || forma(e.preset).camadas.find(c => c.tipo === 'foto').foto).img, l = 150, s = Math.max(l / img.width, l / img.height), peq = novoCanvas(l, l), x = peq.getContext('2d');
    x.fillStyle = '#e9f1ee'; x.fillRect(0, 0, l, l); x.drawImage(img, (l - img.width * s) / 2, (l - img.height * s) / 2, img.width * s, img.height * s);
    for (const f of FILTROS) { f.mini.width = f.mini.height = l; f.mini.getContext('2d', { willReadFrequently: true }).drawImage(peq, 0, 0); aplicarFiltro(f.mini, f.id, 1, 0.45); }
  }
}
function miniaturasTextura() { // amostra fixa, feita uma vez
  if (TEXTURAS[0].feita) return; TEXTURAS[0].feita = true;
  let i = 0; const uma = () => {
    const t = TEXTURAS[i++]; if (!t) return;
    t.mini.width = t.mini.height = 200; const x = t.mini.getContext('2d');
    x.fillStyle = '#4d6f86'; x.fillRect(0, 0, 200, 200); x.fillStyle = '#17344a'; x.beginPath(); x.arc(150, 170, 110, 0, 7); x.fill();
    const c = novoCanvas(400, 400), y = c.getContext('2d'); y.drawImage(t.mini, 0, 0, 400, 400); aplicarTextura(y, t.id, 1, 400, 400); x.drawImage(c, 0, 0, 200, 200);
    setTimeout(uma, 0);
  }; uma();
}

// ---- modelo e formato ----
function escolherPreset(p) {
  e.preset = p;
  for (const q of presets.values()) q.botao.setAttribute('aria-pressed', q === p);
  if (!p.formatos[e.formato]) e.formato = Object.keys(p.formatos)[0];
  if (e.titulo === null) campo.value = p.titulo;
  painelDoModelo(p);
  marcarFoto(); montarFormatos(); atualizar();
}
function painelDoModelo(p) {
  const livre = !!p.livre, temFoto = Object.values(p.formatos).some(f => f.camadas.some(c => c.tipo === 'foto'));
  editor.abrir(livre ? p : null);
  $('#so-titulo').hidden = livre; for (const id of ['#elementos', '#paleta', '#aba-cores']) $(id).hidden = !livre;
  $('#pedir').hidden = !(livre && comClaude); $('#este-modelo').hidden = !(livre && window.claude);
  $('#apagar-modelo').hidden = !!p.base;
  $('#nome-aba').textContent = livre ? 'Editar' : 'Título';
  for (const [n, some] of [['foto', livre || !temFoto], ['filtro', !temFoto]]) { $(`.controles [data-painel=${n}]`).hidden = some; $(`[data-ir=${n}]`).hidden = some; }
  $('#dica').textContent = livre ? 'Toque em algo para editar' : 'Arraste a foto para enquadrar';
  if ((!livre && criar.dataset.aba === 'cores') || ((livre || !temFoto) && criar.dataset.aba === 'foto') || (!temFoto && criar.dataset.aba === 'filtro')) irPara('titulo');
}
function montarFormatos() {
  const fs = Object.entries(e.preset.formatos), g = $('#formatos'); g.hidden = fs.length < 2;
  g.replaceChildren(...fs.map(([id, f]) => { const b = document.createElement('button'); b.textContent = f.nome; b.setAttribute('aria-pressed', id === e.formato); b.onclick = () => { e.formato = id; montarFormatos(); atualizar(); }; return b; }));
}

// ---- foto ----
function usarFoto(foto) { e.foto = { ...foto, zoom: 1, dx: 0, dy: 0 }; marcarFoto(); atualizar(); }
function fotoDaPessoa(img, transparente = !opaca(img)) {
  if (e.preset.livre) return editor.receberFoto(img, transparente); usarFoto({ id: `pessoa-${++nFoto}`, img, transparente }); }
function marcarFoto() { const src = estado(e.preset).foto?.src; document.querySelectorAll('#fotos button').forEach(b => b.setAttribute('aria-pressed', b.dataset.src === src)); }
function mexer(fn) {
  if (e.preset.livre || !caixaFoto()) return;
  const atual = estado(e.preset).foto, nova = { ...atual }; fn(nova);
  nova.zoom = Math.min(3, Math.max(1, nova.zoom));
  const p = posicaoFoto(caixaFoto(), nova); nova.dx = p.dx; nova.dy = p.dy; // não acumula arrasto além da borda
  e.foto = nova; atualizar();
}
const dedos = new Map(); let toque = null;
peca.addEventListener('pointerdown', v => {
  if (v.button) return;
  peca.setPointerCapture(v.pointerId); dedos.set(v.pointerId, v); peca.classList.add('arrastando');
  if (dedos.size === 1) toque = { x: v.clientX, y: v.clientY, andou: false, elemento: e.preset.livre && editor.pegou(v) };
});
peca.addEventListener('pointermove', v => {
  const antes = dedos.get(v.pointerId); if (!antes) return;
  const c = caixaFoto(), f = forma(e.preset), k = f.largura / peca.clientWidth;
  if (toque && Math.hypot(v.clientX - toque.x, v.clientY - toque.y) > 6) toque.andou = true;
  if (toque?.elemento) { if (toque.andou) editor.mover((v.clientX - antes.clientX) * k, (v.clientY - antes.clientY) * k); }
  else if (dedos.size === 2) {
    const outro = [...dedos.values()].find(d => d.pointerId !== v.pointerId), d = a => Math.hypot(a.clientX - outro.clientX, a.clientY - outro.clientY);
    mexer(n => { n.zoom *= d(v) / (d(antes) || 1); });
  } else if (toque?.andou && c) mexer(n => { n.dx += (v.clientX - antes.clientX) * k / c.w; n.dy += (v.clientY - antes.clientY) * k / c.h; });
  dedos.set(v.pointerId, v);
});
for (const t of ['pointerup', 'pointercancel']) peca.addEventListener(t, v => {
  dedos.delete(v.pointerId); if (dedos.size) return;
  peca.classList.remove('arrastando');
  if (e.preset.livre) { if (t === 'pointerup' && toque && !toque.andou) editor.tocar(v); }
  else if (t === 'pointerup' && toque && !toque.andou) { // toque simples no título: editar
    const b = peca.getBoundingClientRect(), k = e.preset.formatos[e.formato].largura / b.width, x = (v.clientX - b.left) * k, y = (v.clientY - b.top) * k;
    const c = e.preset.formatos[e.formato].camadas.find(q => q.tipo === 'titulo');
    if (x > c.x && x < c.x + c.w && y > c.y && y < c.y + c.h) { irPara('titulo'); campo.focus(); }
  }
  toque = null;
});
peca.addEventListener('wheel', v => { if (e.preset.livre) return; v.preventDefault(); mexer(n => { n.zoom *= Math.exp(-v.deltaY / 600); }); }, { passive: false });
peca.addEventListener('keydown', v => { if (e.preset.livre && editor.tecla(v)) return v.preventDefault(); const m = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[v.key]; if (m) { v.preventDefault(); mexer(n => { n.dx += m[0] * 0.02; n.dy += m[1] * 0.02; }); } });

// ---- navegação ----
function irPara(aba) {
  criar.dataset.aba = aba;
  document.querySelectorAll('[data-ir]').forEach(b => b.setAttribute('aria-pressed', b.dataset.ir === aba));
  $('.criar .controles').scrollTop = matchMedia('(max-width:860px)').matches ? 0 : $('.criar .controles').scrollTop;
  if (visivel($('#texturas'))) miniaturasTextura();
  miniaturas();
}
function modo(m) {
  for (const id of ['criar', 'recortar']) { $('#' + id).hidden = id !== m; $('#aba-' + id).setAttribute('aria-selected', id === m); }
  $('#baixar').style.visibility = m === 'criar' ? '' : 'hidden';
  if (m === 'criar') atualizar();
}

// ---- baixar ----
function arquivo(tipo) {
  const s = estado(e.preset), c = novoCanvas(1, 1); desenhar(c, e.preset, e.formato, s);
  const nome = ((e.preset.livre ? e.preset.nome : s.titulo) || 'peca').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 50).replace(/^-|-$/g, '') || 'peca';
  return new Promise(ok => c.toBlob(b => ok({ b, nome: `${nome}${e.preset.livre ? '' : '-' + e.formato}.${tipo}` }), tipo === 'jpg' ? 'image/jpeg' : 'image/png', 0.92));
}
document.querySelectorAll('[data-baixar]').forEach(b => b.onclick = async () => {
  $('#janela-baixar').close();
  if (b.dataset.baixar !== 'enviar') { const a = await arquivo(b.dataset.baixar); return salvar(a.b, a.nome); }
  const a = await arquivo('png');
  try { await navigator.share({ files: [new File([a.b], a.nome, { type: 'image/png' })] }); } catch (x) { if (x.name !== 'AbortError') salvar(a.b, a.nome); }
});

function montarGrade(alvo, itens, chave, regua) {
  for (const t of itens) {
    const b = document.createElement('button'); t.mini = novoCanvas(1, 1); b.append(t.mini, t.nome); b.setAttribute('aria-pressed', e[chave] === t.id);
    b.onclick = () => { e[chave] = t.id; $(alvo).querySelectorAll('button').forEach(q => q.setAttribute('aria-pressed', q === b)); $(regua).disabled = t === itens[0]; atualizar(chave === 'filtro'); };
    $(alvo).append(b);
  }
}

// ---- categorias ----
let categoria = 'Todos';
function secao(nome) {
  let s = [...$('#modelos').children].find(q => q.dataset.categoria === nome);
  if (!s) {
    s = document.createElement('section'); s.dataset.categoria = nome;
    const h = document.createElement('h3'), l = document.createElement('div'); h.textContent = nome; l.className = 'lista-modelos'; s.append(h, l);
    $('#modelos')[nome === 'Meus modelos' ? 'prepend' : 'append'](s); montarCategorias();
  }
  return s.lastElementChild;
}
function montarCategorias() {
  const nomes = [...$('#modelos').children].map(s => s.dataset.categoria); if (!nomes.includes(categoria)) categoria = 'Todos';
  $('#categorias').replaceChildren(...['Todos', ...nomes].map(n => { const b = document.createElement('button'); b.textContent = n; b.setAttribute('aria-pressed', n === categoria); b.onclick = () => { categoria = n; montarCategorias(); miniaturas(); }; return b; }));
  for (const s of $('#modelos').children) s.hidden = categoria !== 'Todos' && s.dataset.categoria !== categoria;
}
function incluir(p, noInicio = false) {
  const velho = presets.get(p.id), b = document.createElement('button'); p.mini = novoCanvas(1, 1); p.botao = b; b.append(p.mini, p.nome); b.setAttribute('aria-pressed', false); b.onclick = () => escolherPreset(p);
  presets.set(p.id, p); p.categoria ??= velho?.categoria || (noInicio ? 'Meus modelos' : 'Outros');
  if (velho) velho.botao.replaceWith(b); else secao(p.categoria).append(b);
  if (velho && velho === e.preset) escolherPreset(p); else agendarMiniaturas();
}
function retirar(p) { const casa = p.botao.parentElement; p.botao.remove(); if (!casa.children.length) { casa.parentElement.remove(); montarCategorias(); } presets.delete(p.id); if (e.preset === p) escolherPreset(presets.values().next().value); }
let comClaude = false;

async function iniciar() {
  const r = await fetch('presets/index.json'); if (!r.ok) throw new Error('presets/index.json');
  const lista = await r.json();
  document.title = $('#nome').textContent = lista.nomeDaFerramenta || 'Molde';
  // um preset com erro não derruba os outros
  const pedidos = lista.presets.flatMap(q => typeof q === 'string' ? [[q, 'Outros']] : q.itens.map(id => [id, q.categoria]));
  const res = await Promise.allSettled(pedidos.map(async ([id, cat]) => { const p = await prepararPreset(id); p.categoria = cat; if (!p.livre) p.fotoPronta = await fotoExemplo(p.foto); return p; }));
  for (const x of res) {
    if (x.status === 'rejected') { console.error('Preset com problema:', x.reason); continue; }
    incluir(x.value);
  }
  if (!presets.size) throw new Error('nenhum preset');

  for (const src of FOTOS) { const b = document.createElement('button'); b.dataset.src = src; b.style.backgroundImage = `url(${src})`; b.setAttribute('aria-label', 'Usar foto de exemplo: ' + src.replace(/^fotos\/|\.\w+$/g, '').replace(/-/g, ' ')); b.onclick = async () => usarFoto(await fotoExemplo(src)); $('#fotos').append(b); }
  montarGrade('#filtros', FILTROS, 'filtro', '#forca-filtro');
  montarGrade('#texturas', TEXTURAS, 'textura', '#forca-textura');

  campo.oninput = () => { e.titulo = campo.value; atualizar(); };
  campo.onfocus = () => { if (e.titulo === null) campo.select(); };
  $('#zoom').oninput = v => mexer(n => { n.zoom = +v.target.value; });
  $('#forca-filtro').oninput = v => { e.forcaFiltro = +v.target.value; atualizar(false); };
  $('#forca-textura').oninput = v => { e.forcaTextura = +v.target.value; atualizar(false); };
  $('#trocar').onclick = () => pedirFoto(img => fotoDaPessoa(img));
  $('#tirar').onclick = () => { modo('recortar'); recortar(estado(e.preset).foto.img, 'foto'); };
  $('#baixar').onclick = () => $('#janela-baixar').showModal();
  $('#aba-criar').onclick = () => modo('criar'); $('#aba-recortar').onclick = () => modo('recortar');
  document.querySelectorAll('[data-ir]').forEach(b => b.onclick = () => irPara(b.dataset.ir));
  try { $('#op-enviar').hidden = !(matchMedia('(pointer:coarse)').matches && navigator.canShare?.({ files: [new File(['a'], 'a.png', { type: 'image/png' })] })); } catch { /* sem compartilhar */ }

  iniciarRecorte({
    exemplos: ['fotos/retrato.jpg', 'fotos/barista.jpg', 'fotos/croissant.jpg'].map(s => [s, () => carregarImagem(s)]),
    usar(img, transparente) { fotoDaPessoa(img, transparente); modo('criar'); irPara(e.preset.livre ? 'titulo' : 'foto'); recado('Foto sem fundo aplicada na peça.'); },
  });

  editor.iniciarEditor({ aoMudar(p) { revisao.set(p, (revisao.get(p) || 0) + 1); atualizar(); guardar(p); }, tirarFundo(img) { modo('recortar'); recortar(img, 'foto'); }, mostrarPainel: () => irPara('titulo') });
  iniciarGeracao({
    incluir, retirar, escolher: escolherPreset, atual: () => e.preset, existe: id => presets.has(id), exemplo: fotoExemplo,
    mostrar(p) { e.preset = p; e.formato = 'unico'; editor.abrir(null); montarFormatos(); atualizar(false); },
    pronto(tem) { comClaude = tem; $('#novo-modelo').hidden = !tem; painelDoModelo(e.preset); },
  });

  // arrastar e colar foto
  const recebida = arq => $('#janela-criar').open ? dispatchEvent(new CustomEvent('referencia', { detail: arq })) : receber(arq, (img, nome) => $('#criar').hidden ? recortar(img, nome) : fotoDaPessoa(img));
  const temArquivo = v => [...(v.dataTransfer?.types || [])].includes('Files');
  addEventListener('dragover', v => { if (temArquivo(v)) { v.preventDefault(); $('#solte').hidden = false; } });
  addEventListener('dragleave', v => { if (!v.relatedTarget) $('#solte').hidden = true; });
  addEventListener('drop', v => { if (temArquivo(v)) { v.preventDefault(); $('#solte').hidden = true; recebida(v.dataTransfer.files[0]); } });
  addEventListener('paste', v => { const a = [...(v.clipboardData?.files || [])].find(f => f.type.startsWith('image/')); if (a) { v.preventDefault(); recebida(a); } });
  let largo; addEventListener('resize', () => { clearTimeout(largo); largo = setTimeout(() => irPara(criar.dataset.aba), 200); });

  // ?preset=id abre direto em um modelo
  escolherPreset(presets.get(new URLSearchParams(location.search).get('preset')) || presets.values().next().value);
  irPara('modelo');
}
if (location.protocol !== 'file:') iniciar().catch(x => { console.error(x); recado('Não deu para carregar os modelos. Atualize a página.'); });
