// De onde vem a resposta da IA. Três caminhos:
//   claude: a conta da pessoa, quando a página está aberta dentro do Claude
//   chave:  a API da Anthropic, com a chave que a própria pessoa digita (nunca coloque uma chave neste código)
//   copiar: a pessoa leva o pedido para qualquer chat de IA e cola a resposta aqui
import { $, recado } from './util.js';
const MODELO = 'claude-opus-5-6';
let sample = null, limites = null, chave = '', caminho = 'copiar';
const ler = k => { try { return localStorage.getItem(k) || ''; } catch { return ''; } };
const gravar = (k, v) => { try { v ? localStorage.setItem(k, v) : localStorage.removeItem(k); } catch { /* sem memória: vale só nesta visita */ } };

export const pronto = (async () => {
  try { sample = await window.claude?.use?.('sample') ?? null; limites = await sample?.limits?.().catch(() => null); } catch { sample = null; }
  if (sample) caminho = 'claude'; else { chave = ler('chave-ia'); if (chave) caminho = 'chave'; }
  return !!sample;
})();
export const aceitaImagem = () => caminho !== 'claude' || !!limites?.images;
export const usaCopia = () => caminho === 'copiar';

export function prepararEscolha() {
  $('#caminhos').hidden = caminho === 'claude'; if (caminho === 'claude') return;
  for (const r of document.querySelectorAll('[name=caminho]')) r.checked = r.value === caminho;
  $('#chave').value = chave; $('#lembrar-chave').checked = !!ler('chave-ia'); $('#caixa-chave').hidden = caminho !== 'chave';
}
document.querySelectorAll('[name=caminho]').forEach(r => { r.onchange = () => { $('#caixa-chave').hidden = r.value !== 'chave'; }; });
export function confirmarEscolha() { // devolve um aviso, ou nada se está tudo certo
  if (caminho === 'claude') return '';
  const novo = document.querySelector('[name=caminho]:checked')?.value || 'copiar', c = $('#chave').value.trim();
  if (novo === 'chave' && !/^sk-ant-\S{20,}$/.test(c)) return 'Esta chave não parece certa. Ela começa com sk-ant- e é criada em platform.claude.com.';
  caminho = novo; if (novo === 'chave') { chave = c; gravar('chave-ia', $('#lembrar-chave').checked ? c : ''); }
  return '';
}

export function perguntar(prompt, { imagem, sinal, onText, conferir }) {
  if (caminho === 'claude') return sample(prompt, { ...(imagem ? { images: imagem } : {}), modelTier: 'complex', cache: false, signal: sinal, onText: ({ text }) => onText(text) });
  return caminho === 'chave' ? pelaApi(prompt, { imagem, sinal, onText }) : porCopia(prompt, { imagem, sinal, onText, conferir });
}

const base64 = b => new Promise((ok, erro) => { const l = new FileReader(); l.onload = () => ok(l.result.split(',')[1]); l.onerror = erro; l.readAsDataURL(b); });
async function pelaApi(prompt, { imagem, sinal, onText }) {
  let texto = '';
  try {
    const content = [...(imagem ? [{ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: await base64(imagem) } }] : []), { type: 'text', text: prompt }];
    const r = await fetch('https://api.anthropic.com/v1/messages', { method: 'POST', signal: sinal,
      headers: { 'content-type': 'application/json', 'x-api-key': chave, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' },
      body: JSON.stringify({ model: MODELO, max_tokens: 48000, stream: true, messages: [{ role: 'user', content }] }) });
    if (!r.ok) { const d = await r.json().catch(() => null), m = d?.error?.message || ''; throw { code: r.status === 401 || r.status === 403 ? 'chave' : /credit|billing/i.test(m) ? 'credito' : r.status === 429 ? 'rate_limited' : r.status === 400 || r.status === 404 ? 'api' : 'upstream_error', message: m }; }
    const leitor = r.body.getReader(), dec = new TextDecoder(); let resto = '', motivo = null;
    for (;;) {
      const { done, value } = await leitor.read(); if (done) break;
      const linhas = (resto + dec.decode(value, { stream: true })).split('\n'); resto = linhas.pop();
      for (const l of linhas) {
        if (!l.startsWith('data:')) continue;
        const e = JSON.parse(l.slice(5));
        if (e.type === 'content_block_delta' && e.delta.type === 'text_delta') { texto += e.delta.text; onText(texto); }
        else if (e.type === 'message_delta') motivo = e.delta?.stop_reason || motivo;
        else if (e.type === 'error') throw { code: 'upstream_error', message: e.error?.message };
      }
    }
    if (motivo === 'refusal') throw { code: 'refused' };
    return { text: texto, truncated: motivo !== 'end_turn' };
  } catch (e) { throw sinal?.aborted ? { code: 'cancelled' } : e.code && typeof e.code === 'string' ? e : { code: 'upstream_error', message: String(e?.message || e) }; }
}

function porCopia(prompt, { imagem, sinal, onText, conferir }) {
  const j = $('#janela-copiar'), caixa = $('#resposta-ia'), erro = $('#erro-copiar');
  const texto = prompt.replace('sem cercas de código e sem comentários', 'tudo dentro de um único bloco de código e sem comentários');
  $('#passo-imagem').hidden = !imagem; $('#texto-pedido').value = texto; $('#texto-pedido').hidden = true; caixa.value = ''; erro.hidden = true; $('#copiar-pedido').textContent = 'Copiar pedido';
  return new Promise((ok, falha) => {
    let feito = false;
    const sair = () => { if (!feito) { feito = true; falha({ code: 'cancelled' }); } };
    j.onclose = sair; sinal?.addEventListener('abort', () => j.close());
    $('#copiar-pedido').onclick = async () => {
      try { await navigator.clipboard.writeText(texto); $('#copiar-pedido').textContent = 'Copiado'; }
      catch { const t = $('#texto-pedido'); t.hidden = false; t.focus(); t.select(); recado('Copie o texto que ficou selecionado.'); }
    };
    $('#cancelar-copia').onclick = () => j.close();
    $('#montar').onclick = () => {
      const t = caixa.value; if (!conferir(t)) { erro.textContent = t.trim() ? 'Não achei um modelo nesta resposta. Copie a resposta inteira da IA, desde a primeira linha com { até o fim.' : 'Cole aqui a resposta da IA.'; erro.hidden = false; return; }
      feito = true; j.close(); onText(t); ok({ text: t, truncated: false });
    };
    j.showModal();
  });
}
