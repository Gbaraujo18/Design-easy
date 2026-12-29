// Janela "Criar um modelo", pedidos de mudança e salvamento.
import { $, recado, salvar, reduzir, pedirFoto, receber } from './util.js';
import { normalizar, prepararLivre, serializar } from './livre.js';
import * as gerador from './gerador.js';
import * as ia from './ia.js';
import * as editor from './editor.js';

let app, db = null, referencia = null, miniRef = '', controle = null;
const gravacoes = new Map(); // por modelo: { tempo, gravando, de novo }

export function guardar(p) {
  if (!db || !p.livre || !p.id) return;
  const g = gravacoes.get(p.id) || {}; gravacoes.set(p.id, g); clearTimeout(g.tempo);
  g.tempo = setTimeout(async () => {
    if (g.gravando) { g.deNovo = true; return; }
    g.gravando = true;
    try { await db.doc('modelos/' + p.id).set({ nome: p.nome, criado: p.criado || 0, modelo: JSON.stringify(serializar(p)) }); }
    catch (e) { console.warn(e); if (!g.avisou) { g.avisou = true; recado(e.code === 'quota_exceeded' ? 'O espaço para modelos acabou. Apague alguns para salvar novos.' : 'Não consegui salvar este modelo. Baixe-o para não perder.'); } }
    g.gravando = false; if (g.deNovo) { g.deNovo = false; guardar(p); }
  }, 1200);
}
// Fora do Claude, os modelos ficam guardados no navegador da pessoa.
const LOCAL = 'molde-modelos', lerLocal = () => { try { return JSON.parse(localStorage.getItem(LOCAL)) || {}; } catch { return {}; } };
const escrever = o => { try { localStorage.setItem(LOCAL, JSON.stringify(o)); } catch { throw { code: 'quota_exceeded' }; } };
const noNavegador = {
  doc: c => ({ async set(d) { const o = lerLocal(); o[c.split('/')[1]] = d; escrever(o); }, async delete() { const o = lerLocal(); delete o[c.split('/')[1]]; escrever(o); } }),
  collection: () => ({ get: async () => ({ docs: Object.entries(lerLocal()).map(([id, d]) => ({ id, data: () => d })) }) }),
};
async function carregar() {
  if (!window.claude?.use) db = noNavegador;
  else try { db = await window.claude?.use?.('db') ?? null; } catch { db = null; }
  if (!db) return;
  try {
    const s = await db.collection('modelos').get();
    for (const d of [...s.docs].sort((a, b) => (a.data().criado || 0) - (b.data().criado || 0))) {
      if (gravacoes.has(d.id)) continue; // já mexido nesta visita
      try { const p = normalizar(JSON.parse(d.data().modelo)); Object.assign(p, { id: d.id, criado: d.data().criado || 0 }); if (d.id[0] === 'm' && /\d/.test(d.id)) p.categoria = 'Meus modelos'; await prepararLivre(p); app.incluir(p, true); }
      catch (e) { console.warn('Modelo salvo com problema:', d.id, e); }
    }
  } catch (e) { console.warn(e); recado('Não consegui carregar seus modelos salvos. Recarregue a página para tentar de novo.'); }
}

function esperando(texto) { $('#criando').hidden = !texto; $('#criando-texto').textContent = texto || ''; $('#novo-modelo').disabled = $('#mudar').disabled = !!texto; }
function usarReferencia(img) {
  const c = reduzir(img, 1600); // fundo branco: recortes transparentes viram preto em JPG
  const x = c.getContext('2d'); x.globalCompositeOperation = 'destination-over'; x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
  c.toBlob(b => { referencia = b; URL.revokeObjectURL(miniRef); miniRef = URL.createObjectURL(b); $('#ref-img').src = miniRef; $('#ref-img').hidden = false; $('#ref-texto').hidden = true; $('#erro-criar').hidden = true; }, 'image/jpeg', 0.9);
}

async function gerar() {
  const pedido = $('#pedido').value.trim(), erro = $('#erro-criar');
  if (!referencia && pedido.length < 8) { erro.textContent = 'Envie uma referência ou descreva o modelo que você quer.'; erro.hidden = false; return; }
  const falta = ia.confirmarEscolha(); if (falta) { erro.textContent = falta; erro.hidden = false; return; }
  erro.hidden = true; $('#janela-criar').close(); controle = new AbortController();
  const antes = app.atual(); let desenhando = false;
  esperando(ia.usaCopia() ? 'Esperando a resposta da IA' : referencia ? 'Analisando a referência. Isso leva de 1 a 3 minutos.' : 'Planejando o modelo. Isso leva de 1 a 3 minutos.');
  try {
    const { p, parcial } = await gerador.criar({ imagem: referencia, pedido, formato: $('#formato-novo').value, usarTextos: $('#usar-textos').checked, sinal: controle.signal,
      aoAvancar(p) { if (!controle || controle.signal.aborted) return; const n = p.formatos.unico.camadas.length; if (!desenhando && app.atual() !== antes) return; desenhando = true; if (app.atual() === p || app.atual() === antes) app.mostrar(p); esperando(`Desenhando ${p.nome}: ${n} ${n === 1 ? 'elemento' : 'elementos'}`); } });
    controle = null;
    p.criado = Date.now(); p.id = 'm' + p.criado.toString(36); app.incluir(p, true); app.escolher(p); guardar(p);
    recado(parcial ? 'O modelo saiu incompleto, mas dá para editar. Ou crie de novo.' : 'Modelo pronto. Toque em qualquer parte para editar.');
    $('#pedido').value = '';
  } catch (e) {
    controle = null; console.warn(e); if (desenhando) app.escolher(antes);
    if (e.code === 'cancelled') recado('Criação interrompida.');
    else { erro.textContent = gerador.explicar(e); erro.hidden = false; $('#janela-criar').showModal(); }
  }
  esperando('');
}
async function mudar() {
  const pedido = $('#pedido-mudanca').value.trim(), p = app.atual(); if (pedido.length < 3) return recado('Escreva o que você quer mudar.');
  controle = new AbortController(); esperando(ia.usaCopia() ? 'Esperando a resposta da IA' : 'Aplicando a mudança. Pode levar um minuto ou dois.');
  const foto = serializar(p);
  try {
    const n = await gerador.mudar(p, pedido, controle.signal, q => esperando(`Aplicando a mudança: ${q} de cerca de ${foto.formatos.unico.camadas.length} elementos`));
    if (app.atual() !== p) recado('Você trocou de modelo, então a mudança não foi aplicada.');
    else { await editor.trocarConteudo(n); $('#pedido-mudanca').value = ''; recado('Mudança aplicada. Se não gostar, use Desfazer.'); }
  } catch (e) { console.warn(e); recado(gerador.explicar(e)); }
  controle = null; esperando('');
}

export async function iniciarGeracao(o) {
  app = o;
  $('#novo-modelo').onclick = () => { $('#ref').hidden = !ia.aceitaImagem(); ia.prepararEscolha(); $('#janela-criar').showModal(); };
  $('#cancelar-criar').onclick = () => $('#janela-criar').close();
  $('#ref').onclick = () => pedirFoto(usarReferencia);
  addEventListener('referencia', v => receber(v.detail, usarReferencia));
  $('#gerar').onclick = gerar; $('#mudar').onclick = mudar; $('#parar').onclick = () => controle?.abort();
  $('#exportar').onclick = () => { const p = app.atual(); salvar(new Blob([JSON.stringify(serializar(p), null, 1)], { type: 'application/json' }), 'preset.json'); };
  let certeza = 0;
  $('#apagar-modelo').onclick = async () => {
    const p = app.atual(), b = $('#apagar-modelo');
    if (certeza !== p) { certeza = p; b.textContent = 'Apagar mesmo?'; setTimeout(() => { certeza = 0; b.textContent = 'Apagar modelo'; }, 4000); return; }
    clearTimeout(gravacoes.get(p.id)?.tempo); try { await db?.doc('modelos/' + p.id).delete(); app.retirar(p); recado('Modelo apagado.'); } catch (e) { console.warn(e); recado('Não consegui apagar. Tente de novo.'); }
  };
  carregar(); await ia.pronto; app.pronto();
}
