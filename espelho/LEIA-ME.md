# Espelho da extensão

Uma cópia da extensão que roda numa página comum, para fazer prints, vídeos e
demonstrações sem instalar nada no Chrome e sem dados reais.

Não é uma recriação: o espelho carrega **os mesmos arquivos** do editor
(`src/main.tsx`), do popup (`src/extension/popup/main.tsx`) e do service worker
(`src/extension/background.ts`). A única peça nova é `chromeFalso.ts`, que faz o
papel das APIs `chrome.*`. O CSS gerado é o mesmo da extensão (conferido
comparando `dist-ext` e `dist-espelho`: só mudam os nomes das fontes com hash).

Nada disto entra na extensão: `vite.config.ts` não conhece a pasta `espelho/`.

## Como usar

```sh
npm run espelho          # servidor em http://localhost:5174
npm run build:espelho    # gera dist-espelho/ (páginas estáticas)
npm run test:espelho     # teste de fumaça (editor, plano e popup)
npm run typecheck:espelho
```

Páginas: `index.html` (atalhos e o popup num quadro de 380x520),
`editor.html` (o editor) e `popup.html` (o popup).

Parâmetros do `editor.html`:

| Parâmetro | Efeito |
| --- | --- |
| `?zerar=1` | apaga tudo e volta ao plano de demonstração |
| `?zerar=1&vazio=1` | começa sem plano nenhum, como uma instalação nova |
| `?entrar=local` | pula a tela de entrada e abre o modo local |
| `?tema=claro` ou `?tema=escuro` | grava a preferência de tema |
| `?tutorial=1` | o tutorial abre de novo ao entrar no modo local |

Os dados são o plano fictício `loja/exemplos/demo-vara-civel.json` (Vara Cível ·
Conhecimento) e os setores e o painel de `demo-unidade.json`, gravados com as
próprias funções de `src/infra/storage`. Nenhum dado real de processo ou pessoa.

## Prints e vídeos

`espelho/gravar.mjs` abre o espelho no Chrome instalado no computador, em
1280x800 e escala 1 (o tamanho que a Chrome Web Store pede), e salva em
`espelho/saida/`:

```sh
npm run build:espelho
npm i --no-save playwright      # só a biblioteca; usa o Chrome já instalado
node espelho/gravar.mjs                     # as 5 capturas da loja e o popup
node espelho/gravar.mjs captura-2-regra-atp # só uma
node espelho/gravar.mjs --video             # também uma cena curta em .webm
```

Cada cena é uma função curta no arquivo. Para selecionar algo sem depender do
lugar do clique, as páginas expõem `window.__espelho.canvas` (o store do
quadro); `setSelectedId('e-a1a2')` abre o painel da seta, como o clique.

## O que é diferente da extensão

- **Sincronizar com o Eproc** não lê nada: não há aba do Eproc, e o app mostra
  o mesmo aviso de "nenhuma aba do Eproc aberta" que o usuário veria.
- **Lotações** (servidor) seguem desligadas, como na versão da loja.
- **Popup**: aparece como página ou num quadro, não preso ao ícone da barra.
  "Abrir editor" troca a página em vez de abrir uma aba nova.
- **Notificações e alarmes** do service worker são aceitos e ignorados.
- **Armazenamento**: fica no `localStorage` da página (prefixo
  `planejoeproc-espelho:`), compartilhado entre editor e popup do mesmo
  endereço. `?zerar=1` limpa.
- **Mapas descritivos** não vêm na semente; a aba abre vazia.
- Baixar arquivos e imprimir dependem do navegador que abre o espelho.
