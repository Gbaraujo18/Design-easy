// Aparência da interface. As cores ficam em css/estilo.css; os fundos, em /fundos.
import { $ } from './util.js';
const TEMAS = [['azul', 'Azul profundo', '#040b18'], ['vidro', 'Vidro e areia', '#efe5da'], ['crepusculo', 'Crepúsculo', '#1c2532'], ['nevoa', 'Névoa', '#e4e8e8'], ['tapete', 'Tapete de corte', '#0f2f27']];
const raiz = document.documentElement;
function aplicar(id) {
  const t = TEMAS.find(q => q[0] === id) || TEMAS[0]; raiz.dataset.tema = t[0];
  $('meta[name=theme-color]').content = t[2];
  document.querySelectorAll('#temas button').forEach(b => b.setAttribute('aria-pressed', b.dataset.id === t[0]));
}
for (const [id, nome] of TEMAS) {
  const b = document.createElement('button'), s = document.createElement('span'); b.dataset.id = id;
  s.style.background = id === 'tapete' ? 'repeating-linear-gradient(0deg,#4a8d7b 0 1px,#0000 1px 20px),repeating-linear-gradient(90deg,#4a8d7b 0 1px,#1c6351 1px 20px)' : `url(fundos/${id}-mini.webp) center/cover`;
  b.append(s, nome); b.onclick = () => { aplicar(id); try { localStorage.setItem('tema', id); } catch { /* sem memória: vale só agora */ } }; $('#temas').append(b);
}
aplicar(raiz.dataset.tema);
$('#tema').onclick = () => $('#janela-tema').showModal();
