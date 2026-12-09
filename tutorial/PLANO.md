# Tutorial narrado do PlanejoEproc: plano

Planejado em 08/12/2026. Nada implementado. Decisão: `decisoes.md#D-51`.

O formato vem do podcast de revisão de Processo Penal II, feito com o Claude:
áudio do ElevenLabs, palco animado, legenda, capítulos clicáveis e
palavras-gatilho que revelam cada item quando a narração chega nele. O
procedimento está em "Como foi feito - Podcast Processo Penal II.md".

## Para quem

O servidor que nunca criou uma regra de ATP. Ao terminar, ele desenha um trecho
de fluxo no PlanejoEproc e cadastra no Eproc o que o checklist pede.

Quem já conhece o Eproc pula para o módulo B. A primeira tela pergunta "Você já
criou uma regra de ATP no Eproc?" e a resposta escolhe a trilha. A pessoa pode
trocar de trilha a qualquer momento. O progresso fica só no navegador, sem
cadastro.

## Decisões tomadas

| Tema | Decisão |
|---|---|
| Público prioritário | Iniciante total: módulos A e C vêm primeiro |
| Narração | Em todos os módulos |
| Capturas do Eproc | Podem ser públicas, sem nenhum dado sensível |
| Hospedagem | Embutido na extensão. Cópia na web gerada do mesmo build, para divulgação |

## Módulos

Os identificadores viram âncoras da página (`tutorial.html#c3-regra-atp`) e não
mudam depois de publicados, porque a extensão aponta para eles. As durações são
alvo, não medida.

### A. Os conceitos (~6 min)

| Id | Capítulo |
|---|---|
| `a1-localizador` | O localizador é uma fila de trabalho |
| `a2-como-anda` | Como o processo passa de um localizador a outro: manual, preferência, ATP |
| `a3-regra-atp` | O que a regra de ATP diz: origem, tipo de controle, destino, ação programada, filtros opcionais |
| `a4-modelos` | Modelos e textos padrão |
| `a5-planejar` | Por que desenhar antes de cadastrar |

O `a5-planejar` mostra o que acontece sem plano: duas regras disputando o mesmo
processo, localizador sem saída, fila que ninguém abre. Os exemplos saem do
usuário, não da IA.

### B. A ferramenta (~8 min)

| Id | Capítulo |
|---|---|
| `b1-instalar` | Instalar, fixar o ícone e abrir no modo local |
| `b2-sincronizar` | Sincronizar com a unidade: o que é lido e o que não é. Alternativa pelo XLS do catálogo |
| `b3-desenhar` | Localizadores e ligações. Borda tracejada quer dizer que ainda não existe no Eproc |
| `b4-tipo` | Tipo da transição e resumo |
| `b5-regra` | Detalhar a regra de ATP e ler a frase em português |
| `b6-organizar` | Grupos, atalhos e notas |
| `b7-checklist` | O checklist |

Busca (Ctrl+K), painel da unidade e mapas descritivos ficam para um capítulo
extra, fora da trilha do iniciante.

### C. Do plano ao Eproc (~10 min)

| Id | Capítulo |
|---|---|
| `c1-localizador` | Criar o localizador no Eproc |
| `c2-modelo` | Criar modelo e texto padrão |
| `c3-regra-atp` | Cadastrar a regra de ATP, campo por campo. **Piloto** |
| `c4-preferencia` | Criar a preferência e vinculá-la ao localizador (ação preferencial) |
| `c5-conferir` | Sincronizar de novo, anotar o nº da regra e marcar o checklist |

O módulo segue o build da loja, que só lê do Eproc. Quando "Criar localizadores
na unidade" (D-49) chegar à loja, o `c1-localizador` ganha a versão pela
extensão.

### D. Armadilhas (~3 min)

Lista numerada, no estilo das "pegadinhas" do podcast. Candidatos, todos já
registrados no projeto:

1. Voltar a transição para Manual apaga os recursos atrelados (roteiro do D-20).
2. Regra ativa move processos de verdade, a partir do momento em que é salva (D-49).
3. Regra que não move processo ainda exige destino no Eproc: usar o destino de descarte (D-38).
4. Conferir se o filtro de classe da regra inclui o procedimento certo (nota do plano de exemplo).
5. Evento que sai para qualquer parte: "Decorrido prazo" é lançado também quando termina o prazo do autor. Sem o filtro de prazo do polo passivo, a regra da contestação age antes da hora (confirmado pelo usuário em 09/12/2026).

A lista final é do usuário.

## Como cada capítulo funciona

Cada capítulo é uma sequência de falas. Cada fala tem uma cena no palco, e a
legenda acompanha. Ao fim do capítulo vem uma tarefa ou uma pergunta.

A página funciona sem som. O texto de cada fala aparece como passo numerado, e o
áudio é opcional: muita gente vai abrir numa secretaria sem fone. Velocidades de
1x, 1,25x e 1,5x, como no podcast.

### Tipos de cena

Vindos do podcast, sem mudança:

| Tipo | Uso |
|---|---|
| `cards` | itens soltos |
| `flow` | sequência de etapas, com a bolinha na etapa atual |
| `vs` | comparação em duas colunas (ATP × preferência × manual) |
| `tl` | linha do tempo |
| `ck` | lista numerada (armadilhas) |

Novos:

| Tipo | O que mostra |
|---|---|
| `tela` | Captura da extensão ou do Eproc. Aproxima a área de que a fala trata. Marcadores numerados acendem pelas palavras-gatilho |
| `par` | Painel da regra no PlanejoEproc à esquerda, tela de cadastro de ATP do Eproc à direita. Cada campo acende nos dois lados ao mesmo tempo. Como o D-27 fez a regra espelhar a tela do Eproc, a correspondência é de um para um |
| `pergunta` | Pausa com um cenário curto ("Quando juntada a contestação, o processo vai para Réplica. ATP, preferência ou manual?"). Resposta com explicação, sem nota e sem registro |
| `tarefa` | "Agora faça você", no plano de exemplo aberto na extensão. A reprodução espera o "Feito" |

Os marcadores ficam em HTML por cima da imagem, nunca gravados nela: corrigir o
texto de um marcador não pede captura nova.

## Narração

- Uma voz só. O usuário pode gravar a narração ele mesmo, em vez da voz
  sintética. Nesse caso, a edição é nossa: transcrição local com o tempo de cada
  palavra (faster-whisper), alinhamento ao roteiro, corte por fala e tratamento
  com `ffmpeg`. A gravação é feita no gravador local (`gravador/`), uma
  tomada bruta por fala; o passo a passo está em `roteiro/LEIA-ME.md`.
- As dúvidas do público aparecem escritas no palco (cenas `pergunta`), não como
  uma segunda voz.
- A narração cita botões e menus pelo nome ("o menu Unidade"), nunca pela
  posição ("no canto superior direito"). Mudar o layout invalida a captura, que
  se refaz sozinha, mas não o áudio.
- Um arquivo de áudio por fala, com id estável (`c3-07`). Mudança na interface
  regenera só as falas afetadas. A sincronização da legenda fica exata no nível
  da fala, e pular trechos funciona sem baixar tudo antes, o que resolve os dois
  limites registrados no podcast.
- Junto de cada áudio fica o hash do texto que o gerou. Se o texto mudar e o
  áudio não, o teste falha.
- Com o tempo de cada palavra, as palavras-gatilho acendem no instante em que
  são ditas, e não por estimativa.
- O roteiro passa pela revisão do usuário antes de qualquer gravação ou geração.
  Fala com `[conferir]` não é gravada.
- Se a voz for sintética: ElevenLabs `eleven_v4`, uma variação por fala.
  Estimativa: uns 25 mil créditos (cerca de 27 min de fala), dentro de um mês do
  plano Starter.
- Formato: Opus mono perto de 32 kbps, se a qualidade passar no piloto. Em MP3
  a 96 kbps, como o podcast, o áudio sozinho somaria uns 19 MB.

## Capturas

### Da extensão

Automáticas, com Playwright, sobre o plano de exemplo, como as imagens da loja.
Quando a interface mudar, roda-se de novo. Tema escuro, que é o padrão (D-34);
se a página do tutorial tiver tema claro, decidir no piloto se vale capturar os
dois.

### Do Eproc

Manuais, no eproc1g do TJMG. Para cada tela:

1. Abrir a tela no Eproc.
2. Rodar, pelo Chrome, um script que troca os textos sensíveis por fictícios:
   nomes de servidores (inclusive dentro de selects), login, nome e sigla da
   unidade, números de processo, partes. Os localizadores e as regras usam os
   nomes do plano de exemplo, para a cena `par` mostrar o mesmo dado dos dois
   lados.
3. Capturar.
4. Conferir a imagem à mão: cabeçalho, rodapé, selects abertos, dicas de tela,
   abas, barra de endereço.
5. Salvar em WebP, com a data da captura e a versão do Eproc.

Tarja em CSS por cima da imagem não protege nada: qualquer um abre a imagem
original. Todo dado sensível sai dos pixels.

Cada capítulo do módulo C mostra "conferido no Eproc do TJMG em mês/ano". A
página toda leva, uma vez, o aviso de que o PlanejoEproc não é ferramenta
oficial do TJMG nem do Eproc.

## Plano de exemplo

O mesmo plano serve às capturas da loja, ao tutorial e ao comando "Abrir plano
de exemplo do tutorial". A fonte é `loja/exemplos/gerar-demo.mjs`, que gera
`demo-vara-civel.json` e `demo-unidade.json`. Os ajustes entram no gerador, não
no JSON, senão a próxima geração os apaga.

Ajustes de 08/12/2026, já no gerador:

- atalho para "Ag. Especificação de Provas", ligado a partir de "Conclusos para
  Decisão" pela transição manual "Saneamento: especificar provas";
- molduras dos grupos Citação e Contestação redimensionadas.

Ajustes de 09/12/2026, para o roteiro:

- modelo "Intimação para réplica" na transição "Intimar para réplica" (fala a4-03);
- filtro "Prazo" (prazo fechado pelo evento da regra, polo passivo) na regra
  "Prazo de contestação decorrido" (capítulo c3);
- filtro "Prazo" (sem prazo aberto do polo ativo e do polo passivo) na regra "Prazo de provas decorrido" (exercício do c3).

Ao exportar um plano, vão junto as flags da unidade de quem exportou (D-26).
Antes de levar um plano exportado para o gerador, confira as flags e as cores
dos setores.

## Ligação com a extensão

- A página do tutorial entra no pacote como uma segunda página HTML do build.
  Abre numa aba nova. Não lê os planos do usuário: guarda só o próprio progresso.
- O "Ver tutorial" da barra lateral continua abrindo os slides do D-20. Os slides
  ganham um link "Tutorial completo", e o último slide também.
- Cada categoria do checklist ganha o link "Como criar isto no Eproc?":

  | Categoria | Capítulo |
  |---|---|
  | Localizador | `c1-localizador` |
  | Modelo, Texto padrão | `c2-modelo` |
  | Regra de ATP | `c3-regra-atp` |
  | Preferência, ação preferencial planejada | `c4-preferencia` |

- Comando "Abrir plano de exemplo do tutorial", no menu Plano e no Ctrl+K. Cria
  um plano novo, nunca sobrescreve um existente.
- Teste: toda âncora que a extensão usa existe na página.

## Hospedagem

A página e os arquivos de mídia vão dentro da extensão:

- Funciona em qualquer rede e offline. Proxies de tribunal costumam bloquear
  domínios desconhecidos, e o acesso ao `workers.dev` pela rede do TJMG não foi
  testado.
- O tutorial fica sempre igual à versão instalada da extensão.
- Nenhum servidor externo. A política de privacidade continua valendo como está.

Custos aceitos:

- Tamanho. A extensão tem 2,4 MB hoje. Alvo para o tutorial: até 10 MB, com
  áudio em Opus e capturas em WebP.
- Toda correção do tutorial é uma versão nova na loja, com revisão da Google.
- A CSP da extensão (`script-src 'self'`) proíbe script dentro do HTML. O motor
  do podcast precisa ser adaptado para arquivos `.js` separados.

A cópia na web é a mesma pasta, publicada no Cloudflare como arquivos estáticos.
Serve para quem ainda não instalou: o módulo A é o que convence a instalar e
pode circular sozinho ("O que é ATP em 5 minutos"). Na cópia, um botão leva à
ficha da loja. Sem analytics nem cookies.

## Organização dos arquivos

- `tutorial/` no repositório, ao lado de `divulgacao/`. Mudança de interface e
  revisão do capítulo afetado entram no mesmo PR.
- Um arquivo de dados por capítulo: falas, cenas, gatilhos, imagens, versão da
  extensão e data da captura do Eproc. Um motor só para todos.
- O roteiro precisa ser revisável como texto corrido, não como JSON. O formato
  (Markdown convertido por script, ou outro) se decide no piloto.
- Ao implementar: registrar no CLAUDE.md qual funcionalidade aparece em qual
  capítulo.

Testes automáticos:

- toda palavra-gatilho existe no texto da cena;
- toda imagem e todo áudio citados existem;
- o hash do texto de cada fala bate com o do áudio;
- toda âncora usada pela extensão existe;
- sintaxe do motor (`node --check`) e capturas da página em 1280 px e 390 px,
  como no podcast.

## Etapas

0. Decisões e plano de exemplo (feito).
1. Roteiro em texto, começando pelo piloto (`roteiro/`). Revisão do usuário.
2. Piloto sem áudio: módulo A e `c3-regra-atp`, com a cena `par`. Testar com
   um ou dois colegas que nunca fizeram uma regra de ATP. Observar sem ajudar e
   anotar onde travam.
3. Capturas: as da extensão automáticas, as do Eproc pelo procedimento acima.
4. Gravação (ou geração) e edição do áudio, capítulo por capítulo.
5. Integração na extensão: links, plano de exemplo, página no build. Versão nova
   na loja.
6. Cópia na web. Ajustes conforme as dúvidas que chegarem.

## Em aberto

- Narração gravada pelo usuário ou voz sintética. Decidir depois da gravação de teste do `a1-localizador`.
- Capturas em um tema ou nos dois.
- Endereço da cópia na web: `workers.dev` ou domínio próprio.
