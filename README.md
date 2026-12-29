# Molde

Editor de peças para quem não é designer. A pessoa escolhe um modelo, escreve o título, troca a foto e baixa a imagem pronta. Também tira o fundo de fotos e entrega em PNG.

Funciona em qualquer navegador atual, no computador e no celular. Não tem login, servidor nem mensalidade, e as fotos não saem do aparelho da pessoa.

## Publicar no GitHub Pages

1. Descompacte o ZIP. O GitHub não abre ZIP sozinho.
2. No GitHub, crie um repositório novo (**New repository**), deixe como **Public** e confirme.
3. Na página do repositório, clique em **uploading an existing file**.
4. Envie em partes, porque o site do GitHub falha com envios grandes. Abra a pasta descompactada, arraste **tudo menos a pasta `vendor`, a `fotos` e a `fontes`** e clique em **Commit changes**. O `index.html` precisa ficar na raiz do repositório.
5. Repita com **Add file > Upload files**: primeiro as pastas `fotos` e `fontes`; depois a `vendor`. Se a `vendor` falhar, entre nela no GitHub (depois do primeiro arquivo enviado) e mande três ou quatro arquivos por vez.
6. Vá em **Settings > Pages**. Em **Branch**, escolha `main` e `/ (root)` e clique em **Save**.
7. Em um ou dois minutos o endereço aparece nessa mesma tela: `https://seu-usuario.github.io/nome-do-repositorio/`.

Abrir o `index.html` com dois cliques não funciona: o navegador bloqueia os arquivos fora de um endereço da web. Para testar no computador, rode `python3 -m http.server` dentro da pasta e abra `http://localhost:8000`.

## Colocar os seus presets

Cada preset é uma pasta em `presets/` com um arquivo `preset.json`. Há dois tipos: os simples, em que a pessoa muda só o título e a foto, e os livres, em que ela edita todos os textos, listas, cores e desenhos. O arquivo `presets/index.json` define o nome da ferramenta, quais presets aparecem e em que ordem.

### Criar com uma referência

O botão **Criar com uma referência** funciona para qualquer visitante, de duas formas:

- **Com a IA que a pessoa já usa:** a ferramenta monta o pedido, a pessoa cola no ChatGPT, Gemini ou Claude junto com a imagem, e traz a resposta de volta. Sem custo para você.
- **Com uma chave da API do Claude:** a criação acontece direto na página. Cada pessoa digita a própria chave, e o uso é cobrado na conta dona dela.

**Nunca coloque uma chave dentro dos arquivos do repositório.** Ele é público: qualquer um poderia copiar a chave e gastar na sua conta.

Os modelos criados ficam salvos no navegador da pessoa. Para publicar um deles para todo mundo:

1. Abra o modelo e clique em **Baixar modelo**. O arquivo se chama `preset.json`.
2. Crie uma pasta em `presets/`, com nome em minúsculas e sem acento, e coloque o arquivo dentro.
3. Acrescente o nome da pasta em `presets/index.json`, dentro de uma categoria.

### Trazer uma arte pronta

O caminho mais rápido para trazer uma arte pronta do Figma, Canva ou Photoshop:

1. Exporte a arte em PNG **sem o título e sem a foto**, com a área da foto transparente. Tamanho: 1080 x 1350 (post) ou 1080 x 1920 (story).
2. Copie a pasta de um preset existente, dê outro nome e coloque o PNG dentro dela.
3. No `preset.json`, use três camadas: foto, imagem e título.

```json
{
  "nome": "Meu modelo",
  "titulo": "Título de exemplo",
  "foto": "fotos/barista.jpg",
  "formatos": {
    "post": {
      "nome": "Post", "largura": 1080, "altura": 1350, "fundo": "#ffffff",
      "camadas": [
        {"tipo": "foto", "x": 0, "y": 0, "w": 1080, "h": 900},
        {"tipo": "imagem", "arquivo": "arte.png"},
        {"tipo": "titulo", "x": 64, "y": 940, "w": 952, "h": 340, "fonte": "Anton", "max": 160, "min": 56, "cor": "#111111", "alinhar": "esquerda", "vertical": "topo", "entrelinha": 1.1}
      ]
    }
  }
}
```

4. Acrescente o nome da pasta em `presets/index.json`, dentro da categoria onde ele deve aparecer.

As camadas são desenhadas na ordem da lista: a primeira fica no fundo. As medidas são em pixels.

| Camada | Para que serve | Opções |
| --- | --- | --- |
| `foto` | Onde entra a foto da pessoa | `raio`, `mascara` (`arco` ou `circulo`), `pontos`, `encaixe: "conter"` (mostra a foto inteira), `pedeRecorte: true` (a foto sem fundo fica na frente do título) |
| `titulo` | Onde entra o título | `fonte`, `peso`, `italico`, `max`, `min`, `cor`, `alinhar` (`esquerda`, `centro`, `direita`), `vertical` (`topo`, `meio`, `base`), `entrelinha`, `caixa: "alta"`, `marca` (tarja atrás do texto: `cor`, `x`, `y`, `raio`) |
| `imagem` | Arte fixa, logo, selo | `arquivo`, `x`, `y`, `w`, `h` |
| `texto` | Texto fixo, como o site ou o @ | As mesmas do título, mais `texto` |
| `forma` | Bloco de cor ou moldura | `cor`, `raio`, `mascara`, `pontos`, `traco` (só o contorno) |
| `degrade` | Escurece a foto para o título ler bem | `de`, `ate`, `cores` |

Todas aceitam `opacidade` (0 a 1) e `mistura` (`multiply`, `screen`, `overlay`).

O tamanho do título se ajusta sozinho entre `max` e `min`. Se nem no menor tamanho ele couber, a ferramenta avisa a pessoa. Esse aviso só existe nos modelos simples.

**Fontes:** coloque o arquivo `.woff2` em `fontes/` e registre em `css/fontes.css`. Confira se a licença permite uso na web.

**Categorias:** ficam em `presets/index.json`. Cada bloco tem o nome (`categoria`) e a lista de pastas (`itens`). Para criar uma categoria, copie um bloco.

**Várias imagens no mesmo modelo:** nos modelos livres, cada camada `foto` tem o seu `src` e a pessoa troca uma de cada vez. As opções da pasta `fotos/` estão listadas em `js/livre.js`, em `FOTOS_EXEMPLO`.

**Temas da interface:** as cores ficam no começo de `css/estilo.css`, os papéis de parede em `fundos/` e a lista em `js/temas.js`. O tema inicial é o `azul`; para mudar, troque `'azul'` nos dois lugares da linha `localStorage` do `index.html`.

**Link direto:** `?preset=nome-da-pasta` no fim do endereço abre a ferramenta já naquele modelo.

## Licenças

Veja `CREDITOS.md`.
