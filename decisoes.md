# Decisões de simplificação consciente

> Registro de pontos onde escolhemos **não espelhar fielmente** uma estrutura do Eproc, com a justificativa e o que precisaria mudar para evoluir.
>
> Sempre que detectar a tentação de "espelhar fielmente" um campo do Eproc e isso parecer caro demais para o ganho, registre aqui antes (ou no momento de) implementar.

---

## D-1 · Assunto é texto livre, não vinculado ao catálogo

**Decisão.** O campo "Assunto" da regra/transição é digitado livremente pelo usuário. Não é um select alimentado por `selAssuntoMultiplo.json`.

**Por que.** O JSON `selAssuntoMultiplo.json` tem ~1 MB e ~3.260 itens. Embutir no bundle aumenta o tamanho desproporcionalmente para um campo que, no protótipo atual, é raramente preenchido e nunca filtrado. O usuário sabe escrever o assunto que precisa.

**O que precisaria mudar para evoluir.** Quando virar requisito (ex.: filtro por assunto, autocomplete validado), trocar o input por um combobox virtualizado (lista grande), e mover o JSON para `src/data/`. Tipo do campo passa de `string` para `{ id: number, descricao: string }`.

---

## D-2 · Filtros opcionais (Bloco 3 do Eproc) — UI mostra subset, tipo comporta o todo

> **Encerrado pelo [D-27](#d-27--a-regra-de-atp-espelha-a-tela-de-cadastro-do-eproc):** a UI passou a oferecer todos os filtros, por "Adicionar filtro".

**Decisão.** A modelagem da ATP/Preferência expõe na UI apenas um subset dos 25+ campos de filtro do Bloco 3 do Eproc (gatilho/condição). O **tipo** do domínio, porém, comporta a estrutura completa, então adicionar mais campos na UI no futuro **não exige refatoração de tipo**.

**Por que.** Mostrar todos os filtros de uma vez sobrecarrega a UI e a maioria nunca é usada. Mas se o tipo for restrito ao subset visual, qualquer expansão futura quebra arquivos exportados.

**O que precisaria mudar para evoluir.** Só adicionar o controle visual ao painel/modal — o tipo já aceita o campo. Se preencher um campo novo, schema Zod precisa cobri-lo (atualizar `infra/storage/schema.ts`).

---

## D-3 · `condicoes` da ATP é textarea livre

> **Substituído pelo [D-27](#d-27--a-regra-de-atp-espelha-a-tela-de-cadastro-do-eproc):** o campo deixou de existir; o texto antigo migra para Observações.

**Decisão.** O campo `condicoes` (filtros/condições da regra de ATP) é uma `string` livre digitada num textarea, não uma estrutura `Array<{ campo, operador, valor }>` ou similar.

**Por que.** Estruturar condições corretamente exige modelar operadores, tipos de valor por campo, validação cruzada, e UI de "rule builder". Isso é um sub-projeto inteiro. O protótipo trata como prosa ("tipo do documento = Petição inicial; classe = Cumprimento de sentença…") e o usuário entende o que escreveu.

**O que precisaria mudar para evoluir.** Quando feature concreta exigir (ex.: validação automática, simulação), modelar `Condicao = { campoId, operador, valor }`, escrever migração v1→v2 que tenta parsear o texto livre, e introduzir UI dedicada. Schema Zod ganha union discriminada por operador.

---

---

## D-4 · Ação da ATP cindida em código + descrição livre

> **Substituído pelo [D-27](#d-27--a-regra-de-atp-espelha-a-tela-de-cadastro-do-eproc):** a ação virou lista de ações programadas, cada uma com os parâmetros do seu tipo.

**Decisão.** `AtpRule` ganhou dois campos: `acaoTipo?: string` (código de `selTipoAcaoProgramada`, ex.: `'CAR'`) e `acao?: string` (descrição livre que suplementa o código). Antes, BETA_2 tinha só `acao` como textarea.

**Por que.** O briefing da Fase 6 pede selects do catálogo `selTipoAcaoProgramada` no modal de detalhamento. A "Ação" canônica do Eproc é o código (23 opções). Mas há detalhes que o catálogo não cobre ("citar por AR no endereço alternativo X") — manter `acao` livre evita perder essa expressividade.

**O que precisaria mudar para evoluir.** Quando o catálogo virar fonte normalizada de exibição (ex.: dashboards), validar `acaoTipo` contra um enum dos códigos canônicos. Migração futura pode tentar parsear o `acao` antigo procurando códigos conhecidos no início do texto.

---

## D-5 · Selects de catálogo usam `react-select`, não `<select multiple>` nativo

**Decisão.** Os 4 selects de catálogo do `EdgeDetailModal` (Eventos, Classes judiciais, Competência, Situação do processo) usam `react-select` em modo `isMulti` com busca, encapsulado no componente `src/components/CatalogMulti.tsx`. O `<select multiple>` nativo (limitado, sem typeahead, com seleção via Ctrl/Cmd-clique pouco descoberta) foi descartado.

**Por que.** Os catálogos têm 40-700 itens; rolar uma lista nativa para encontrar uma classe judicial específica é inviável. `react-select` traz typeahead, navegação por teclado e chips de seleção sem manter dependência vanilla-JS (TomSelect), que exigiria wrapper React comunitário ou adapter manual com refs. A lib é totalmente bundlável pelo Vite (CSS-in-JS via Emotion, embutido no JS) — atende o requisito offline/sem-CDN sem etapa extra.

**O que precisaria mudar para evoluir.** Se algum catálogo crescer demais (≥10k itens) e listar tudo virar custo, ativar `react-window` (via `MenuList` custom do react-select) ou trocar por combobox virtualizado dedicado. Se o tema escuro for adicionado, os `styles` de `CatalogMulti` já leem `var(--…)` — basta os tokens responderem ao tema.

---

---

## D-6 · Parser de XLS via SheetJS embutido

**Decisão.** O catálogo de localizadores do órgão é importado a partir do XLS exportado pelo Eproc, lido em runtime no browser via `xlsx` (SheetJS). A biblioteca é embutida no bundle (~700 KB minificada).

**Por que.** O export oficial do Eproc é XLS binário (OLE2/BIFF8) — não HTML disfarçado nem CSV. As alternativas eram (a) pedir ao usuário converter para CSV no Excel antes de importar (atrito desnecessário num app que já promete ser "abrir e usar"), (b) ter uma página HTML companion só de conversão (UX de duas etapas), ou (c) embutir um parser XLS. Embutir é o caminho mais limpo: a importação acontece num clique. O custo de bundle é amortizado sobre uma feature que o usuário usa frequentemente. SheetJS é a única lib madura que lê BIFF8 em JS puro (sem WASM), é totalmente bundlável pelo Vite, e funciona em `file://`.

**Risco aceito.** SheetJS 0.18.5 (versão pública do npm) tem alertas de prototype pollution / ReDoS. Mitigação: o XLS importado é exclusivamente do próprio órgão do usuário, processado localmente, sem trânsito por servidor. Sem superfície de ataque externa em beta. Atualizar para 0.20.x (CDN oficial) quando a feature exigir.

**O que precisaria mudar para evoluir.** Para outros formatos (XLSX, ODS), o mesmo `XLSX.read()` já cobre — basta o parser não fixar `.xls`. Para suporte a outros sistemas (PJe, etc.), parser específico por origem; estrutura atual de `infra/catalogo/` acomoda.

---

## D-7 · Catálogo do órgão é global por navegador, fora do plano

> **Emendada por [D-23](#d-23--localizadores-de-sistema-entram-marcados-em-vez-de-filtrados).**
> O filtro de `Localizador Sistema = Sim` deixou de existir: eles entram no
> catálogo, marcados. O resto abaixo — chave própria, fora do JSON do plano —
> continua valendo.

**Decisão.** O catálogo de localizadores do órgão é persistido em chave própria do `localStorage` (`planejoeproc:catalogo:orgao`), independente dos planos. **Não** entra no JSON exportado de plano. Itens com `Localizador Sistema = Sim` são filtrados no parser e nunca chegam ao storage.

**Por que.** O catálogo é uma propriedade do **usuário/órgão**, não do plano específico. Carregar uma vez deve valer para todos os planos. Se viajasse junto do JSON, planos antigos ficariam com catálogos desatualizados ao abrir noutra máquina, e duplicaríamos centenas de KB no payload de cada export. Filtrar Sistema=Sim no parser é alinhado ao propósito do app: incentivar o usuário a desenhar fluxos próprios; localizadores de sistema do Eproc são padrão e sugeri-los seria contraproducente.

**O que precisaria mudar para evoluir.** Se virar requisito "compartilhar plano + catálogo de uma máquina para outra", adicionar export/import específico do catálogo (botão dedicado), nunca incluí-lo no JSON do plano. Se um dia o usuário quiser ver localizadores de sistema como referência, expor uma toggle no parser (mas continuar sugerindo só os customizados na autocomplete).

---

## D-8 · Sincronização é opt-in, sem login, backend Sheets+Drive

> **Emendada por [D-9](#d-9--sessão-por-lotação-silo-de-armazenamento--tela-de-entrada).**
> O "opt-in por modal" virou escolha de contexto na tela de entrada, e
> "workspace" passou a se chamar **lotação** na UI. O que segue abaixo continua
> valendo: backend, formato de armazenamento e modelo de acesso por código.

**Decisão.** A feature de sincronização (`infra/sync/`, `features/sync/`)
é inteiramente opcional: o app continua funcionando 100% offline para quem
escolher o modo local — nenhuma chamada de rede acontece fora de uma ação
explícita do usuário. O backend é um único Google Apps Script Web App
(código de referência em `apps-script/`), com a planilha guardando só um
índice (workspaces e metadados de cada plano) e o conteúdo de cada plano
salvo como arquivo JSON no Drive, um por plano. Acesso é por código —
`codigoLeitura` (só sincroniza) e `codigoEdicao` (também publica) — sem
login algum; os códigos são, na prática, segredos tipo bearer-token.

**Por que.** Um plano real medido (`exemplos/exemplo-família.json`) já fica
em ~7,4 KB minificado com pouco texto livre preenchido; como `condicoes`,
`acao`, `observacoes` e `minutaConteudo` (D-3/D-4) são `z.string()` sem
`.max()`, um plano de vara completo facilmente passa de 20–80 KB — perto ou
acima do limite de ~50.000 caracteres por célula do Google Sheets. Guardar o
conteúdo em Drive (sem limite prático de tamanho) em vez de numa célula
evita truncamento silencioso, mantendo o mesmo custo zero e a mesma conta
Google. Não há login porque o público (servidores/magistrados usando o
Eproc dentro do próprio órgão) não justifica, na fase de beta, o custo de
implementar autenticação de verdade — o código já restringe quem consegue
ler/escrever a quem o recebeu deliberadamente.

**O que precisaria mudar para evoluir.** Se um `codigoEdicao` vazar, hoje não
há como revogá-lo — precisaria de um endpoint `revogar` no Apps Script que
gera um novo código e invalida o antigo. Se o volume de uso crescer além do
que a cota gratuita do Apps Script aguenta, trocar `infra/sync/client.ts`
para apontar a outro backend (Firebase, Supabase) é isolado — nada em
`domain/` ou no restante de `infra/storage/` depende do transporte.

---

## D-9 · Sessão por lotação: silo de armazenamento + tela de entrada

**Decisão.** O app abre numa **tela de entrada** onde o usuário escolhe o
contexto: modo local, entrar numa **lotação** por código, ou criar uma. Cada
contexto tem seu próprio silo de chaves no `localStorage`
(`planejoeproc:…` no local — o prefixo histórico —, `planejoeproc:lot:<wsId>:…`
nas lotações), gerido por `infra/storage/escopo.ts`. Dentro de uma lotação a
sincronização vira dois botões no cabeçalho — *Baixar do servidor* e, com
código de edição, *Enviar ao servidor* — no lugar do antigo modal
"Compartilhar" com abas e checkboxes de quais planos publicar.

**Por que.** No desenho anterior (D-8) todos os planos viviam num único índice
plano: os locais e os recebidos de qualquer código. Depois de sincronizar com
duas lotações diferentes, o `PlanSwitcher` virava uma lista sem procedência —
o usuário não tinha como saber de quem era cada plano nem o que aconteceria ao
publicar. Isolar por silo torna a resposta estrutural em vez de depender de um
filtro que alguém possa esquecer de aplicar em algum caminho de leitura. Como
consequência, "publicar quais planos?" deixa de ser uma pergunta: a lotação
**é** o conjunto.

Três subdecisões que valem registro:

- **Silo por prefixo de chave, não campo `lotacaoId` filtrado.** Um campo
  exigiria que toda leitura lembrasse de filtrar; o prefixo faz o vazamento
  entre lotações ser impossível por construção. O modo local mantém o prefixo
  antigo, então ninguém precisa de migração.
- **Exclusões propagam por *tombstone*, não por "o push substitui o conjunto".**
  O cliente guarda os `remotoId` que excluiu e os manda em `remover[]` no
  próximo envio. A alternativa — o servidor apagar tudo que não veio no
  payload — apagaria em silêncio o plano que um colega acabou de publicar,
  sempre que o conjunto local estivesse desatualizado.
- **A tela de entrada aparece sempre, mas guarda os códigos.** Aparecer sempre
  deixa explícito em qual contexto se está (era justamente a informação que
  faltava). Guardar o código em claro no `localStorage` é o preço de reentrar
  em um clique; ele já é um bearer-token e o desenho anterior já persistia o
  `codigoEdicao` na mesma condição, então não é regressão — mas é uma
  superfície real: qualquer script rodando na página consegue lê-lo.

**O que precisaria mudar para evoluir.** Se um dia houver login de verdade, a
sessão deixa de ser escolha manual e vira consequência da autenticação — a
`features/sessao/store.ts` continua sendo o único ponto que chama `setEscopo`,
então o resto do app não muda. Se os códigos guardados virarem preocupação
concreta, o caminho é não persistir o de edição (pedir a cada entrada) ou
guardar só um handle opaco resolvido pelo servidor. Se surgir necessidade de
mover um plano entre lotações, hoje só dá por exportar/importar arquivo —
faria sentido uma ação dedicada, porque os silos são isolados de propósito.
Revogação de código continua fora de escopo (ver D-8).

---

## D-10 · Códigos consultáveis dentro da lotação, assimetricamente

**Decisão.** O menu do cabeçalho ganha *Ver códigos de acesso*, que mostra o
que a permissão da sessão autoriza: com código de leitura, só o de leitura;
com código de edição, os dois. Para viabilizar o segundo caso,
`actionSincronizar` passou a devolver `codigoLeitura` **apenas** quando o
código apresentado foi o de edição. O `codigoEdicao` continua não aparecendo
em resposta alguma.

**Por que.** Antes, os códigos apareciam uma única vez — no
`CodigosLotacaoModal`, na criação. Quem não anotou perdia o de leitura para
sempre, e um colega que entrou com o código de edição nunca chegou a vê-lo:
para dar acesso somente-leitura a alguém, a única saída prática era repassar o
código de edição, ou seja, a ausência do recurso *empurrava* para o
compartilhamento excessivo de privilégio. Devolver o código de leitura a quem
já provou ter o de edição não concede capacidade nova: o de edição é
estritamente mais forte — permite tudo que o de leitura permite, e mais. A
assimetria é o que preserva a garantia que importa (leitura nunca vira
edição), e é por isso que a condição vive no **servidor**, não na UI: um
cliente adulterado não consegue pedir o que o código dele não autoriza.

Duas consequências de implementação:

- **`codigoLeitura` é `optional()` no schema Zod.** Uma implantação antiga do
  Apps Script simplesmente não manda o campo; falhar a validação aí derrubaria
  a entrada na lotação inteira por causa de um recurso acessório. A UI degrada
  para um aviso pedindo para republicar o `Code.gs`.
- **Não é persistido.** Fica só em `SessaoLotacao`, em memória, renovado a cada
  `sincronizar`. `LotacaoConhecida` continua guardando um único código — o de
  entrada —, então isto não amplia a superfície do `localStorage` discutida
  em D-9.

**O que precisaria mudar para evoluir.** Com revogação/rotação de código
(fora de escopo, D-8), esta tela é o lugar natural para "gerar novo código de
leitura" — o servidor trocaria o UUID na planilha e a resposta seguinte já
traria o novo. Se um dia houver mais de dois níveis de permissão, a regra
"editor vê tudo abaixo dele" generaliza, mas aí vale ordenar os níveis
explicitamente em vez de repetir `if`.

---

## D-11 · Extensão do Chrome como alvo principal; singlefile rebaixado

> **Emendada por [D-15](#d-15--alvo-único-singlefile-removido).**
> O singlefile não existe mais — o "sem garantia de paridade" descrito abaixo
> durou pouco e virou remoção. O resto (por que a extensão resolve os três
> limites do `file://`) continua valendo, e é o registro de por que o alvo
> existe.

**Decisão.** O produto passa a ser uma **extensão MV3** (`npm run build` →
`dist-ext/`, carregada sem compactação). O alvo singlefile
continua existindo e buildando, mas **sem garantia de paridade de recursos** —
sincronização automática, notificações e réplica de códigos entre máquinas só
existem na extensão. Com isso, o item 3 do "Roadmap FORA de escopo" do
`CLAUDE.md` (Extensão Chrome) sai de lá.

**Por que.** Três limites do `file://` eram estruturais, não de implementação:

1. O `localStorage` é indexado pelo **caminho do arquivo**. Mover a pasta
   "perdia" os planos — o `LEIA-ME.txt` gerado pelo `pack.mjs` chegava a avisar
   isso como se fosse comportamento esperado.
2. Não existe processo de fundo. A sincronização com a lotação só acontecia
   quando alguém clicava, então "o colega publicou e eu não sei" não tinha
   solução possível.
3. Chromium bloqueia ES modules em `file://`, o que obrigava ao singlefile e,
   por tabela, a inlinar tudo num HTML de 1,3 MB.

Em `chrome-extension://<id>` os três somem de uma vez: origem estável, service
worker com `chrome.alarms`, e módulos carregando normalmente. O singlefile
sobrevive porque nem toda máquina de órgão permite instalar extensão, e perder
esse caminho fecharia a porta para quem mais precisa da ferramenta.

**O que precisaria mudar para evoluir.** Publicar na Chrome Web Store exige
conta de desenvolvedor, revisão e política de privacidade; o build já gera o
`manifest.json` com `version` vinda do `package.json`, então falta só zipar e
preencher a ficha. *(A previsão que estava aqui — "se o singlefile virar peso
morto, apagá-lo é uma remoção limpa" — se cumpriu: ver D-15.)*

---

## D-12 · Espelho síncrono do `chrome.storage`, não migração para async

**Decisão.** `infra/storage/` e `infra/sync/` continuam **100% síncronos**. O
que muda é o backend por baixo: `infra/plataforma/storageLike.ts` define a
interface mínima (`getItem`/`setItem`/`removeItem`) e
`infra/plataforma/chromeMirror.ts` a implementa sobre um `Map` em memória,
hidratado uma vez no boot a partir do `chrome.storage` e com escrita
write-through coalescida por microtask. As quatro cópias duplicadas do helper
`getStorage()` (storage, catalogo, syncMap, lotacoes) viraram uma só.

**Por que.** `savePlano` é chamado pela subscription da store do canvas, que não
pode esperar promessa sem virar máquina de estados. Migrar para `async`
contaminaria a store do canvas, a de sessão, a de catálogo, a de sync, o
`App.tsx` e os 135 testes existentes — um refactor grande, arriscado, e cujo
único ganho seria satisfazer a forma da API do Chrome. O espelho entrega a
mesma semântica com uma fronteira de ~150 linhas, e a prova é que a suíte
inteira passou **sem uma linha alterada**.

**Risco aceito.** Uma escrita disparada no `beforeunload` pode não chegar a ser
persistida: o espelho só emite o `chrome.storage.set` na microtask seguinte, e a
página pode morrer antes. Mitigação: `flushPersist()` (que o app já chamava no
`beforeunload`) agora termina em `flushPlataforma()`, que despacha o lote na
hora. Não há como *aguardar* a confirmação num handler de unload — a janela
residual é o tempo do IPC.

**O que precisaria mudar para evoluir.** Se um plano passar a não caber
confortavelmente em memória (hoje o espelho carrega tudo), o caminho é paginar:
manter no `Map` só o índice e o plano ativo, e buscar os demais sob demanda —
o que aí sim exigiria uma API assíncrona para `loadPlano(id)` de plano
não-ativo. Nada mais precisaria mudar.

---

## D-13 · Sincronização de fundo: só a última lotação, só pull, e delegando à aba

> **Superada em parte pelo D-17** (agosto/2026). O que sobrou de pé: "só a
> última lotação". O pull automático e a delegação à aba foram removidos — o
> worker não escreve mais plano nenhum. Fica registrada porque o raciocínio
> sobre cota continua valendo e porque a terceira bala descreve o problema que
> o D-17 resolveu de outro jeito.


**Decisão.** O service worker acorda por `chrome.alarms` (15 min por padrão) e:
sincroniza **apenas a última lotação aberta**; faz **apenas pull** (o push
automático é uma preferência que nasce desligada); e, se houver aba do editor
aberta, **não age** — manda a mensagem `sincronize-voce` e deixa a aba fazer.

**Por que.** Três riscos distintos, cada um com sua resposta:

- **Sincronizar todas as lotações conhecidas** multiplicaria o consumo da cota
  gratuita do Apps Script (`apps-script/README.md`) para baixar planos que o
  usuário não está olhando. A última aberta é a única com chance de importar
  agora.
- **Push automático** manda *todos* os planos locais e propaga tombstones. Sem
  intervenção humana, um silo desatualizado sobrescreveria em silêncio o
  trabalho de um colega — exatamente o cenário que os tombstones existem para
  evitar (D-9). O pull não tem esse risco: preserva rascunhos nunca publicados.
  Por isso a assimetria, e por isso o aviso explícito no popup de quem ligar.
- **Escrever no silo com o editor aberto** corromperia o estado: o plano ativo
  vive na memória da store do canvas, e a próxima gravação com debounce
  escreveria por cima do que acabou de chegar do servidor. Delegar garante uma
  única thread mexendo no silo por vez, e reusa o caminho de recarga que o
  `App.tsx` já tinha para depois do pull.

Como consequência, `infra/sync/operacoes.ts` nasceu: pull e push extraídos do
Zustand, recebendo a lotação por parâmetro, para que worker e UI executem
exatamente o mesmo código. `features/sync/store.ts` virou um wrapper fino.
E como a sessão é memória pura por desenho (D-9), o worker precisa de
`infra/sync/sessaoPersistida.ts` para saber qual lotação é a "última" — que
guarda só o `workspaceId`, nunca o código (esse continua vindo de `lotacoes.ts`).

**O que precisaria mudar para evoluir.** Sincronizar várias lotações pede um
alarme por lotação (ou um laço com espaçamento) e uma política de cota. Push
automático seguro pede detecção de conflito de verdade — hoje não há vetor de
versão nem `updatedAt` por plano no servidor que permita dizer "a minha cópia é
mais velha". Enquanto isso não existir, manter o padrão desligado é a única
posição defensável.

---

## D-14 · Códigos de lotação replicados via `chrome.storage.sync`

**Decisão.** Duas chaves — `planejoeproc:lotacoes` (lotações conhecidas, **com
os códigos**) e `planejoeproc:sync:prefs` — são roteadas pelo espelho para
`chrome.storage.sync` em vez de `local`. Todo o resto, planos inclusive, fica em
`local`. Erro de cota na escrita cai para `local` com aviso, sem quebrar o
fluxo.

**Por que.** Reentrar numa lotação exige o código; sem réplica, quem trabalha em
duas máquinas precisa carregar o código à mão para a segunda — e o atrito
empurra para o hábito de repassar o código de **edição** para tudo, que é
justamente o que o D-10 tentou desestimular. Planos ficam fora porque o limite
do `sync` é 8 KB por item e um plano de vara passa de 20–80 KB (D-8): tentar
replicá-los produziria falhas silenciosas de cota, não sincronização.

**Ampliação consciente da superfície.** O D-9 já registrava que os códigos ficam
em claro e legíveis por qualquer script da página. Agora eles também **trafegam
pela conta Google do usuário** e passam a existir em toda máquina logada no
mesmo perfil Chrome. É o que foi pedido, e o alcance continua limitado ao
próprio usuário — mas é maior do que era, e por isso está escrito aqui.
Consequência de implementação: `registrarLotacao` passa a manter só as **20
lotações mais recentes**, o que mantém o item bem abaixo dos 8 KB.

**O que precisaria mudar para evoluir.** Se um dia houver login de verdade (D-9),
a réplica deixa de fazer sentido: a lista de lotações viria do servidor e o
`sync` guardaria no máximo uma preferência de UI. Se os códigos em claro virarem
preocupação concreta antes disso, o caminho é não replicar o de edição — só o de
leitura — e pedir o de edição a cada máquina nova.

---

## D-15 · Alvo único: singlefile removido

**Decisão.** O alvo singlefile foi **apagado** — `scripts/pack.mjs`, o modo
`singlefile` do Vite, o alvo `dist/` e a dependência `vite-plugin-singlefile`.
Sobrou um alvo: `vite build` → `dist-ext/`. No mesmo movimento, os dois passes
do Vite viraram um (o service worker é uma entrada do build normal, não um
`vite.config.worker.ts` à parte) e o `manifest.json` passou a ser **emitido pelo
próprio build**, por um plugin, em vez de por um script pós-build.

**Por que.** O motivo imediato é o ciclo de desenvolvimento. Com o manifest e os
ícones vindo de um script que rodava *depois* do Vite, `vite build --watch` era
inútil: os assets eram regenerados, mas a pasta ficava sem manifest — e uma
pasta sem manifest não é uma extensão. Consequência prática: era preciso rodar
`npm run pack:ext` à mão a cada alteração para ver qualquer coisa no navegador.
Emitindo o manifest de dentro do build, todo rebuild produz uma pasta completa
por construção, e o ciclo vira `npm run dev:ext` uma vez + F5 na aba.

Manter o singlefile ao lado disso custava um segundo modo de build, um segundo
empacotador, uma dependência e uma seção de documentação — para um alvo que já
estava declarado sem garantia de paridade (D-11) e que ninguém usava. Unificar
também eliminou duplicação real: `infra/storage`, Zod e `infra/sync` estavam
compilados duas vezes, uma no `background.js` e outra no bundle das páginas;
agora são chunks compartilhados (o `background.js` caiu de ~99 KB para ~3 KB).

**Custo assumido, explicitamente.** Quem não conseguir instalar extensão na
máquina do órgão fica **sem o app** — não há mais um caminho alternativo. Essa
era a razão de existir do singlefile, e ela foi deliberadamente descartada em
favor de um repo com uma coisa só. Se essa restrição reaparecer num usuário
real, o alvo está recuperável no histórico do git (commit anterior a este) —
mas reintroduzi-lo significa reintroduzir a assimetria de recursos do D-11, não
um app equivalente.

**O que precisaria mudar para evoluir.** O `localStorage` continua no código
como backend alternativo em `infra/plataforma/` — não por causa do singlefile,
mas porque é o caminho dos testes (jsdom não tem `chrome`) e do `npm run dev`.
Se o service worker um dia recusar os chunks compartilhados, o retorno é um
`vite.config.worker.ts` com `lib` + `inlineDynamicImports`; o sintoma seria erro
de registro do service worker no card de `chrome://extensions`.

---

## D-16 · Catálogo lido direto da unidade no Eproc

**Decisão.** O app passa a ler localizadores, preferências, modelos, textos
padrão e os **vínculos de ação preferencial** **direto do Eproc**, por um botão
no cabeçalho. A coleta roda na aba do
Eproc já autenticada, via `chrome.scripting.executeScript` sob demanda —
não há `content_scripts` no manifest, então nada roda no Eproc sem o clique. Só
leitura: nada é escrito no sistema do tribunal. Com isso, os itens 2 e 3 do
"Roadmap FORA de escopo" do `CLAUDE.md` saem de lá.

O código novo mora em `infra/eproc/` (parsers puros + Zod + merge) e
`extension/coletor/` (o script injetado). **Não** em `infra/sync/`, que é a
sincronização de *planos com o Apps Script* (D-8/D-9/D-13) e não tem relação
nenhuma com o Eproc. Misturar as duas sob o mesmo nome é o principal risco de
confusão da feature; na UI, "sincronizar" passou a exigir qualificação — *com a
unidade* × *com o servidor*.

**Por que assim, e não como estava planejado.** Quase toda decisão aqui foi
corrigida pelo contato com o Eproc real, e vale registrar o que foi medido:

- **Não existe URL de ação montável.** Toda ação exige `hash` assinado, e o hash
  é de uso único. Só se segue `<a href>` vindo do DOM. Entrada estável:
  `https://<host>/eproc/` (raiz, sem query) redireciona para o painel com hash
  novo.
- **`localizador_orgao_listar` responde a `fetch` e pagina por POST** do form —
  medido: 50+50+50+29 = 179 únicos, zero sobreposição. O Epryx usa iframe aqui;
  partindo do painel de secretaria, não é preciso.
- **Modelos e textos padrão exigem o iframe.** Nessas telas todos os controles de
  página são `javascript:infraAcaoPaginar(…)`: sem URL para seguir, o POST do
  form devolve página sem grade, e trocar itens-por-página não dispara requisição
  alguma (verificado com o monitor de rede). Paginar exige o JS da página rodar.
- **O coletor roda em `world: 'MAIN'`.** O mundo isolado, que é o padrão, não
  enxerga funções da página — `infraAcaoPaginar` seria invisível e a coleta
  traria só a primeira página **sem erro nenhum**. O coletor não usa `chrome.*`;
  se um dia usar, esta escolha quebra.
- **Preferências vêm do autocompletar**, uma requisição por tipo
  (`nomeAcao` = `minuta_cadastrar` / `processo_movimento_consultar` /
  `processo_intimacao_bloco`), sem paginação. Um único `hash`, extraído do HTML
  de qualquer tela de lista do painel, serve os três. A alternativa —
  passear pelos grupos de preferências — custava 6 requisições e passava por uma
  tela que lista **nome e login dos servidores do grupo**; o autocompletar não
  toca nesse dado.
- **Modelos vêm da grade, não do autocompletar.** O autocompletar
  (`modelo_matriz_padrao_auto_completar`) devolve 933 numa requisição, mas só
  existe com processo aberto e mistura modelos de todo o tribunal. A grade dá os
  ~180 **da unidade** — para um catálogo de unidade, a rota mais rica não é a
  mais adequada.

**Vínculos de ação preferencial: coletados, mas só como informação.**
`localizador_acao_preferencial_listar` é a única fonte que não é catálogo — não é
lista de nomes para sugerir, é **relação**: no vocabulário do PlanejoEproc, as
arestas verdes que a unidade já tem. Ela responde a `fetch` e **não pagina**
(devolve tudo, sem rodapé de registros), então custa uma requisição.

O consumo é deliberadamente tímido: um bloco de leitura no painel do localizador
("No Eproc, já atuam aqui"), que some quando não há o que dizer. **Não** gera
arestas no plano. A razão não é técnica — o parser é o mais fácil de todos —, é
de produto: o app existe para o usuário *desenhar* o fluxo, e materializar o
fluxo atual como arestas o transformaria em diagramador do que já está lá. Pode
vir a ser o uso certo; enquanto não for decidido, mostrar ao lado é reversível e
gerar não é.

**Escopo por unidade.** Chave `host::login::sigla`, lida ao vivo de
`#selInfraUnidades` e `#nav-profile`. Um host serve todas as varas do tribunal;
chavear só por host faria a coleta de uma unidade sobrescrever a da outra sem
nada denunciar a troca. A sigla exclui o **papel** de propósito: o mesmo usuário
aparece na mesma vara como "Gerente de Secretaria" e como "Usuário Automatizador",
e chavear pelo `value` do `<option>` criaria um catálogo por papel.

O catálogo do XLS (D-7) **continua existindo**. É o caminho de quem não pode usar
a coleta, e o app precisa seguir 100% offline. As sugestões leem a união dos dois,
com o da unidade vencendo em colisão.

**Sobre o Epryx.** O usuário tem permissão dos autores para reusar o código (o
`CLAUDE.md` afirmava o contrário e foi corrigido junto com esta decisão). Na
prática o que se aproveitou foi o **mapa** — quais telas expõem o quê, e as
armadilhas conhecidas —, não arquivos: o Epryx é JS clássico sobre globais e este
projeto é TS estrito em camadas. Duas conclusões dele foram contrariadas por
medição (o iframe no `localizador_orgao_listar`, e o "beco sem saída" do
`modelo_padrao_listar`), e uma foi confirmada (o iframe nas grades de modelos e
textos).

**Custo assumido.** A coleta depende de rotas e do DOM do Eproc, que mudam por
tribunal e por versão. A mitigação é degradação por fonte — cada uma tem status e
motivo próprios, e resultado parcial é sucesso — mais conferência de tela antes de
parsear, porque um hash gasto **não dá erro**: desvia para o Painel do Servidor,
que também tem `table.infraTable`. Quebra vai acontecer; o desenho existe para
que ela apareça como aviso, não como dado errado em silêncio.

**O que precisaria mudar para evoluir.** Se um usuário de outro tribunal reportar
desvio no `localizador_orgao_listar`, o caminho de volta é o iframe, que já existe
em `coletarGradePorIframe`. Preferências vêm sem código do Eproc (a tela não expõe
`num_id_form_personalizacao`): qualquer integração mais funda que autocompletar
precisará de outra rota. E se um dia os vínculos virarem arestas de verdade, o
dado já está no catálogo — falta só a decisão de produto e o consumidor.

---

## D-17 · A extensão verifica e avisa; baixar continua sendo decisão do usuário

**Decisão.** O alarme do service worker deixou de fazer pull. Ele consulta o
servidor, compara com o que há no silo (`diffSincronizacao`, que não escreve
nada) e, havendo diferença, **notifica**. Trazer os planos continua existindo
num lugar só: o botão "Baixar do servidor", no cabeçalho do editor. O popup
perdeu o botão "Sincronizar agora" — virou "Verificar agora" — e a preferência
`autoPush` foi removida junto com a `notificar`.

**Por que.** Um pull aplica a versão do servidor por cima do silo. O alarme não
tem como saber que a pessoa está no meio de uma alteração, e o D-13 tinha uma
resposta parcial para isso: com o editor aberto, delegava à aba. Só que
delegar não resolvia o problema — apenas mudava quem executava o mesmo pull.
A aba recarregava o plano ativo do storage e o que estivesse sendo escrito
naquele instante sumia. O usuário via o próprio trabalho desaparecer sem ter
clicado em nada, quinze minutos depois de começar.

Sincronização automática pressupõe que a máquina saiba resolver o conflito. Aqui
não há vetor de versão nem merge — a política é "o servidor manda" (D-9). Sob
essa política, a única aplicação segura é a que a pessoa pediu, sabendo o que
tem na tela. Automatizar o resto é automatizar a perda.

`autoPush` cai pelo mesmo argumento, com o sinal trocado: publicar sozinho
sobrescreve o trabalho de um colega em vez do próprio. Ele já nascia desligado
por isso; com o pull automático fora, manter só a metade perigosa não fazia
sentido. E `notificar` deixou de significar algo: a notificação passou a ser o
**único** resultado da verificação — desligá-la com o intervalo ligado seria
pedir para o worker acordar de hora em hora e não fazer nada.

Duas consequências de mecânica que valem registro:

- **O carimbo comparado vem do servidor**, não do relógio local
  (`SyncMapEntry.remotoAtualizadoEm`). Com `Date.now()` daqui, alguns segundos
  de diferença entre os dois relógios fariam a extensão anunciar mudança a cada
  verificação — e uma notificação que sempre aparece é uma notificação que o
  usuário desliga, perdendo junto os avisos verdadeiros. Por isso o `push`
  passou a ler `atualizadoEm` da resposta do `publicar`.
- **O resultado é persistido** (`planejoeproc:sync:pendente`). O worker MV3 é
  reciclado entre eventos: o que o alarme das 14h descobriu não existe mais na
  memória quando o popup abre às 14h05.

**O que precisaria mudar para evoluir.** Pull automático seguro pede o que o
D-13 já apontava e continua faltando: detecção de conflito de verdade. Com
`atualizadoEm` por plano dos dois lados — e agora há, dos dois lados — dá para
construir um "traga só o que não conflita com o que estou editando". Enquanto
esse cálculo não existir, verificar e avisar é a posição defensável. Um passo
intermediário barato: em vez da notificação do sistema, uma faixa dentro do
editor com um botão "baixar agora", para quem já está com a aba aberta.

---

## D-18 · "Apagar todos os planos" só existe no modo local

**Decisão.** O seletor de planos ganhou um "Apagar todos os planos" no rodapé,
e o `App` só passa o handler quando `sessao.tipo === 'local'`. A confirmação
não é um `window.confirm`: pede que o usuário digite `APAGAR`.

**Por que.** O modo local acumula lixo — plano de teste, cópia de cópia,
importação que deu errado — e apagar um a um pelo menu é trabalho manual sem
recompensa. Numa lotação a mesma ação seria outra coisa inteiramente: cada
exclusão vira tombstone e propaga ao servidor no envio seguinte, ou seja,
apagaria o trabalho da unidade inteira para todo mundo. A distância entre
"limpar meu navegador" e isso é grande demais para caber no mesmo botão, com o
mesmo rótulo, a um clique de distância.

O `APAGAR` digitado existe porque daqui não há desfazer **nem cópia remota**: o
modo local nunca envia nada. Um `confirm` está a um Enter distraído do
irreversível.

`excluirTodosPlanos()` percorre o índice em vez de varrer o storage por
prefixo, e isso é a parte que mais pede cuidado de quem for mexer:
`planejoeproc:` é prefixo de `planejoeproc:lot:<wsId>:`, então uma varredura
ingênua rodada no modo local levaria junto os planos de todas as lotações. Há
teste para exatamente esse caso.

**O que precisaria mudar para evoluir.** Se um dia fizer sentido esvaziar uma
lotação, é operação de servidor com confirmação própria e registro de quem fez
— não o mesmo botão com outra `sessao`.

---

## D-19 · Sessão de visualização é somente leitura de verdade

**Decisão.** Entrar numa lotação com o **código de leitura** trava a edição.
Antes, "visualização" significava só "não pode publicar": o usuário editava à
vontade e a alteração ficava no silo local dele. Agora nada altera o plano —
canvas, painéis, checklist e nome do plano ficam desabilitados, e a
persistência é desligada.

**Por que.** O rótulo dizia uma coisa e o app fazia outra. Quem recebe um
código de leitura entende que está olhando, não editando; a UI reforçava isso
com o selo "Visualização" e ainda assim aceitava tudo. O resultado eram
alterações que a pessoa achava que estavam valendo e que ninguém mais veria —
o pior dos dois mundos, porque nem editar de verdade ela estava, nem sabia
disso. E o primeiro "Baixar do servidor" sobrescrevia esse trabalho fantasma
sem aviso, porque o servidor manda (D-9).

**Onde a trava mora, e por que em dois lugares.** O guarda de verdade é a flag
`somenteLeitura` na store do canvas: toda mutação de conteúdo vira no-op e a
assinatura de persistência não agenda gravação. Esconder botão não é garantia —
atalho de teclado, modal já aberto quando a sessão trocou, ou um componente
novo que alguém esqueça de gatilhar passariam direto. A UI desabilita por cima
disso porque um campo que aceita digitação e descarta o texto é pior do que um
campo cinza.

Três coisas continuam liberadas de propósito, e a fronteira é "isto muda o
plano?":

- **Selecionar nó/aresta e abrir o detalhamento** — é como se *lê* o plano.
  O modal abre com os campos travados em vez de não abrir.
- **Trocar Orgânico/Diagrama** — é como o plano é desenhado na tela, não o que
  ele diz. Como a persistência está desligada, a escolha vive só naquela aba.
- **Salvar cópia, gerar checklist, catálogos do órgão e da unidade** — exportar
  é leitura, e os catálogos são globais ao navegador (D-7), não conteúdo da
  lotação de ninguém.

Dois detalhes que só aparecem rodando: a sessão de leitura **não** cria o plano
em branco de cortesia num silo vazio (seria a primeira escrita de um modo que
promete não escrever), e `flushPersist()` descarta em vez de gravar quando a
flag está ligada — senão um save agendado milissegundos antes da troca de
sessão ainda chegaria vivo ao disco.

**O que precisaria mudar para evoluir.** O pedido natural é "quero mexer na
minha cópia sem publicar". Isso não é afrouxar a trava: é um "Salvar como plano
local" que copia o plano da lotação para o silo local e abre lá, onde a pessoa
é dona. Enquanto isso não existir, o caminho é "Salvar cópia" e reabrir o JSON
no modo local.

---

## D-20 · Tutorial de primeira execução em slides ilustrados

**Decisão.** Na primeira vez que o editor carrega, abre um modal de 8 slides
percorrendo o caminho inteiro do produto: sincronizar com a unidade → criar dois
localizadores → conectar → tipo e resumo → recurso atrelado → balão de hover →
checklist. Cada slide tem um desenho, e o desenho é **ilustração**: o tutorial
não grava plano, não injeta dados em store nenhuma e não toca no catálogo. Fecha
por Concluir, Pular, X, Esc ou clique no scrim — todos marcam como visto — e
volta pelo "Ver tutorial", na barra lateral.

**Por que slides, e não um tour sobre a UI real.** O tour (balões apontando para
os botões de verdade, resto da tela escurecido) ensina onde as coisas ficam, mas
amarra o tutorial às posições atuais dos elementos: qualquer mexida no cabeçalho
desalinha um balão, e o sintoma é silencioso — ninguém tem teste de "o balão
aponta para o botão certo". Slides desenhados custam o acoplamento oposto, que é
mais barato: ficam desatualizados se o produto mudar, mas isso é revisão de
texto, não bug de layout.

**Por que as ilustrações reusam as classes CSS reais.** As cenas são montadas com
`.pj-node`, `.edge-label`, `.edge-tooltip`, `.subitem`, `.edge-swatch` — as
mesmas do app. Custo zero de bundle (o CSS já existe, e o `content` do Tailwind
já cobre `src/**/*.tsx`), fica idêntico ao produto e acompanha mudança de tema
sozinho. O que **não** dá para reusar são os componentes: `LocalizadorNode`
renderiza `<Handle>` e quebra fora do `ReactFlowProvider`, `PjEdge` chama
`useReactFlow()`, e o `react-select` do `LocalizadorNomeInput` portaliza o menu
em `zIndex: 60` — acima do `.modal` (51), ele escaparia por cima da moldura do
slide. Daí as cópias em HTML puro, com a lista de classes emprestadas anotada no
topo de `ilustracoes/pecas.tsx`: o acoplamento é aceitável, invisível não é.

**Onde os detalhes mordem.**

- **A flag é global ao navegador** (`planejoeproc:tutorial:visto`), fora de silo:
  `escopo.ts` devolve `null` sem sessão, e uma chave com escopo não conseguiria
  ser gravada em metade dos momentos em que faz sentido. Guarda `{ versao, em }`,
  não um booleano — a versão é o que permite reexibir um roteiro novo, e ela é
  constante própria, desacoplada do `package.json` (senão toda release
  reexibiria os slides).
- **Fica fora da allowlist do `chrome.storage.sync`.** A assimetria de erro
  aponta para `local`: não replicar custa rever 8 slides, com "Pular" a um
  clique; replicar mal custa um usuário novo que **nunca** vê o tutorial porque
  outro perfil o dispensou. E a cota do `sync` é apertada para as chaves que
  realmente doem se sumirem (D-14).
- **Abre no inicializador preguiçoso do `useState`, não num `useEffect`.**
  `main.tsx` só renderiza depois de `inicializarPlataforma()` e `getStorage()` é
  síncrono, então a flag já está legível no primeiro render. Com efeito, o editor
  apareceria por um quadro sem o tutorial e os slides cairiam na tela depois.
- **Marca ao fechar, nunca ao abrir.** Marcar só ao concluir faria de "Pular"
  uma promessa quebrada no boot seguinte; marcar na abertura sumiria com o
  tutorial em dev, porque o `StrictMode` roda o efeito duas vezes.
- **Cede a vez ao `CodigosLotacaoModal`.** Ele aparece exatamente no primeiro
  carregamento do editor de uma lotação recém-criada — o mesmo instante em que o
  tutorial quer abrir — e é o que não pode perder a disputa: scrim que não fecha
  e botão travado por checkbox, porque os códigos são exibidos uma única vez
  (D-8). A supressão é explícita (`podeAbrirAgora`), não por z-index nem por
  ordem de irmãos no JSX, que são contratos invisíveis.
- **Não se impõe em sessão de visualização** (D-19): o roteiro inteiro é sobre
  editar. Efeito colateral proposital — como a marca só é gravada ao fechar um
  modal aberto, a sessão de leitura nunca a grava, e quem entrar depois com o
  código de edição ainda ganha a abertura automática.
- **Sem `ModalShell` compartilhado.** Os nove modais do app divergem em coisas de
  verdade (o do checklist é impresso, o dos códigos tem scrim que não fecha), e
  este — bolinhas, três botões, corpo que troca — é o pior molde possível para
  extrair a abstração. Se a dedup vier, é commit próprio, e aí o tutorial já é o
  nono cliente.

**Junto veio uma correção no canvas:** `zoomOnDoubleClick={false}`. O duplo
clique passou a ter um efeito só — criar o localizador onde o cursor está —, que
é o gesto que o passo 3 ensina.

**O que precisaria mudar para evoluir.** Se o roteiro crescer muito, o modal vira
o lugar errado e o caminho é uma página de ajuda própria. Se a queixa for "vi os
slides mas travei na hora de fazer", o passo seguinte é o oposto do que foi
decidido aqui: um tour sobre a UI real, e aí vale medir antes. E se um dia
houver `@testing-library`, o `TutorialModal` ganha teste de render — hoje só a
lógica pura (`roteiro`, `navegacao`, `abertura`, a flag) é coberta.

---

## D-21 · Dobra da seta arrastável no modo Diagrama

**Decisão.** No modo Diagrama, o segmento central de cada seta é uma alça: o
usuário arrasta o cotovelo para onde quiser, e a posição vai para o plano em
`EdgeData.dobra`. Duplo clique na alça, ou o botão no painel da aresta,
restauram o automático. O modo Orgânico continua 100% calculado.

**Por que.**

- **A queixa é real e não tinha saída.** O `getSmoothStepPath` dobra sempre no
  meio geométrico; a própria biblioteca chama seu roteador de *"not as good as
  a real orthogonal edge routing, but good enough as a default"*. Em quadro
  cheio esse meio cai em cima de outro localizador, e a única correção
  disponível era mover os nós — ou seja, estragar o arranjo para consertar a
  seta.
- **Relativo, não coordenada absoluta.** Com absoluto, arrastar um localizador
  deixa a dobra parada no lugar antigo e a seta vira um zigue-zague; o usuário
  reajustaria a cada movimento. Guardando relativo, a dobra acompanha os nós, e
  o valor neutro é a ausência do campo — o que faz de "restaurar automático" um
  simples apagar, sem número mágico.
- **Duas unidades, uma por eixo, e é de propósito.** Qual eixo dobra depende de
  onde os nós estão: destino folgadamente à direita → segmento vertical, que
  anda no x; caso contrário → horizontal, que anda no y.
  - No **x** o campo é uma **fração** do vão entre as alças. O vão é
    estritamente positivo por construção (é a própria condição que escolhe esse
    ramo), a fração escala quando o usuário afasta os nós, e 0.5 coincide
    exatamente com o `getEdgeCenter` da lib.
  - No **y** é um **desvio** a partir da linha média. Fração aqui seria um bug:
    o caso que mais pede o ajuste é a seta que volta para trás entre dois nós
    **na mesma altura**, onde o vão de referência é zero e nenhuma fração
    significaria coisa alguma — arrastar não moveria nada.
  Os nomes dos campos (`fracaoX`, `desvioY`) dizem a unidade, porque um
  `{ x, y }` faria todo leitor futuro assumir a mesma nos dois e escrever o bug
  de novo.
- **O eixo ocioso é preservado**, não apagado: mover um localizador para o outro
  lado troca a orientação, e desfazer o movimento tem que trazer o ajuste
  antigo de volta.
- **`centerX`/`centerY` em vez de roteador próprio.** O `getSmoothStepPath` já
  aceita esses dois parâmetros; escrever um roteador ortogonal nosso (ou trazer
  `elkjs`/`dagre`, que são dependência nova e peso de bundle) seria pagar caro
  por algo que a lib entrega num argumento. Passamos **só o eixo ativo**: o
  `getPoints` devolve `centerX` e `centerY` como `labelX`/`labelY`
  independentemente do split que escolheu, então mandar o eixo ocioso não
  mudaria o caminho mas faria o rótulo pular.
- **Segmento, não waypoints livres.** Pontos arbitrários dão mais liberdade e
  muito mais superfície: criar/remover ponto, ordenar, migrar quando um handle
  muda de lado. O gesto do Miro — agarrar o cotovelo — resolve a queixa inteira
  com um número por eixo.
- **É conteúdo do plano, então respeita o D-19.** Ao contrário do `flowMode`,
  que é só como o plano é desenhado e continua livre em visualização, a dobra
  entra na guarda de somente leitura como qualquer outra mutação.
- **Sem bump de `SCHEMA_VERSION`.** O campo é opcional; `version: z.literal(1)`
  rejeitaria qualquer outro número e mandaria para o backup todo plano já
  gravado. Mesmo raciocínio do D-10.
- **Definir a dobra é gesto só de ponteiro, e isso é assumido.** O CLAUDE.md
  pede WCAG AA, e aqui a saída é que o ajuste é refinamento cosmético com um
  default sempre utilizável — nenhuma informação ou capacidade se perde sem
  ele —, enquanto **desfazer** tem caminho acessível: o botão no painel da
  aresta.

**Junto vieram duas limpezas.** `PjEdge` lia o modo de
`document.body.dataset.flowMode`, hack herdado do BETA_2 que o próprio
comentário do arquivo marcava para troca. Um atributo escrito fora do React não
dispara re-render, e a alça precisa aparecer no instante em que o modo muda —
agora o modo vem da store, e o `useEffect` que escrevia o dataset em `App.tsx`
saiu (nada mais o lia; o CSS nunca usou).

E o `onDoubleClick` do `FlowCanvas` passou a exigir que o alvo seja o próprio
pane. Ele mora no `<div>` wrapper, então recebia o duplo clique de qualquer
descendente: dar dois cliques num nó ou numa aresta **já criava um localizador
solto por baixo**. O bug é anterior a esta mudança, mas o reset da dobra por
duplo clique passaria por cima dele, então foi consertado na origem em vez de
contornado.

**O que precisaria mudar para evoluir.** Se o localizador ganhar handles nos
quatro lados, `features/canvas/dobra.ts` precisa ser revisto junto: ele replica
o `getPoints` do ReactFlow apenas para o caso de handles opostos, que é o único
que o app produz hoje — há teste de contrato com a lib exatamente para isso
aparecer como falha, e não como seta torta na tela. Se a queixa virar "quero
desviar de dois obstáculos na mesma seta", aí sim o caminho é waypoints livres,
e o campo `dobra` migra para uma lista de pontos. E quando houver undo/redo, o
arrasto já está preparado: ele commita uma vez, no soltar, não a cada
movimento.

---

## D-22 · Flags do localizador viram lista do plano, definida pelo usuário

**Decisão.** As quatro flags fixas em código (`T` Trabalhado, `E` Espera, `G`
Gatilho, `F` Fixo de fluxo) viram uma lista editável que mora **dentro do plano**
(`Plano.flags`), e o nó passa a guardar **ids** (`LocalizadorData.flags:
string[]`) em vez de um mapa de quatro booleanos. Cada item tem sigla, rótulo e
uma cor de uma paleta de oito. Plano novo nasce só com **Espera** e **Fixo de
fluxo**. Marcar um localizador passa a ter uma função além do enfeite: a barra
lateral realça no canvas o que aquela flag trabalha. `SCHEMA_VERSION` vai a
**2**, com migração v1→v2 embutida no `PlanoSchema`.

**Por que.**

- **A pergunta real é "quem trabalha isto".** As quatro flags eram decorativas —
  nada no app lia `flags`: nem o checklist, nem a sincronização, nem as
  estatísticas. O que o usuário automatizador precisa marcar é o recorte do
  trabalho da unidade, e esse recorte muda de vara para vara: umas separam por
  **setor** (Cálculo, Triagem, Expedição), outras, menores, por **servidor**
  nomeado. Uma tabela fixa em código não tem como acertar isso.
- **Setor e servidor são o mesmo tipo de marcador, numa lista plana.** A
  hierarquia "servidores dentro de um setor" foi considerada e descartada: cada
  unidade escolhe **um** dos dois eixos, não os dois ao mesmo tempo, então a
  hierarquia pagaria em UI e em regras de herança (mover alguém de setor, remover
  um setor com gente dentro) por um poder que ninguém pediu.
- **Dentro do plano, não numa chave global do navegador.** É a diferença para o
  catálogo do órgão (D-7), e a razão é a direção oposta: o catálogo é uma
  propriedade do usuário que deve valer para todos os planos, enquanto a lista de
  setores é vocabulário **daquele desenho**, e o plano é a unidade de
  compartilhamento — exportado em JSON ou publicado numa lotação. Global, o plano
  chegaria no colega cheio de chips órfãos apontando para ids que a máquina dele
  nunca viu. O custo aceito é a duplicação: dois planos da mesma vara mantêm
  listas independentes. Cabe, porque a lista tem uma dúzia de itens, não
  centenas como o catálogo.
- **O nó guarda id, não rótulo.** Renomear "Cálculo" para "Setor de Cálculo" ou
  trocar a cor não pode desfazer marcação nenhuma. Só remover o marcador faz
  isso — e aí a remoção limpa os nós na mesma ação, para não deixar id órfão que
  voltaria a valer se alguém recriasse uma flag com o mesmo id.
- **`Trabalhado` e `Gatilho` saem dos padrões, mas não dos planos que os usam.**
  "Trabalhado" ficou redundante — um localizador marcado com um setor **é** um
  localizador trabalhado —, e "Gatilho" colide com o gatilho da ATP, que é
  conceito de aresta e tem os 9 tipos de `selTipoControle` atrás. Mas apagá-los
  de planos existentes seria perder trabalho em silêncio, então a migração os
  recria como marcadores comuns **quando algum nó os usa**, prontos para o
  usuário remover.
- **A migração mora dentro do `PlanoSchema`, não nos chamadores.**
  `PlanoSchema.safeParse` é chamado em sete pontos, e um deles — `loadPlano` —
  manda para a quarentena tudo que não valida. Um schema que apenas rejeitasse a
  v1 não daria erro nenhum: daria todo plano já salvo sumindo da tela. Com
  `z.union([PlanoV2Schema, PlanoV1Schema.transform(migrar)])`, os sete pontos
  herdam a migração sem uma linha de mudança, `PlanoBundleSchema` inclusive.
- **Cor é índice, não valor.** O domínio guarda `1..8`; a cor real mora em
  `.flag-cor-N` no CSS. Assim o domínio continua sem saber de apresentação e o
  tema resolve claro/escuro num lugar só. As quatro primeiras são exatamente as
  cores históricas de T/E/G/F, para que um plano migrado não mude de aparência.
- **Realçar, não filtrar de verdade.** O que está fora do setor escolhido recua
  em opacidade, mas continua na tela e clicável: um fluxo com metade dos nós
  escondidos vira um grafo com arestas saindo para o nada. E `filtroFlags` **não
  é persistido** — é ajuste desta aba, como o zoom. Gravá-lo faria "olhar o
  trabalho do Setor de Cálculo" virar alteração no plano da unidade inteira, e o
  realce continua valendo em sessão de visualização (D-19) justamente porque
  olhar não é editar.

**O protótipo diverge a partir daqui.** O `PlanejoEproc__BETA_2.html.html` é
declarado fonte da verdade do domínio no CLAUDE.md e mantém a tabela de quatro
flags fixas. Neste ponto ele está congelado: não vale a pena retroportar, e quem
comparar os dois deve tratar o app como o corrente.

**O que precisaria mudar para evoluir.** Se aparecer o pedido de "checklist por
setor" — entregar a cada um a sua parte do que falta criar no Eproc —, o lugar é
`features/checklist/derive.ts`, que hoje ignora `flags` por completo e agrupa só
por categoria de subitem; a marcação já está lá, é trabalho de apresentação. Se
o pedido for contagem de pendências por setor no cabeçalho, o cálculo do `stats`
em `App.tsx` é o ponto. E se a duplicação entre planos da mesma vara incomodar
de verdade, o caminho **não** é mudar o escopo: é um botão de "copiar setores de
outro plano", mantendo a lista dentro de cada plano.

---

## D-23 · Localizadores de sistema entram marcados, em vez de filtrados

> **Emenda ao [D-7](#d-7--catálogo-do-órgão-é-global-por-navegador-fora-do-plano)**,
> e vale igualmente para o caminho do D-16.

**Decisão.** Os localizadores com `Localizador Sistema = Sim` **entram** nos dois
catálogos — o do XLS e o lido da unidade — e aparecem na autocomplete, marcados
como de sistema. Não há opt-in, checkbox nem filtro para escondê-los: o destaque
substitui o filtro. A marca viaja do catálogo até o nó do plano
(`LocalizadorData.sistema`) e é visível em quatro lugares — badge âmbar na lista
de sugestões, contagem no resumo das duas importações, linha explicativa no
painel do nó e faixa âmbar à esquerda no nó do canvas.

**Por que.** O D-7 filtrava porque "sugeri-los seria contraproducente" para um
app que existe para incentivar fluxos próprios. Medido contra um export real, o
custo do argumento aparece: **188 de 365** itens sumiam. E o argumento confundia
duas coisas — *criar* um localizador de sistema (o usuário não cria, e nem
deveria) e *desenhar um fluxo que passa por ele* (o que acontece o tempo todo:
os processos entram e saem dos localizadores padrão do Eproc). Quem desenhava
esse trecho digitava o nome à mão, sem sugestão, sem descrição e sem o app saber
que aquele localizador já existe no Eproc — exatamente o dado que o catálogo
existe para trazer.

Nenhum bump de versão acompanha a mudança. `LocalizadorOrgao.sistema` e
`LocalizadorData.sistema` são **opcionais** de propósito: catálogos e planos já
gravados não têm o campo, e exigi-lo os reprovaria no `safeParse` — que, nos dois
casos, significa mandar para a quarentena o dado do usuário. `CatalogoOrgao`
segue na v1 e `SCHEMA_VERSION` na v2, sem migração.

A marca no nó **não** é `ja_criado` de outro nome. `ja_criado` é um checkbox do
usuário e sobrevive à digitação livre; `sistema` é fato sobre o catálogo e é
apagado quando o nome é editado à mão, senão a faixa âmbar continuaria afirmando
algo sobre um nome que já não é o do catálogo.

**Localizador de sistema sai do eixo `ja_criado` por inteiro.** Não recebe a
marca ao ser escolhido do catálogo, não mostra borda verde nem o "certinho" no
canto, não expõe o checkbox "Já existe no Eproc" no painel, e **não entra no
checklist**. A razão é que as duas respostas daquele eixo são falsas para ele:
desmarcado afirma que falta criá-lo, marcado afirma que alguém o criou, e ele
simplesmente está lá em toda unidade. O efeito colateral que isso evita é o pior
dos dois: incluído, ele apareceria no checklist — que é a lista do que a
secretaria precisa configurar — como tarefa pendente, puxando a contagem de
progresso para baixo por algo que ninguém vai fazer. Ele continua nomeando as
pontas das arestas no checklist, porque ali é contexto do fluxo, não tarefa.

**Custo assumido.** A lista de sugestões praticamente dobra. A mitigação é a
ordenação — os da unidade primeiro, os de sistema depois, alfabéticos dentro de
cada grupo, a mesma forma que `useSugestoesSubitem` já usava para itens de outro
órgão. Quem digita filtra antes de chegar ao fim da lista; quem rola vê primeiro
o que a unidade criou.

**O que precisaria mudar para evoluir.** Se a lista incomodar mesmo assim, o
próximo passo é um filtro na autocomplete (mostrar/esconder os de sistema), não
voltar a filtrar na importação: o dado gravado passa a ser o conjunto completo, e
esconder na apresentação é reversível — não importar não é. Se o Eproc passar a
distinguir mais de duas categorias de localizador, `sistema: boolean` vira um
campo de categoria, e os quatro pontos de destaque leem dele.

---

## D-24 · Regra de ATP/Preferência vira recurso da aresta

**Decisão.** `AtpRule` e `PrefRule` saem de `EdgeData` e passam a viver dentro de
um `Subitem`, discriminadas pela `categoria` que já existia (`Regra de ATP` /
`Preferência`). Com isso uma aresta comporta **quantas regras o usuário quiser** —
duas ATPs, ou uma ATP e uma preferência —, e o botão "Detalhar" deixa de ser um
só no topo do painel para virar um por recurso. `SCHEMA_VERSION` vai a 3, com
migração.

Três coisas **não** mudam, e é isso que mantém a mudança barata:

- **`kind` continua sendo escolha do usuário e mandando na cor da aresta.** A
  alternativa — derivar o traço das regras presentes — foi considerada e
  descartada: uma transição com duas ATPs e uma preferência ainda tem um caráter
  dominante, e quem sabe qual é é quem está desenhando o fluxo, não o app
  contando campos. `PjEdge`, `KIND_LABELS` e o seletor de três swatches ficam
  intactos.
- **O clique único para detalhar sobrevive.** Enquanto não existe recurso da
  categoria correspondente ao `kind`, o painel mostra o mesmo botão largo de
  antes; ele cria a regra e abre o modal de uma vez. A lista só cresce quando o
  usuário pede a segunda.
- **`implantar` continua sendo o portão do checklist.** Recurso-regra sem a caixa
  marcada não aparece lá — é o que a caixa sempre significou.

**Por que.** O modelo antigo dizia que uma transição tem *uma* automação, e o
Eproc não diz isso. O sintoma já estava no próprio app: as categorias `Regra de
ATP` e `Preferência` existiam na lista "Recursos atrelados" desde o começo, então
o usuário que precisava de uma segunda regra já a escrevia lá — só que como nome
solto com checkbox, sem gatilho, sem filtros, sem ação, e sem entrar detalhada no
checklist. A modelagem existia na cabeça do usuário e não no plano.

**A regra perde `nome` e `ja_criado`; os dois são do recurso.** Manter cópias
deixaria dois campos para a mesma coisa — um na linha da lista, outro no modal —,
e eles divergiriam no primeiro descuido: o checkbox da linha e o do checklist
mexem no do recurso e só nele, então a cópia da regra envelheceria calada.
Consequência direta: `hasAtpDetail` / `hasPrefDetail` deixam de contar os dois, o
que é mais correto do que era — um recurso batizado, ou marcado como já criado,
ainda não é um recurso modelado.

**O checklist agrupa por número de regras.** Antes, os recursos comuns da aresta
ficavam aninhados como subitens da regra. Com duas ou mais regras não há a quem
pendurá-los sem inventar um vínculo que o usuário nunca declarou, então: com uma
regra só, o aninhamento é o de sempre; com duas ou mais, as regras viram itens
irmãos e os recursos comuns vão para as próprias seções, com o contexto
`"L1 → L2"` — exatamente a saída que já existia quando nenhuma regra pedia
implantação. Como a migração produz no máximo uma regra por aresta, nenhum plano
existente vê diferença.

`toggleEdgeRuleCreated` some da store. Regra e recurso comum são o mesmo subitem
agora, e `toggleSubitemCreated` dá conta dos dois.

**Virar Manual passou a pedir confirmação.** O gesto sempre zerou `subitems`, mas
antes a regra sobrevivia em `EdgeData.atp` e só ficava escondida. Agora ele apaga
modelagem de verdade.

**As formas v1 e v2 do schema foram congeladas.** Isto não é zelo: `PlanoV1Schema`
reusava o `EdgeSchema` **corrente**, de modo que toda mudança na aresta mudava em
silêncio o formato antigo que ele aceitava. Na v3 isso reprovaria plano v1 real —
e reprovar, no `loadPlano`, significa mandar o plano do usuário para a quarentena.
Cada versão passada agora tem cópia própria do schema da aresta, e as migrações
se encadeiam (v1 → v2 → v3), cada passo com teste seu.

**O que precisaria mudar para evoluir.** Se um dia fizer sentido dizer *qual*
recurso pertence a *qual* regra numa aresta com várias, o caminho é um campo de
vínculo no `Subitem` (o id da regra dona), não voltar a aninhar por adivinhação.
E se o `kind` passar a incomodar como campo redundante, a pergunta a responder
antes é o que a aresta mista deve parecer no canvas — a resposta a essa pergunta
é que autoriza derivá-lo.

---

## D-25 · Catálogo consultável, com anotações do usuário

**Decisão.** O modal "Catálogo órgão" deixa de ser só a tela de importar XLS e
passa a **listar todos os recursos mapeados**, em quatro abas — Localizadores,
Preferências, Modelos, Textos padrão — com busca. Cada linha abre dois campos
livres: **descrição** e **orientações de uso**. As anotações moram numa chave
própria do navegador, fora dos dois catálogos.

**Por que listar.** O app já conhecia os quatro tipos — os três últimos vêm da
sincronização com a unidade (D-16) —, mas eles só existiam como sugestão de
autocomplete dentro de um campo de texto. Não havia como responder "o que a
unidade tem?" sem começar a digitar um nome no lugar certo. O modal mostrava
apenas um contador de localizadores, ignorando a lista que já tinha em mãos.

As abas leem exatamente os mesmos hooks que alimentam a autocomplete —
`useSugestoesLocalizador` e `useSugestoesSubitem`. Uma segunda régua de união e
ordenação seria uma segunda verdade sobre o mesmo dado, livre para divergir da
primeira; deste jeito, o que se vê no catálogo é o que vai ser sugerido no painel.

**Por que anotar, e por que fora do catálogo.** O catálogo diz *o que existe*; a
anotação diz *o que fazer com aquilo* — para que serve este modelo, quando usar
aquela preferência, com o que não confundir. É conhecimento da secretaria, não do
Eproc, e nenhuma coleta traz. Guardá-la dentro de `CatalogoOrgao` ou
`CatalogoUnidade` a faria durar até a próxima atualização, porque reimportar o
XLS e ressincronizar **sobrescrevem o catálogo inteiro**. Chave separada, e o
"Limpar" do XLS diz explicitamente que as anotações ficam.

**Chaveada por nome, não por id.** Não há id para usar: o XLS não traz um id
estável e `eprocId` é opcional nos itens coletados. Para localizador a
canonização é `semDecoracao` — a mesma que `unirSugestoes` usa para deduplicar os
dois catálogos e que casa `📝 Minutar` com `MINUTAR`. Usar outra régua faria o app
discordar de si mesmo sobre o que é "o mesmo localizador". Para os outros três a
canonização é mais tímida (caixa e espaço, só): nomes de modelo e texto padrão se
distinguem por pontuação e acento com frequência demais para colapsá-los.

**Anotação esvaziada é anotação apagada**, e não registro em branco — senão o
storage acumularia chaves mortas e o catálogo marcaria como "anotado" um recurso
sem nada escrito.

**O que ficou de fora.** *Criar* no catálogo um recurso que ainda não existe no
Eproc — um modelo a redigir, uma preferência a cadastrar. É o passo natural
seguinte, mas muda o que o catálogo é: hoje ele é o retrato do que está lá, e a
lista de recursos a criar já tem lugar próprio, que é o checklist. Decidir antes
de codar, como no item análogo do D-16.

**O que precisaria mudar para evoluir.** A lista não é virtualizada, e não
precisa: 365 localizadores é o pior caso medido (D-23) e a busca corta antes. Se
o catálogo crescer uma ordem de grandeza, virtualizar a lista é mudança local,
sem dependência nova. Se a anotação passar a valer entre pessoas da mesma
unidade, ela precisa viajar na sincronização por lotação — e aí a chave por nome
vira acerto, não acaso: é o único identificador que duas máquinas compartilham.

---

## D-26 · Setores passam a ser da unidade, com tela geral

> **Emenda ao [D-22](#d-22--flags-do-localizador-viram-lista-do-plano-definida-pelo-usuário)**,
> que decidiu o contrário. Leia os dois: o D-22 continua explicando *o que* o
> marcador é, e este muda apenas *de quem ele é*.

**Decisão.** A lista de setores deixa de ser do plano e passa a ser da
**unidade** — uma chave por escopo de armazenamento (`planejoeproc:setores` no
modo local, `planejoeproc:lot:<wsId>:setores` na lotação), ao lado do índice de
planos. `Plano.flags` **continua existindo**, agora como retrato gravado junto do
plano, e é o que faz a lista viajar no JSON exportado e na publicação. Um modal
de duas colunas passa a responder "o que este setor trabalha?" listando, por
setor, os localizadores marcados em **todos** os planos do silo. Sem bump de
`SCHEMA_VERSION` e sem migração de plano.

**Por que.**

- **A pergunta que o usuário faz atravessa planos.** "O que o Setor de Cálculo
  trabalha nesta unidade?" não tem resposta enquanto a lista for vocabulário de
  um desenho só: sem id compartilhado entre planos, não há o que cruzar. Era uma
  tela de gerenciamento que faltava, e ela exige a identidade compartilhada —
  não é apresentação em cima do que já existia.
- **O D-22 previu a duplicação e errou o remédio.** Ele registrou que "dois
  planos da mesma vara mantêm listas independentes" como custo aceito, e apontou
  "copiar setores de outro plano" como saída caso incomodasse. Copiar resolve o
  digitar de novo, não o cruzar: duas cópias com ids diferentes continuam sendo
  dois setores para qualquer consulta. O D-22 escreveu aquilo sem o requisito da
  tela geral em vista.
- **A unidade é o silo, não a chave do Eproc.** `UnidadeEproc.chave` (D-16) é
  `host::login::sigla` — inclui o login, existe só depois de sincronizar com o
  Eproc, e não é compartilhada entre colegas. O silo, sim: é exatamente o
  conjunto de planos que a tela varre, e numa lotação já é a unidade que as
  pessoas dividem. Reusar `prefixo()` fez o isolamento continuar sendo
  estrutural, como no D-9 — entrar em outra lotação nunca vê os setores da
  anterior.
- **Sem bump de schema, porque o plano continua levando uma cópia.** Tirar
  `flags` do plano exigiria `SCHEMA_VERSION = 4` e entregaria, ao colega que
  recebe o plano publicado, um desenho cheio de chips órfãos até ele recadastrar
  a lista à mão. Mantido como retrato, o campo tem uso novo: **é por ele que a
  lista se propaga**. `consolidarSetores` absorve, na lista da unidade, todo
  setor desconhecido que chega dentro de um plano — importado de arquivo ou
  baixado do servidor. Nenhum endpoint novo no Apps Script.
- **Uma função só faz a migração e a absorção**, porque são o mesmo trabalho.
  Na primeira execução não há chave de setores e cada plano traz a lista que era
  dele; depois, o que chega são planos de fora. Nos dois casos a operação é
  fundir por rótulo normalizado e remapear as marcações dos nós. Ela é idempotente
  e **só grava quando algo mudou** — reescrever plano à toa carimbaria
  `atualizadoEm` no índice e faria a publicação seguinte anunciar mudança em
  tudo.
- **Fusão por rótulo, e o preexistente sobrevive.** "Setor de Cálculo" e "SETOR
  DE CALCULO" viram um setor só, com o id, o rótulo e a cor de quem já estava
  aqui: um plano que chega de fora não repinta os chips de quem o abriu. Os ids
  fixos `flag-espera`/`flag-fixo` casam por id antes disso, então continuam
  valendo mesmo com o rótulo editado.
- **Remover um setor varre o silo inteiro.** O motivo é o do D-22 — id órfão não
  aparece no chip, mas voltaria a valer se alguém reaproveitasse o id —, só que
  agora "todos os nós" quer dizer todos os planos. O plano aberto passa pela
  store do canvas, e não por `sobrescreverPlano`: ele pode ter edição ainda não
  gravada, e escrever por baixo dele a perderia no save seguinte.
- **Em visualização, calcula e não grava.** A consolidação roda igual numa sessão
  de leitura (D-19), mas em memória: ver quem trabalha o quê é inofensivo,
  consolidar a lista da lotação de outra pessoa seria a primeira escrita de um
  modo que promete não escrever.

**O que continua valendo do D-22.** A lista é plana — setor e servidor são o
mesmo tipo de marcador, sem hierarquia. O nó guarda id, não rótulo. Cor é índice
`1..8`, resolvido em `.flag-cor-N` no CSS. Realçar não é filtrar, e `filtroFlags`
não é persistido.

**Custo assumido.** A lista da unidade **absorve** os setores de todo plano que
chega de fora, então um plano de outra vara pode engordá-la com vocabulário
alheio. É o preço de a propagação entre colegas não custar endpoint novo, e a
lista é editável — o que sobra, o usuário remove. O outro custo é a varredura de
todos os planos do silo a cada entrada e a cada importação; são dezenas de
planos, leitura síncrona, e um marcador de "já consolidei" não evitaria a
varredura seguinte, que existe justamente para absorver o que chegou depois.

**O que precisaria mudar para evoluir.** As três coisas que ficaram fora da tela
por serem outra decisão, não continuação: **pular** da linha do inventário para o
nó no canvas (trocar de plano e selecionar — reusa `onSwitchPlano` e
`setSelectedId`); **editar a marcação ali mesmo**, que exige gravar em plano que
não é o ativo; e **pendências por setor**, o "checklist por setor" que o D-22
antecipou, cujo lugar é `features/checklist/derive.ts`. Se um dia a lista
precisar ser a mesma entre pessoas da lotação **sem** depender de alguém publicar
um plano, ela vira um campo próprio do payload de sincronização — e aí o Apps
Script muda junto.

---

## D-27 · A regra de ATP espelha a tela de cadastro do Eproc

> **Substitui o [D-3](#d-3--condicoes-da-atp-é-textarea-livre) e o
> [D-4](#d-4--ação-da-atp-cindida-em-código--descrição-livre), e encerra o
> [D-2](#d-2--filtros-opcionais-bloco-3-do-eproc--ui-mostra-subset-tipo-comporta-o-todo).**
> O D-1 (assunto é texto livre) continua valendo, pelo mesmo motivo de sempre.

**Decisão.** O "Detalhar ATP" passa a ter os três blocos da tela *Cadastrar Nova
Regra de ATP* (`automatizar_localizadores_novo`), com os mesmos rótulos: **Regras**
(origem, destino, comportamento do localizador de origem, tipo de controle e seus
campos), **Executar Ação** (zero ou mais ações programadas, cada uma com os
parâmetros do seu tipo e o localizador de erro) e **Filtros Opcionais**. Os campos
livres `condicoes` e `acao` deixam de existir; sobra `observacoes`.
`SCHEMA_VERSION` vai a 4, com migração.

A tela foi levantada em 02/10/2026 no eproc1g/TJMG, somente leitura, percorrendo
os 9 tipos de controle e as 24 ações.

**Por que.** O modal anterior saiu do protótipo e de listas soltas, e divergia da
tela em pontos que faziam o plano mentir para quem ia cadastrar:

- O gatilho "Por Data" guardava `data` + `periodicidadeDias`. No Eproc não existe
  periodicidade em dias: são quatro modos (todos os dias, data específica, dia do
  mês, dia da semana).
- "Por Tempo no Localizador" e "na Situação" não tinham *contar apenas dias úteis*;
  "Por Ação Manual", "Por Documento" e "Por Tipo de Petição" não tinham campo
  nenhum.
- A ação era um código e um texto. No Eproc ela é opcional, pode ser várias em
  ordem, e cada tipo tem parâmetros próprios — a citação por mandado tem doze.
- Dos mais de quarenta filtros, o modal mostrava três e mandava o resto para um
  textarea.
- Não havia o *Comportamento do Localizador ORIGEM*, que é o que decide se o
  processo sai da origem ou só ganha o destino.

**Descritores, e não um componente por campo.** As ações e os filtros são dado
puro em `domain/atp/` (`ACOES_PROGRAMADAS`, `FILTROS_DEF`), e a UI tem um
renderizador só (`CampoDinamico`). O checklist lê os mesmos descritores. Campo
novo no Eproc é uma linha a mais no descritor, sem tocar em React nem no schema.
O gatilho ficou de fora disso de propósito: são nove variantes fixas, tipadas como
união discriminada, e um descritor ali trocaria checagem de tipo por indireção.

**As chaves gravadas são os ids dos campos do Eproc** (`PrazoCMA`,
`selClassesJudiciaisMultiplo`). Evita inventar nome para o que o sistema já
nomeou e mantém o plano alinhado com a tela.

**O schema valida a forma, não a lista de chaves.** Parâmetros e filtros são
`z.record`. Validar chave por chave faria um plano gravado hoje ir para a
quarentena no dia em que o Eproc renomear um campo e o descritor acompanhar. Pelo
mesmo motivo, código de ação, filtro ou opção que o build não conhece continua
aparecendo — como veio —, em vez de sumir.

**Filtros começam vazios.** A tela do Eproc mostra todos de uma vez; aqui o
usuário adiciona os que a regra usa. O plano é lido por quem vai cadastrar, e
quarenta campos em branco em volta dos três que importam é ruído. Os grupos do
seletor ("Processo", "Partes"…) não existem no Eproc: são só organização.

**O que não é embutido no build, e vira campo de digitação com sugestão:**

- *Dado da unidade ou do tribunal* — localizadores, preferências de unidade,
  modelos, juízo, classificador por conteúdo, assinante, órgão de destino do
  lembrete, subseção, remessa. O build é o mesmo para todo mundo; a lista de uma
  vara (e nome de servidor) não pode ir nele. Localizador, modelo e preferência
  são sugeridos a partir do plano aberto e do catálogo sincronizado (D-16).
- *Grande demais para o ganho* — assunto (D-1), precedente, entidade, órgão de
  origem.
- *Tipos de documento* (760 itens) — não está em `listas_json/` e não foi
  capturado. É o único catálogo geral que ficou de fora por falta de coleta, não
  por decisão; entra quando alguém exportar a lista.

**Deliberadamente não modelado.** *Aplicar regra em processo específico* (número
de processo é dado real, não plano); ~~múltiplos localizadores de origem ou destino
(o grafo já expressa: são mais arestas)~~ — entraram no D-42; grupo e prioridade da regra (são da
listagem, não do cadastro).

**"Nome da regra" continua**, embora o Eproc identifique a regra por número: o
nome é do recurso (D-24) e é o que o checklist lista. O modal diz isso ao lado do
campo. Só o tipo "Por Ação Manual" tem nome no Eproc ("Descrição da Regra"), e
esse é campo do gatilho.

**Sim/Não tem três estados.** No Eproc são selects com padrão; aqui o campo começa
em "—". No plano, "não decidi" é diferente de "Não", e o checklist só lista o que
foi decidido.

**A migração não descarta nada.** Gatilho, código da ação e os três filtros vão
para o lugar novo. O que não tem lugar — `acao`, `condicoes`, periodicidade
diferente de um dia, situações além da primeira — vai para Observações com
rótulo. "A cada 1 dia" vira "Todos os dias", que é o que significava. A forma v3
do schema foi congelada, como manda o D-24.

**Custo assumido.** Os rótulos, códigos e parâmetros são um retrato de uma
instalação (TJMG, 1º grau) num dia. Outro tribunal pode ter ações a mais ou a
menos; o app continua abrindo o plano, mas o descritor precisa de manutenção
manual. Os códigos do dia da semana são nossos, não os do Eproc — não foram
levantados.

**O que precisaria mudar para evoluir.** Para importar regras já cadastradas
(fora do roadmap), o caminho é um parser em `infra/eproc/` que produza `AtpRule`
— as chaves já são as do Eproc. Para acompanhar mudanças da tela sem depender de
alguém notar, um coletor que leia o formulário e compare com os descritores. E se
a lista de filtros "comuns" ficar clara com o uso, o seletor pode abrir com eles
já adicionados.

---

## D-28 · Ações preferenciais planejadas moram no nó, ao lado das do Eproc

> **Emenda ao [D-16](#d-16--catálogo-lido-direto-da-unidade-no-eproc)**: o bloco
> "Ações Preferenciais Vinculadas" deixa de ser só informação.

**Decisão.** O localizador ganha `acoesPreferenciais?: AcaoPreferencialPlanejada[]`
— preferências que o usuário quer que atuem ali, cada uma com ✓ de "já vinculada
no Eproc". O bloco do painel junta três origens numa lista só, cada linha com
selo próprio: **Eproc** (o que a sincronização trouxe, só leitura), **Planejada**
(editável) e **ATP manual** (regras de ATP com tipo de controle "Por Ação Manual"
nas arestas que **saem** do localizador, derivadas e nunca gravadas). Cada
planejada vira tarefa numa seção nova do checklist, "Ação preferencial", com o
localizador como contexto. Sem bump: o campo é opcional, como o `sistema` do
D-23.

**Por que no nó, e não na aresta.** O vínculo do Eproc é entre uma preferência e
o localizador onde ela aparece para quem trabalha a fila. Até aqui a única forma
de planejá-lo era desenhar uma aresta verde, que diz outra coisa — "esta
preferência leva o processo de A para B". As duas continuam existindo e não se
substituem: a preferência que *move* é recurso da aresta (D-24); a que está
*disponível* no localizador é ação preferencial do nó.

**Por que a ATP manual entra na mesma lista.** No Eproc, a regra "Por Ação
Manual" só roda quando um servidor a aciona estando no localizador de origem — o
próprio cadastro tem a opção "ação preferencial na capa". Para quem trabalha a
fila ela é indistinguível de uma ação preferencial. Derivada, e não copiada, para
que a regra tenha um lugar só: a aresta. Clicar na linha abre a transição.

**Planejada e Eproc com o mesmo nome aparecem uma vez.** A régua é a da anotação
de preferência (caixa e espaço, D-25). A linha fica como planejada, com selo
"Planejada · Eproc", e vincular uma preferência que a sincronização já mostra
nasce marcada — liga, nunca desliga, a mesma regra do `SubitemNomeInput`.

**No checklist, mesmo localizador de sistema.** O nó de sistema fica fora do
checklist (D-23), mas vincular uma preferência a ele é configuração que a
secretaria faz. A ação entra.

**O que precisaria mudar para evoluir.** Se a ação planejada precisar de mais do
que nome — tipo, modelo usado —, o caminho é reaproveitar o `PrefRule` como
detalhamento, como o recurso da aresta faz. E a mesma lista é o ponto de partida
natural de um "rascunho como está" a partir da sincronização: as ações do Eproc
já chegam no formato que um nó novo receberia.

---

## D-29 · Conjuntos de eventos: atalho de seleção e de leitura, não dado do plano

**Decisão.** Onde a regra de ATP escolhe eventos — o gatilho "Por Evento" e os
filtros de evento —, o seletor ganha **conjuntos**: 43 padrão, deduzidos da
própria lista do Eproc e organizados em oito categorias, mais os que a unidade
criar. O plano continua gravando a lista explícita de ids; o conjunto só ajuda a
montá-la ("Selecionar todos", depois "Tirar" em Mera ciência) e a lê-la ("Todos
os eventos, exceto Mera ciência — 1.013 de 1.077") no modal e no checklist.

**Por que não gravar o conjunto no plano.** O que a secretaria marca no Eproc é
evento por evento; o Eproc não tem "conjunto" no gatilho. Guardar "exceto Mera
ciência" em vez dos ids faria o plano mudar de significado quando a definição do
conjunto mudasse — a regra planejada hoje passaria a dizer outra coisa amanhã,
sem ninguém editá-la. Com ids explícitos, o resumo é só uma leitura do que está
gravado, e pode melhorar à vontade. Sem bump, sem migração.

**Os padrão são regras sobre o rótulo, e não listas de ids.** A redação do
catálogo é muito regular ("Audiência de X designada", "Juntada de Mandado -
Cumprido Negativo", "Expedida/certificada a intimação eletrônica - …"), e regra
continua valendo para o evento novo que siga a mesma forma. A comparação é sem
acento porque a lista mistura "Decisao" com "Decisão". Medido contra o catálogo
embutido (1.077 eventos), só três ficam fora de todo conjunto. O teste prende
cada regra a exemplos reais que precisam — e não podem — estar dentro, incluindo
as armadilhas encontradas ("Audiência pre*liminar*" não é liminar; "alvará de
soltura" é prisão, não valores).

**"Mera ciência" é a definição mais discutível, e está escrita.** Entram as
intimações, citações e comunicações expedidas ou confirmadas e as publicações
no Diário — o que a própria secretaria gera e que não pede providência. **Não**
entra "Decorrido prazo": é exatamente o evento que dispara providência. Quem
discordar cria o seu conjunto a partir da seleção.

**Conjuntos da unidade, numa chave por silo.** Como os setores (D-26), e pelo
mesmo motivo: é conhecimento de como aquela vara trabalha, não de um plano. Não
viajam no export nem na sincronização — não precisam, porque o plano já leva os
ids. Apagar um conjunto não muda regra nenhuma.

**O checklist diz o que marcar.** A primeira linha é o resumo; a segunda é a
lista que se confere no Eproc — os marcados, ou, quando é "todos menos alguns",
os que ficam de fora ("Marcar todos e desmarcar: …"). Seleção pequena e sem
conjunto sai em uma linha, como antes.

**O que precisaria mudar para evoluir.** Se a unidade quiser compartilhar
conjuntos entre colegas, eles entram na sincronização por lotação como os
setores — a chave já é do silo. Se o Eproc passar a oferecer grupos de evento no
gatilho (hoje só há quatro, e só nos filtros), o conjunto pode virar valor
gravado, com migração que expanda os existentes.

---

## D-30 · Atalho de localizador é um nó que aponta para outro, sem nome próprio

**Decisão.** `LocalizadorData.atalhoPara?: string` faz de um nó um **atalho** para
outro localizador do mesmo plano — o "continua em…" que evita puxar uma seta de
um canto a outro do quadro. No canvas é uma pílula pontilhada com o nome do alvo;
clique duplo (ou "Ir para o localizador", no painel) leva a câmera até o alvo e o
seleciona. Campo opcional, sem bump.

**Sem nome próprio.** O atalho lê o nome do alvo a cada render. Guardar uma cópia
deixaria dois nomes para o mesmo localizador, e renomear o alvo esqueceria os
atalhos. Pela mesma razão, o painel do atalho não tem nome, descrição, setores
nem ações preferenciais — tudo isso é do alvo.

**Transição ligada ao atalho é transição do alvo.** Chegando ou saindo, o
checklist escreve "Minutar → Aguardando prazo", o painel da aresta mostra o alvo
nas pontas, e as ATPs "Por Ação Manual" que saem de um atalho aparecem nas ações
do alvo (D-28). O atalho não entra no checklist nem na contagem de localizadores
do cabeçalho: não é localizador a mais.

**Um nível só.** Criar atalho de um atalho aponta para o alvo dele
(`alvoReal`). Ninguém precisa seguir cadeia, e não há ciclo possível.

**Alvo apagado deixa o atalho órfão, em vermelho.** Apagar em cascata levaria
junto as transições ligadas ao atalho — perda de trabalho calada. Órfão, ele
avisa e o painel oferece outro alvo.

**Por que não um tipo de nó novo.** Um `type: 'atalho'` na união do `Localizador`
seria mais limpo no domínio, mas pediria `SCHEMA_VERSION = 5` e migração para um
ganho que o campo opcional já entrega. O cartão e a pílula são o mesmo tipo do
ReactFlow; o componente escolhe o desenho pelo campo.

**Junto com o Card 2.** O atalho conta como cópia do alvo: passar o mouse num
acende o outro, e o selo "×N" do alvo inclui os atalhos.

**O que precisaria mudar para evoluir.** Atalho para localizador de **outro**
plano é outra coisa — exige identidade estável entre planos e navegação entre
eles. Se vier, o campo vira `{ planoId?, nodeId }`, e o desenho órfão já cobre o
caso do plano apagado. **Veio no D-40**, como campo ao lado, e não no lugar
deste.

---

## D-31 · Grupos organizam o desenho, com membros explícitos e posição absoluta

**Decisão.** `Plano.grupos?: GrupoLocalizadores[]` — molduras nomeadas e
coloridas. Selecionar localizadores e "Agrupar" cria a moldura em volta deles;
arrastar a moldura leva os membros; soltar um localizador dentro dela o torna
membro, e fora, o tira; recolher troca os membros por um bloco "N localizadores",
e as setas deles passam a chegar na moldura. Desfazer o grupo mantém os
localizadores. Campo opcional, ausente quando não há grupo: sem bump.

**Para organizar o desenho, não para dizer quem trabalha.** Isso é dos setores
(D-22/D-26), que filtram em vez de agrupar. Por isso o grupo não aparece no
checklist nem tem efeito no Eproc, que não conhece agrupamento de localizadores.

**Sem `parentNode` do ReactFlow.** O ReactFlow agrupa com posição *relativa* ao
pai, e isso faria o mesmo campo `position` mudar de significado conforme o nó
está ou não num grupo — no domínio, no export e em todo cálculo de geometria
(dobra da seta, atalho, alinhamento). As posições continuam absolutas, e a store
aplica o deslocamento da moldura aos membros. O custo é tratar à mão as mudanças
que o ReactFlow manda para o nó da moldura (`grupoMudancas.ts`): arrastar move
os membros, redimensionar pelo canto não.

**Membros explícitos, não geometria.** Grupo recolhido não tem onde "conter"
ninguém, e o membro precisa continuar membro. A geometria só decide no momento
em que um localizador é solto (o centro, e a menor moldura quando há uma dentro
da outra). Um localizador é membro de um grupo só.

**Fora de `nodes`.** A store guarda as molduras em `grupos`, não misturadas aos
localizadores: todo o app lê `nodes` como "os localizadores", e cada filtro
precisaria lembrar de pular molduras. O `FlowCanvas` junta as duas listas só na
hora de desenhar, com as molduras atrás (zIndex negativo — o ReactFlow ergue o
selecionado em 1000, e uma moldura erguida cobriria os membros).

**A moldura leva `width`/`height` no próprio nó** (correção de outubro/2026,
em `moldurasParaFlow`). No ReactFlow 11 esses campos são a medida que a lib
escreve, e só sobrevivem se a store guardar a mudança `dimensions` — o que ela
faz para os localizadores, mas não para as molduras, cujo tamanho é nosso. O
`FlowCanvas` passa um array novo de nós a cada render, e sem a medida no nó
ela se apagava: a moldura piscava com `visibility: hidden`, as setas do grupo
recolhido sumiam no primeiro hover e o redimensionar começava do zero. Todo
nó que o app desenhar sem guardar a medição pela store precisa trazer a
medida junto. Na mesma correção: recolher desmarca o que some (membros e
setas internas), e a seta presa à moldura não oferece a alça de dobra.

**O que precisaria mudar para evoluir.** Grupo dentro de grupo (hoje a moldura
menor ganha, mas não há hierarquia) pediria `grupoPai` e propagar o arrasto.
Setas que chegam na moldura recolhida são só desenho; se um dia for útil
"conectar ao grupo", é aí que um destino-grupo entraria no domínio da aresta.

**Aresta no grupo (outubro/2026, a pedido do usuário).** A moldura ganhou alças
de verdade, aberta ou recolhida: `source`/`target` da aresta podem ser o id de
um grupo. Sem bump — o schema nunca conferiu que a ponta é nó. O nome da ponta
vem de `nomeDaPonta` (`Grupo "rótulo"`), no painel da aresta, no checklist e na
ATP manual. Desfazer o grupo, ou apagá-lo na seleção, leva junto as setas
presas a ele; os localizadores ficam. Seta entre um membro e o próprio grupo
some quando ele recolhe, como as internas.

---

## D-32 · Consultas salvas entram no catálogo só pelo nome

**Decisão.** A sincronização com a unidade ganha uma sétima fonte: as **consultas
salvas** (o que o Eproc chama de preferência da tela) de quatro telas de
relatório — Relatório Geral, Lista de Processos por Localizador, Área de
Trabalho de Minutas e Processos sem Movimentação nos Últimos N Dias. Elas
aparecem numa aba nova do catálogo ("Consultas salvas"), com a tela de origem, e
aceitam a anotação do D-25. Só o **nome** é coletado; os filtros, não.
`CatalogoUnidade.consultasSalvas` é opcional, sem versão nova.

**Como cada tela entrega a lista** (levantado no eproc1g/TJMG em 03/10/2026,
somente leitura):

- As três primeiras usam o mesmo autocompletar das preferências
  (`preferencia_auto_completar`), com `nomeAcao` igual à ação da tela. O `hash`
  é **da tela**: o de uma devolve página de erro na outra, então o coletor abre
  cada tela antes de perguntar.
- O Relatório Geral usa um componente mais novo (`ui_preferencias`). A lista é um
  POST de busca com termo vazio em `ui_preferencias/listar`, cuja URL não está
  num link: vem no HTML dentro de um JSON, com a barra escapada. Resposta em JSON
  (`Descricao`, `IdFormularioPersonalizacao`, `SinPreferenciaIndividual`).

**Por que sem os filtros.** O card pedia, no fundo, saber que consulta olha para
qual localizador ("contém localizador X", "sem movimentação há N dias"). Nenhuma
das quatro telas entrega isso sem uma de duas coisas que a coleta não faz:

- **Aplicar a consulta.** Nas telas antigas, escolher a preferência submete o
  formulário de pesquisa: o servidor devolve a tela já filtrada — com a lista de
  processos junto — e pode registrar a escolha como a última usada. Isso é
  executar pesquisa e, possivelmente, escrever estado no Eproc.
- **Avaliar código da página.** O conteúdo das preferências antigas está em
  `arrCamposPersonalizados`, que só sai com `eval` — o mesmo bloqueio do item do
  roadmap sobre o detalhe interno da preferência.

O componente novo tem `ui_preferencias/buscar_request_por_id`, que devolve a
pesquisa salva em JSON sem executá-la. Testado com as consultas desta unidade,
devolveu lista vazia em todas as variações — o formulário traz um
`conf_migracao`, e a leitura mais provável é que as consultas antigas não estão
no formato novo. Fica registrado como o caminho a reexaminar.

**O que se ganha mesmo assim.** O catálogo passa a responder "que relatórios a
unidade usa?", e a anotação guarda o que cada um filtra — conhecimento que a
secretaria tem e o Eproc não deixa ler. Os nomes podem conter nome de servidor;
por isso as fixtures dos testes são sintéticas.

**O que precisaria mudar para evoluir.** Se `buscar_request_por_id` passar a
responder para as consultas da unidade (depois de migradas no Eproc), um parser
do JSON em `infra/eproc/` daria os filtros, e daí o painel do localizador poderia
listar "consultas que olham para este localizador". O coletor já abre as telas
certas; seria mais uma requisição por consulta, com pausa.

---

## D-33 · Painel da unidade: filas de trabalho por setor, e a cobertura dos localizadores

**Decisão.** Uma segunda tela, alternada com o canvas no cabeçalho ("Fluxo |
Painel da unidade"), planeja **como o trabalho chega a cada setor**. Cada setor
tem **filas de trabalho** — o que ele abre no Eproc para saber o que fazer: uma
preferência de consulta ou uma consulta salva numa das quatro telas de relatório
(D-32). Cada fila diz quais localizadores olha, e a tela confere a
**cobertura**: todo localizador do setor está em alguma fila ou foi deixado
**fora de propósito**, com motivo. Uma segunda aba agrupa as filas de
preferência em **grupos de preferências**. Tudo mora na **unidade**: chave
`painel` por silo, como os setores (D-26). Sem bump de `SCHEMA_VERSION`, porque
o plano não muda.

**Por que.**

- **O desenho do fluxo não respondia "quem vê o quê".** O canvas diz por onde o
  processo passa; não diz se alguém o encontra quando ele para num localizador.
  Localizador que nenhuma fila olha é processo esquecido, e é isso que a
  cobertura acusa. A decisão de deixar um localizador de fora (arquivo, passagem
  automática) é legítima, e por isso exige motivo em vez de sumir da conta.
- **"Fila de trabalho", não "consulta".** O nome foi escolha do usuário, depois
  de ver a demo. "Consulta salva" (D-32) continua sendo o termo do catálogo, e
  "preferência de consulta" o tipo do Eproc; a fila é o papel que qualquer um
  dos dois cumpre para o setor.
- **Na unidade, não no plano.** Também escolha do usuário. As filas e os grupos
  descrevem a vara, não um desenho; um plano novo ("como deveria ser") não
  recomeça o painel do zero. Consequência: a fila guarda localizadores **por
  nome**, não por id de nó — o mesmo localizador existe em vários planos com ids
  diferentes. A comparação ignora maiúsculas, acentos e espaços (a mesma
  normalização dos rótulos de setor).
- **A cobertura olha todos os planos do silo**, com o ativo vivo, como o
  inventário do `SetoresModal`. Os setores de um localizador são a união das
  marcações dele em todos os planos. Atalhos (D-30) e nós sem nome não contam.
- **Grupo só para preferência de consulta.** Preferências de minuta e de
  intimação em bloco não entram: o grupo serve para organizar o que o servidor
  abre para trabalhar. Consulta salva de relatório também não: ela fica na
  própria tela do Eproc. Não há um grupo por setor obrigatório.
- **O vínculo atual do Eproc não é importado.** A sincronização (D-16/D-32)
  entra só como **sugestão de nome** ao criar a fila (preferências do tipo
  `processo_movimento_consultar` e as consultas salvas da tela escolhida). Que
  fila é de qual setor e de qual grupo é a unidade quem diz — o mesmo motivo do
  D-16 para não gerar arestas.
- **Nada vai ao checklist.** O selo "Planejada ↔ Já existe no Eproc" basta; o
  usuário não quis as filas como tarefa.
- **Tela enxuta, por pedido.** A demo tinha resumo em cartões, prévia do seletor
  do Eproc, frases de explicação e uma matriz localizador × fila. Saiu tudo.

**Custos assumidos.**

- **Renomear um localizador no canvas desliga a fila dele.** O nome antigo
  aparece riscado na fila ("Não está em nenhum plano"), e o localizador renomeado
  aparece descoberto. É o preço de a fila não depender de um plano.
- **O painel não viaja entre colegas.** Os setores se propagam pelo retrato
  `Plano.flags` (D-26); o painel não tem retrato. Numa lotação, cada navegador
  tem o seu.
- **Setor apagado não apaga filas.** Elas aparecem em "Sem setor", com um
  seletor para mover para outro setor — perder fila planejada por um clique em
  outra tela seria pior que o resíduo.

**O que precisaria mudar para evoluir.** Para o painel valer entre colegas da
lotação, o caminho barato é o do D-26: um retrato do painel dentro do plano,
absorvido por uma consolidação na entrada — com o problema de que filas não têm
rótulo único como setores, e a fusão precisaria de regra própria. O caminho
limpo é um campo no payload da sincronização, com o Apps Script mudando junto.
Se os filtros das consultas salvas um dia forem legíveis (D-32), a lista de
localizadores de cada fila deixa de ser declarada e passa a ser lida.

**"Processos sem Movimentação" saiu das origens da fila (outubro/2026).** O
usuário apontou que não é tela onde o setor trabalha. A fila nova oferece
`ORIGENS_FILA_NOVA` (preferência de consulta, Relatório Geral, Área de Trabalho
de Minutas, Lista de Processos por Localizador), e as consultas salvas dessa tela
não viram sugestão de fila. A origem continua em `ORIGENS_FILA` e no schema, para
fila já gravada com ela abrir; a coleta do D-32 não mudou.


---

## D-34 · Tema escuro por padrão, e o canvas só em Diagrama

**Decisão.** O app ganha tema escuro, que é o **padrão**; o claro continua a um
clique (sol/lua no cabeçalho). E o alternador Orgânico/Diagrama sai do
cabeçalho: o canvas desenha sempre em Diagrama.

**Por que.**

- **Tema por atributo, não por media query.** `data-tema` no `<html>` escolhe
  um de dois blocos de tokens em `index.css`. Seguir o sistema operacional
  (`prefers-color-scheme`) não daria ao usuário o padrão que ele pediu.
- **Toda cor de componente virou token.** Havia cerca de 40 cores escritas
  direto nas regras (chips de setor, selos, molduras de grupo, perigo), e cada
  uma valia para um tema só. As molduras de grupo tiram a luminosidade de
  tokens (`--g-l-*`), porque matiz e croma continuam vindo da cor do grupo.
- **O ReactFlow recebe algumas cores como texto** (ponta da seta, minimapa) e
  monta id de marcador com elas, então `var(--…)` não serve ali.
  `CORES_CANVAS`, em `FlowCanvas.tsx`, repete os valores dos tokens por tema.
- **Chave global ao navegador** (`planejoeproc:tema`), como o "já vi o
  tutorial": é preferência da pessoa, e a tela de entrada, antes de haver
  sessão, também é pintada por ela. Só o claro precisa ser gravado. O HTML já
  nasce com `data-tema="escuro"`, para a tela não piscar clara enquanto o
  `chrome.storage` carrega. O popup, que não hidrata o espelho, lê a chave
  direto.
- **Orgânico fora da tela, não do schema.** `Plano.flowMode` continua gravado
  e validando; o desenho lê `FLOW_MODE_DESENHO` e ignora o campo. Forçar o
  campo para `sharp` ao abrir regravaria todo plano aberto e faria a próxima
  publicação anunciar mudança em tudo. Plano novo já nasce `sharp`.

**O que precisaria mudar para evoluir.** Um terceiro tema, ou "seguir o
sistema", é um bloco de tokens a mais e um valor a mais em `Tema`. Para voltar
com o Orgânico, basta ler `flowMode` de novo em `PjEdge`/`EdgePanel` e
devolver o alternador ao cabeçalho; o `setFlowMode` da store continua lá.

---

## D-35 · Preferências: falha da coleta não apaga a lista

**Decisão.** Quando a fonte das preferências não vem `ok`, o catálogo grava as
da última sincronização (mesma unidade) somadas aos nomes que as ações
preferenciais citam, e o modal diz por quê, em vez de anunciar "nenhuma
cadastrada".

**Por que.** Em 04/10/2026 o Eproc passou a amarrar o `hash` do autocompletar
`preferencia_auto_completar` ao `nomeAcao` da tela (levantado no eproc1g, só
leitura). O coletor lia o hash de Modelos Padrão e o usava com os três tipos
(`minuta_cadastrar`, `processo_movimento_consultar`, `processo_intimacao_bloco`).
Os hashes de cinco telas do menu, cruzados com os três tipos, deram HTTP 200
com página HTML de erro nas quinze combinações. Cada tela do menu traz só o
autocompletar com o próprio `nomeAcao`, e nenhuma traz o dos três tipos.

Dois defeitos somados escondiam isso:

- **A recusa parecia lista vazia.** O coletor descartava toda resposta sem
  `<item` e terminava em `vazio`. Agora, se a resposta não é `<itens>` (ou não
  é HTTP 200), conta como recusa e a fonte vira `falhou` com motivo próprio.
- **Cada sincronização apagava a anterior.** O catálogo é regravado inteiro, e
  sem preferências na coleta elas sumiam. `aplicarColeta` recebe agora o
  catálogo anterior e, só para esta fonte, cobre a falta com ele.

Os nomes vindos das ações preferenciais entram **sem tipo** (`detalhe`), porque
o vínculo não o traz, e só cobrem as preferências que atuam em algum
localizador. É uma lista incompleta, mas é melhor do que nenhuma lista.

**Resolvido no D-37:** a lista da janela de preferências do Relatório Geral
não amarra o hash ao tipo. O texto abaixo fica como registro.

**O que precisaria mudar para evoluir.** Achar de onde sai um hash válido para
cada tipo. `processo_movimentar` cita `minuta_cadastrar` e
`processo_movimento_consultar`, mas o autocompletar desses tipos só aparece em
telas abertas a partir de um processo (Nova Minuta com `num_processo`,
Consultar Processo). Isso exigiria escolher um processo da unidade e abrir
telas dele. A Intimação em bloco só é alcançada submetendo um filtro. Antes de
codar, levantar se alguma dessas telas é leitura pura. O caminho de
`atualizar_combo_preferencias` (ajax visto em `processo_movimentar`) recebe
`id_preferencia_padrao` por POST e pode gravar estado: não usar sem levantar.

---

## D-36 · Cabeçalho enxuto: ações em dois menus, o nome do plano é o seletor

**Decisão.** O cabeçalho passa de treze controles a nove: o nome do plano
ativo vira o próprio seletor (duplo clique ou F2 renomeia), as ações de
arquivo e de servidor entram no menu **Plano**, as da unidade (sincronizar,
catálogo, setores) no menu **Unidade**, e tema e tutorial no menu ⋯. O
progresso de implantação ("8 de 27 criados") fica sempre visível e abre o
checklist.

**Por que.** Em tela de notebook (1366 px) os botões da direita, entre eles o
"Gerar Checklist", saíam da barra. O nome do plano aparecia duas vezes, no
seletor e no campo ao lado. Três botões usavam a mesma nuvem para coisas
diferentes (baixar e enviar ao servidor, ler do Eproc); a leitura do Eproc
ganhou ícone próprio. O progresso só aparecia a partir de 2000 px, e contava
de um jeito diferente do checklist; agora usa `contarChecklist`, para os dois
números nunca discordarem. No painel da unidade somem o seletor, o progresso
e o checklist, que são do plano ativo.

O custo é um clique a mais para ações raras (abrir arquivo, salvar cópia,
catálogo). O trabalho em curso com o servidor, que antes aparecia no próprio
botão, passou para o rótulo do menu ("Baixando…").

**O que precisaria mudar para evoluir.** O menu Unidade pode mostrar a hora
da última sincronização; isso pede um carimbo no catálogo da unidade, num
campo opcional, sem bump de schema. Um atalho de teclado para os menus
entra junto com a busca por comandos, se ela vier.

---

## D-37 · Preferências pela lista do componente novo; filas só nas três telas

**Decisão.** A sincronização lê as preferências e as consultas salvas pela
lista da janela "Listar preferências" do Relatório Geral, que traz o **grupo**
de cada uma. O painel passa a ter filas só em três telas (Relatório Geral, Área
de Trabalho de Minutas, Lista de Processos por Localizador), e qualquer fila
pode estar num grupo de preferências. Campos novos opcionais (`grupo` no item do
catálogo e na consulta salva): sem bump.

**Como a lista é lida** (levantado no eproc1g/TJMG em 04/10/2026, somente
leitura). A tela do Relatório Geral tem o botão `#selPreferencia-list`, cujo
`data-url` abre `ui_preferencias/modal_lista_preferencias`. O HTML dessa janela
traz a URL de `controlador_ajax.php?acao_ajax=data_table_listar_v2` com `hash`.
Um POST de listagem com `acao_request=<tipo>` devolve `{ data: [...] }` com
`Descricao`, `SinValorPadrao`, `SinPainelInicial`, `SinPreferenciaIndividual`,
`DescricaoGrupoFormularioPersonalizacaoGrupo` e `IdFormularioPersonalizacao`.

- **A chave não depende do tipo.** É isso que o autocompletar perdeu (D-35). Uma
  chave lista minuta (`minuta_cadastrar`), movimentação
  (`processo_movimento_consultar`), intimação (`processo_intimacao_bloco` — a
  tela diz "em bloco", o tipo é **Intimação**) e as consultas das telas de
  relatório (`relatorio_geral_listar`, `localizador_processos_lista`,
  `minuta_area_trabalho`).
- **As colunas vêm porque são pedidas.** Sem `columns[i][data]` no POST, o Eproc
  devolve só descrição e id. `length=1000` traz tudo numa página.
- **A preferência individual fica fora do catálogo**: é do servidor que
  sincroniza, não da unidade.
- **Só leitura.** A mesma janela tem editar, desativar e salvar; o coletor não
  os chama. O autocompletar por tela continua como reserva das consultas salvas,
  se a janela sumir do Relatório Geral.

Existe um segundo caminho, em HTML: `minuta_area_trabalho` traz um link para
`formulario_personalizacao_listar`, e trocar o `nome_acao` lista qualquer tipo
antigo. Não foi usado: o JSON cobre também o Relatório Geral.

**Por que filas só em três telas.** A "preferência de consulta" do D-33 era a
preferência da Movimentação Processual, que lança evento, e não uma fila; e
"Processos sem Movimentação" não é tela de trabalho. As duas telas mostram a
coluna **Grupo** nas próprias preferências, por isso o grupo deixou de ser só
da preferência de consulta. As filas gravadas com uma origem de antes continuam
abrindo e pedem, no cartão, a tela certa.

**Grupos do Eproc entram como sugestão, não como importação.** O seletor de
grupo oferece, abaixo dos grupos do painel, os nomes que a sincronização viu, e
a aba de grupos tem um botão para trazer cada um. Escolher uma consulta salva
ao criar a fila já sugere o grupo dela. A unidade continua dizendo o que é de
quem, como no D-33.

**O que precisaria mudar para evoluir.** As marcas Padrão e Painel Inicial já
chegam na lista e não são guardadas; dariam um selo na fila. A janela também
leva a `buscar_request_por_id` (D-32), o caminho para os filtros. Se o Eproc
mudar a janela, o coletor cai no autocompletar para as consultas, mas as
preferências ficam com a reserva do D-35.

---

## D-38 · Regras que não movem, entradas por evento e notas

**Decisão.** Três peças novas no quadro, a partir da demo 12 e do mapeamento do
"Plano Trabalhado" (06/10/2026): regra de ATP **pendurada no localizador**
(`LocalizadorData.regrasSemMover`), **entrada por evento** (`Plano.entradas`) e
**nota** (`Plano.notas`). A unidade ganha a lista de **destinos de descarte**
(chave `descarte` por silo, menu Unidade). Todos os campos são opcionais e
ausentes quando vazios: sem bump de schema.

**Por que.** 42 regras da unidade mandam para "P" ou para o localizador de nome
invisível, e outras 26 têm origem "Nenhum" ou "Todos". Nenhuma cabe na seta
localizador → localizador. Os planos imitavam isso com 22 nós sem nome usados
como anotação e 4 de nome invisível. O checklist os contava como localizadores
a criar.

- **Regra pendurada.** É o mesmo `Subitem` de categoria "Regra de ATP", com
  `efeito` (`automatica` | `manual` | `limpeza`), `destino` (o descarte) e `tira`
  (o localizador que a limpeza remove). O **grupo é escolha do usuário**, não
  dedução da `AtpRule`. A limpeza, como a regra 55, tem destino real (uma das
  origens) e só se distingue pela intenção. A manual nasce com tipo de controle
  "Por Ação Manual".
- **Entra sempre no checklist**, em "Regra de ATP", com o localizador e o grupo
  como contexto. A caixa "Implantar" não vale aqui. Pendurar a regra já declara
  a tarefa. Pela regra das arestas (D-24), a manual sumiria do checklist no
  momento de ser criada, porque já nasce com detalhe. O modal de detalhe abre em
  modo `pendurada`, sem "Implantar" e sem o resumo de recursos da aresta.
- **A entrada por evento é só o rótulo.** A regra mora na seta que sai dela, uma
  aresta comum com `source` no id da entrada. Assim o painel da aresta, o
  detalhe da ATP e o checklist servem sem mudança. `nomeDaPonta` aceita as
  entradas, e o contexto vira `Entrada por evento "X" → destino`.
- **A nota não liga a nada** e não vai ao Eproc nem ao checklist. As regras
  citadas no texto ("Regra 54 e 55") viram chips só de leitura, porque o plano
  não sabe o número das regras no Eproc.
- **Notas e entradas ficam fora de `nodes`**, como as molduras do D-31. A store
  guarda a medida que o ReactFlow escreve (`width`/`height`, campos de tela),
  porque sem ela a seta que sai da entrada não é desenhada.
- **O descarte é guardado por nome**, como as filas do D-33. A comparação
  ignora espaço e caixa, mas **não** os caracteres invisíveis. Se ignorasse, o
  "‎" (U+200E) seria igual a um nome vazio. A lista serve de destino padrão das
  regras penduradas e faz o painel avisar quando um localizador do plano é
  descarte.

**O que precisaria mudar para evoluir.**
- O **assistente de migração** ficou para depois, por decisão do usuário. Ele
  converteria nós sem nome em notas e setas para descarte em regras penduradas,
  sempre com confirmação.
- A **detecção automática** dos destinos de descarte ("recebe regras de muitos
  grupos e não é origem de nenhuma") depende das regras de ATP na
  sincronização, que ainda não existem. Hoje a sugestão é só por nome: invisível
  ou de um caractere.
- Com as regras na sincronização, os chips da nota poderiam abrir a regra, e a
  conferência da demo 10 compararia também as penduradas.
- As ações manuais penduradas ainda não aparecem em "Ações Preferenciais
  Vinculadas" (D-28), que só lê as ATPs "Por Ação Manual" das arestas.

---

## D-39 · Mapas descritivos: o modo de impressão virou documento editável

**Decisão.** O modo de impressão (demo 08) virou um recurso próprio, **Mapas
descritivos**: uma terceira tela ao lado de "Fluxo | Painel da unidade", com uma
lista de mapas e dois formatos. A **paisagem** tem slides A4 deitados, com
texto, nota, imagem e desenho do fluxo. O **retrato** é um documento A4 em pé,
como no Word. Digitando **@**, o texto menciona um localizador, uma preferência
ou uma regra de ATP. "Gerar mapa descritivo", na barra de seleção do quadro, cria
um mapa pronto com o desenho e a legenda, e o usuário edita, imprime ou exporta
em PDF.

**Por que.** O usuário quer explicar o fluxo para a equipe (manual do servidor,
rotina da secretaria, folha para o juiz) sem sair do app. Um PDF fixo não
servia, porque cada mapa precisa de texto próprio. No Word, a citação de um
localizador fica velha na primeira renomeação. A demo foi validada pelo usuário
em 16/10/2026, e as decisões em aberto ficaram com o que a demo propunha:

- **Os mapas são do silo**, como o painel (D-33). Um mapa pode citar vários
  planos, e o gerado só lembra de onde veio (`origem`). Cada mapa tem uma chave
  (`mapa:<id>`), com um índice ao lado, porque as imagens viajam dentro do mapa
  e uma chave só regravaria todas a cada tecla. Mapa irreconhecível vai para o
  backup.
- **A menção é viva.** O HTML guarda só a referência (`RefMencao`: tipo, chave,
  último nome, `eprocId`, nó de origem), e o texto é recalculado sempre que o
  mapa abre ou o catálogo muda. A renomeação feita no Eproc é acompanhada pelo
  `eprocId`, e a feita no plano, pelo nó de origem (`planoId/noId`). O alvo que
  some fica riscado, com o último nome.
- **A regra de ATP mencionável é o recurso da aresta** (`planoId/arestaId/recursoId`).
  As ATPs cadastradas no Eproc não são coletadas (fora de escopo no CLAUDE.md),
  e o plano não sabe o número delas (D-38).
- **O desenho é um retrato** (`BlocoFluxo` com o SVG gravado). A legenda cita
  os números ①②③ dele, e redesenhar sozinho os trocaria por baixo do texto. O
  bloco guarda uma assinatura do recorte, e quando o plano muda algo que o
  desenho mostra, aparece o aviso "Atualizar desenho". Isso substitui a antiga
  questão "numeração fixa ou recalculada": a numeração segue a leitura no
  momento do desenho e fica congelada até o usuário atualizar.
- **O desenho em papel é um SVG gerado do domínio**, com o degrau e a dobra do
  quadro (D-21). Os tipos se distinguem também pelo traço, para o preto e branco.
  Os vãos largos do quadro são **reaproximados** (no máximo uma coluna de
  folga), sem trocar a ordem de nada. Sem isso, um plano largo sai com o nome do
  localizador ilegível no A4.
- **O retrato usa o TipTap 3 (ProseMirror)**, a primeira dependência nova
  do recurso. A primeira versão era um `contenteditable` com `execCommand` e
  não servia. O Ctrl+Z não desfazia a menção, a imagem nem o desenho, que
  entravam pelo DOM, e às vezes desfazia outra coisa. Também não havia tabela
  editável, o cursor travava em volta da menção e a colagem precisava ser só
  texto. Com o esquema (`features/mapas/editor/extensoes.ts`), a menção, o
  número da transição, a caixa, o bloco de detalhe e o desenho são tipos
  próprios. Tudo entra no desfazer, a colagem do Word chega filtrada pelo
  esquema e imagem só entra embutida (`data:`), nunca de endereço remoto. O
  formato gravado continua HTML, e todo HTML lido passa ainda por
  `features/mapas/sanitizar.ts`. O editor pesa uns 160 KB comprimidos e é
  carregado só quando um documento abre (`lazy` em `TelaMapas`). O
  `dist-ext/` não tem `eval` nem `new Function` (critério 7, conferido no
  build). A quebra de página no editor continua uma linha aproximada: nenhuma
  biblioteca gratuita pagina como o Word. Os slides continuam sem biblioteca,
  porque as caixas de texto são curtas.
- **A impressão é a do Chrome**, como na demo: `window.print()` com as folhas
  montadas no `<body>` e uma `@page` por formato. Sem jsPDF nem html2canvas, o
  texto do PDF continua selecionável, e não há `eval` (critério de pronto nº 7).
- **A imagem acima de 400 KB** é reduzida para 1600 px e recomprimida em JPEG.
  O manifest já tem `unlimitedStorage`, mas a imagem regravada a cada tecla
  pesa mesmo assim.
- **Padrões do mapa gerado:** retrato, com legenda em tabela, mostrando o que
  entra e sai da seleção e o detalhe das regras. As fichas com mini-mapa da demo
  antiga ficaram de fora. Só A4.
- **"Ver no fluxo"** abre o plano onde o alvo está e pede foco ao quadro
  (`CanvasState.focoPendente`, estado de tela), porque o pedido chega de outra
  tela, antes de o ReactFlow existir.
- Em **sessão de visualização** (D-19), os mapas abrem para ler e imprimir, e
  nada grava.

**O que precisaria mudar para evoluir.**
- **Compartilhar.** Os mapas não entram no "Salvar cópia" nem no envio ao
  servidor. Para isso, precisam de um formato de arquivo e de um lugar no
  pull/push, com a decisão de quem ganha num conflito.
- **Outra aba do editor** que grave um mapa não é ouvida (`useSincronizacaoExterna`
  só recarrega planos).
- **Paginação de verdade** no retrato (ver a página 2 como página) não vem com
  o TipTap gratuito. Os **slides** não têm desfazer. Se fizer falta, as caixas de
  texto podem virar editores TipTap pequenos, e as peças podem ganhar uma pilha
  de retratos como a do quadro.
- **A3 e desenho dividido em duas folhas**, que a demo antiga mostrava, ficaram
  de fora.
- Com as **regras de ATP na sincronização**, a menção poderia apontar para a
  regra da unidade, com número, e não só para o recurso desenhado.

---

## D-40 · Atalho para outro plano: a mudança de fluxo vira peça do quadro

**Decisão.** `LocalizadorData.atalhoOutroPlano?: RefOutroPlano` faz de um nó um
**atalho para um localizador de outro plano**: o processo sai deste desenho e
continua lá. No quadro é a pílula do D-30, tracejada e com o plano em cima do
nome. O clique duplo, ou o botão do painel, abre o outro plano com o localizador
em foco. Nasce sem destino, pelo botão "Atalho para outro plano" da barra
lateral, e o destino se escolhe no painel: primeiro o plano, depois o
localizador. Campo opcional, sem bump.

**Por que.**

- **A mudança de fluxo existia só como texto.** O mapeamento da demo 13 achou
  "Mudança de fluxo, ver plano 'Cartas Precatórias'" escrito na descrição, e o
  plano se chamava "CPs". Nada ligava uma coisa à outra.
- **Campo novo, e não o `atalhoPara` virando objeto.** O D-30 previu
  `{ planoId?, nodeId }` no lugar da string. Trocar o tipo do campo pediria
  migração, e todo lugar que hoje lê `atalhoPara` como id teria de mudar junto.
  Com um campo ao lado, o atalho interno fica intacto, e `ehAtalho` passa a
  reconhecer os dois.
- **Id, com nomes de reserva.** A referência guarda `planoId` e `noId`, e
  também `planoNome` e `nome`. O id do plano é local ao silo: importar, ou
  baixar do servidor, gera outro. Por isso `resolverOutroPlano` tenta os ids
  primeiro, depois o nome do localizador no plano do id, e por fim os planos
  com o nome de reserva. Quando acha, o `FlowCanvas` regrava a referência,
  para que o próximo silo que receber o plano ache também. Não acha, o atalho
  fica vermelho e mostra o nome de reserva, como o órfão do D-30.
- **A transição é deste plano, o destino não.** A seta que chega no atalho
  entra no checklist daqui como "Minutar → Ag. Prazo (plano "Execuções")", pelo
  `nomeDaPonta`. O atalho não vira localizador no checklist, nem na contagem:
  o localizador de destino é tarefa do outro plano.
- **Não é cópia.** O atalho para outro plano não acende junto com um
  localizador de mesmo nome deste quadro (Card 2), e o painel da unidade e as
  menções o ignoram, como ignoram o atalho interno.
- **Um nível só, como no D-30.** O destino é sempre um localizador de verdade
  do outro plano, nunca um atalho de lá.

**O que precisaria mudar para evoluir.**
- **O caminho de volta.** O localizador de destino não sabe quem chega nele de
  outro plano. O "chega de…" no painel dele, ou o "também em…" da demo 13,
  exigiria varrer os planos do silo. A função já existe (`outrosPlanos`).
- **Voltar ao plano de onde se veio** depois de abrir o destino. Hoje é o
  seletor de planos.
- **Outra aba que renomeie o plano de destino** só aparece no atalho quando a
  referência ou o plano aberto mudam. O cache de `outrosPlanos` se invalida pelo
  `atualizadoEm` do índice, mas o `FlowCanvas` só resolve de novo quando muda
  a chave dos atalhos.
- **Converter a anotação "ver plano X"** da descrição em atalho, com sugestão
  do plano certo, como a demo 13 propôs.

---

## D-41 · Conjuntos também para tipos de petição e documentos; "Todos − x, y, z"

**Decisão.** A lógica do D-29 deixa de ser só dos eventos. Os tipos de petição
(128) e os tipos de documento (760) ganham o mesmo seletor, com conjuntos padrão,
conjuntos da unidade, "Selecionar todos" e "Tirar". Ele aparece no gatilho "Por
Evento OU Tipo de Petição OU Documento", em "Por Tipo de Petição" e nos filtros
que escolhem tipo de petição. O código passou a ser genérico: `domain/atp/conjuntos.ts`
tem o comum, as regras de cada catálogo moram em arquivo próprio, e a feature
virou `features/conjuntos/`.

**O catálogo de documentos entrou no build.** É o `selControleDocumentoMultiplo`
da tela de cadastro de ATP, exportado pelo usuário em outubro/2026. Até aqui o
campo era de digitação, porque a lista não estava embutida. Agora grava
**códigos**, como os outros. Um nome digitado antes continua aparecendo como
veio, sem conversão: o app está em beta, sem usuários, e um nome pode bater com
dois códigos ("Alvará" é 54 e 82400438). O gatilho "Por Documento" (`O`), de
valor único, ficou como estava, porque trocar texto por código ali muda o schema.

**O catálogo de petições tinha cada tipo em dobro** (256 linhas, 128 códigos), e
o seletor mostrava cada um duas vezes. O JSON foi deduplicado, e um teste
confere que nenhum catálogo com conjuntos tem código repetido.

**"Todos − x, y, z".** O resumo passa a escolher a exclusão quando ela cabe em
até **5 peças** (`LIMITE_EXCLUSAO`), contando como peça cada conjunto e cada item
avulso, e quando não é mais longa que a inclusão. No empate, fica a exclusão:
"todos menos um" se lê melhor que a lista do que sobrou. Antes a regra exigia
mais da metade marcada e a exclusão estritamente mais curta. Na exclusão, os
avulsos aparecem **pelo nome**, e não como "2 avulsos": são no máximo cinco, e o
nome é o que a pessoa precisa ler. Cada um vira um chip "− Nome", e o × dele o
inclui de volta.

Cinco é arbitrário, e foi a sugestão do usuário. Mais que isso já é lista, e a
lista continua disponível em "Editar exceções" e no checklist.

**Conjuntos padrão, validados pelo usuário.** Petições: 16 conjuntos numa lista
plana, porque com tão poucos a categoria só acrescentaria cabeçalho. Documentos:
25 conjuntos em cinco categorias. Os rótulos de documento vêm truncados em 50
caracteres, então nenhuma regra depende do fim de um rótulo longo. As
armadilhas ficaram presas em teste: "Audiência Pre*liminar*" não é liminar,
"Carta *Ar*bitral" não é AR, e "Acordo de Não Persecução" é penal, não
conciliação.

**Uma chave por catálogo.** `conjuntosEvento` continua com o mesmo nome, para
não perder o que já foi salvo. As novas são `conjuntosPeticao` e
`conjuntosDocumento`, todas com o mesmo schema e no mesmo silo.

**O que precisaria mudar para evoluir.** Se o gatilho "Por Documento" passar a
usar o catálogo, ele vira lista de códigos com migração. Se outro catálogo
grande pedir conjuntos (classes, assuntos), basta acrescentá-lo a
`CATALOGOS_COM_CONJUNTO` e escrever as regras: o seletor, o painel, o checklist
e o armazenamento já são genéricos.

---

## D-42 · Vários localizadores de origem e de destino na mesma regra de ATP

> **Revê parte do [D-27](#d-27--a-regra-de-atp-espelha-a-tela-de-cadastro-do-eproc)**,
> que deixava isso de fora porque "o grafo já expressa: são mais arestas".

**Decisão.** O "Detalhar ATP" aceita **outros** localizadores de origem e de
destino, além das pontas da aresta. Com duas ou mais origens, aparece a condição
"OU"/"E" entre elas (`selOpcaoMultiplosLocalizadores`). Os outros localizadores
ficam na `AtpRule` (`outrasOrigens`, `outrosDestinos`, `opcaoMultiplosLocalizadores`),
por nome, e **não** desenham seta.

**Por que.** No Eproc isso é **uma** regra. Desenhar uma seta para cada origem
obrigava a repetir o detalhamento em cada uma, e o checklist listava N regras para
cadastrar onde há uma só. Além disso, com a condição "E" as setas mentiam: elas
dizem que o processo sai de qualquer uma das origens, e a regra só pega quem está
em todas.

**A ponta da aresta continua sendo a primeira** de cada lista, fixa no modal: é o
que a seta mostra. Os outros são texto com sugestão (plano aberto e catálogo
sincronizado), como os localizadores dos filtros, e aceitam localizador que ainda
não existe. O checklist e os mapas descritivos mostram "Outros localizadores
ORIGEM/DESTINO" nos detalhes; o contexto da linha continua "origem → destino".

**Sem bump de schema.** Os três campos são opcionais, como no D-23. Um build
anterior abre o plano, mas descarta esses campos ao gravar.

**Custo assumido.** O rótulo do select da condição ("Opção para múltiplos
localizadores") não foi levantado na tela, ao contrário das opções, que vêm de
`listas_json/`. Renomear um localizador do plano não atualiza os nomes guardados
nas outras origens ou destinos, como já acontece nas filas do painel.

**O que precisaria mudar para evoluir.** Se os outros localizadores precisarem
aparecer no quadro, eles podem ganhar um selo na seta ("+2"), ou setas
secundárias derivadas que não se editam. Se o renomear incomodar, passar a guardar
o id do nó quando o nome bate com um localizador do plano.

---

## D-43 · Busca e comandos no Ctrl+K

> Da demo 02 (`demos/02-busca-e-comandos.html`).

**Decisão.** Ctrl+K (ou "/", fora de campo de texto) abre, no Fluxo, uma busca
única por **localizadores, transições, setores e comandos**. Há também uma
barra no topo do quadro que abre a mesma busca. A lógica é pura, em
`features/busca/buscar.ts`; a paleta só desenha e executa.

**Por que.** Com 40 ou 60 localizadores, achar um no quadro era dar zoom e
procurar no olho. E as ações moravam cada uma num menu, sem atalho de teclado
além do Delete.

**Como acha.** Ignora acento e caixa. A ordem favorece o nome que **começa**
com o termo depois de descontar o prefixo "[FAMÍLIA]" e o emoji; depois, uma
palavra que começa com ele; depois, o meio. O setor casa pelo rótulo ou pela
sigla exata e traz os localizadores dele, depois dos achados pelo nome. A
transição casa pelo resumo ou pelo nome de um recurso, e quando casou pelo
recurso a linha mostra qual. Atalhos e nós sem nome não aparecem; a seta que
chega num atalho conta nas entradas do localizador que ele representa.

**O que cada resultado faz.** Localizador: câmera até ele, selecionado, painel
aberto (`useIrParaNo`, o mesmo do D-30). Se está num grupo recolhido, vai até a
moldura, sem expandir: expandir seria gravar no plano. Transição: câmera no meio
das duas pontas e o painel dela. Setor: realça os localizadores dele, pelo mesmo
filtro da barra lateral. Sem resultado, "Criar localizador" com o nome digitado,
no centro da tela.

**Os comandos usam os rótulos dos menus** do cabeçalho (D-36), para quem achou
um comando na busca reconhecê-lo no menu depois. Os que editam somem em
visualização (D-19). "Enquadrar", "Novo localizador" e "Agrupar a seleção" moram
na paleta, porque precisam da câmera ou da seleção; os outros vêm do `App`.

**A paleta prende o foco.** Com o painel do localizador aberto, o seletor de
nome (react-select) tomava o foco de volta assim que a paleta o recebia, e o que
se digitava na busca renomeava o localizador. Visto no teste no Chrome.

**Fora, de propósito.** Os atalhos que a demo mostrava ao lado dos comandos
(N, Ctrl+S, Ctrl+G, Shift+1) não existem no app e não foram criados: Ctrl+S
brigaria com o "salvar página" do navegador, e um atalho de uma letra só dispara
sem querer. Também não há busca no Painel da unidade nem nos Mapas: o Ctrl+K só
vale no Fluxo, e o TipTap dos mapas pode querer a tecla.

**O que precisaria mudar para evoluir.** Para lembrar os mais usados, uma
chave de UI por silo, como as câmeras. Para buscar em todos os planos, a lista de
`features/canvas/outrosPlanos.ts` já existe, e o "ver no fluxo" do D-39 já abre
outro plano com o foco num nó.

---

## D-44 · Painéis com contexto: rota da transição, recursos em cartão, entradas e saídas

> Da demo 03 (`demos/03-paineis-com-contexto.html`).

**Decisão.** O painel da transição mostra **De → Para**, e cada ponta leva ao
localizador. Os recursos viram **cartões**, com o nome inteiro, a categoria, o
"Já criado no Eproc" e um botão "Detalhar" com rótulo; a regra de ATP mostra o
preenchimento dos três blocos (Regras · Ação · Filtros). O painel do
localizador ganha **Entradas e saídas**, que levam à transição, e o "Já existe
no Eproc" sobe para logo abaixo do nome.

**Por que.** O painel dizia só "ATP", e para saber de onde para onde era
preciso achar a seta. O recurso cabia numa linha, com nome cortado e um raio
sem rótulo, e nada dizia se a regra estava em branco.

**O estado dos blocos é um só.** `estadoBlocosAtp` (`domain/atp/estado.ts`)
decide o que é completo, parcial ou vazio, e lista o que falta. O cartão, a
navegação do modal e a frase do D-45 leem dali. Só o bloco Regras tem campo
obrigatório: ação e filtro vazios não pendem, ação sem tipo pende.

**Navegar vale em visualização.** As pontas da rota, as entradas e saídas e o
"Detalhar" (que vira "Ver") ficam fora do `fieldset` desligado (D-19). As
setas dos atalhos do localizador (D-30) contam como dele. O "ir para a
transição" saiu da paleta do D-43 para `useIrParaAresta`.

**"Nenhuma saída" só avisa** quando algo chega e nada sai, e o localizador não
é destino de descarte nem tem regra pendurada (D-38).

**O que precisaria mudar para evoluir.** O aviso de fim de linha poderia
aparecer também no quadro. A categoria do recurso ainda é um select no cartão;
se incomodar, vira selo com troca por menu.

---

## D-45 · A regra de ATP escrita em português

> Da demo 04 (`demos/04-detalhe-atp.html`).

**Decisão.** O "Detalhar ATP" mostra no topo a regra numa frase corrida
("Quando for juntada petição do tipo X, o processo que estiver em A vai para B
e sai de A. Então o Eproc executa…"), que muda a cada campo. O que falta
aparece grifado, e o grifo leva ao campo. À esquerda, os blocos com o estado
de cada um. "Copiar frase" põe o texto na área de transferência. No mapa
descritivo, a opção **"Em texto corrido"**, sob "Detalhe das regras de ATP e
das preferências", troca a lista de campos por essa frase.

**Por que.** O modal era uma rolagem longa, e quem estava em Filtros perdia de
vista o gatilho. Entender a regra exigia ler campo por campo, e o mapa herdava
isso.

**Como a frase nasce.** `features/checklist/fraseAtp.ts`, dos mesmos
formatadores do checklist (`fmtParametros`, `detalhesFiltros`) e do resumo dos
conjuntos (D-29, D-41): campo novo num descritor entra na frase sem tocar no
gerador. Sai em trechos (texto, valor, falta), e cada leitor desenha o seu: o
modal grifa, o mapa escreve HTML com negrito e itálico, o "Copiar" põe o que
falta entre colchetes. O texto do que falta é o de `estadoBlocosAtp`.

**Regra pendurada (D-38) não "vai para" o descarte**: a frase diz que o
processo fica onde está, e na limpeza, que perde o localizador tirado.

**Fora, de propósito.** A demo sugeria a frase também no checklist e no
Markdown copiado. Não entrou: o checklist já é a lista que a secretaria confere
na tela do Eproc, campo a campo, e duplicar a regra ali o alongaria. A
preferência não tem frase no modal, só no mapa, porque não tem os blocos.

**O que precisaria mudar para evoluir.** Para levar a frase ao checklist, basta
`fraseTexto(fraseAtp(...))` em `derive.ts`. Se algum tipo de controle soar
estranho, o ajuste é em `quando()`, um caso por tipo.

---

## D-46 · Regras de ATP na sincronização, no painel e vinculadas ao recurso

> Desenho aprovado em 04/10/2026 (`../ideia-regras-atp-na-sincronizacao.md`).
> Tira "ATPs cadastradas" do Roadmap FORA de escopo.

**Decisão.** "Sincronizar com a unidade" passa a trazer as regras de ATP em
dois níveis: **a lista sempre** (`automatizar_localizadores`, uma página só) e
**o detalhe quando pedido** (o formulário `automatizar_localizadores_alterar`
de cada regra, mais o XHR `montarDadosGatilho`). O detalhe completo é uma caixa
desmarcada no diálogo que agora precede a sincronização, com progresso "regra N
de M"; regra a regra, é o botão **"Sincronizar esta regra"** do modal da ATP.
O catálogo da unidade ganha `regrasAtp` (opcional, sem bump), e o recurso,
`Subitem.eprocAtp`, o nº da regra no Eproc (opcional, sem bump).

O Painel da unidade ganha a guia **"Regras de ATP"**: as regras agrupadas como
no Eproc, uma **observação livre** por regra e o selo **Em plano / Divergente /
Em nenhum plano**, contra todos os planos do silo. No modal da ATP, o nº
vinculado permite **preencher** o recurso com o detalhe do Eproc ou ver os
campos que **diferem**, e "Atualizar com o do Eproc".

**Por que.** O mapeamento real da unidade é quase todo o "como está" (89% dos
recursos já criados), e cada regra era copiada à mão: origem, destino, número,
resumo. Os planos citavam 178 das 287 regras só como texto, e nada dizia
quando o plano e o Eproc deixavam de bater.

**Como a coleta foi levantada (eproc1g, 21/10/2026, só leitura).**

- A listagem traz 279 regras numa página (4 MB). A situação é o checkbox
  `ativarDesativarRegra`; o "** DESATIVADA **" está em toda linha. Gatilho e
  filtros longos vêm duas vezes (`dadosResumidos_N` cortado, `dadosCompletos_N`
  inteiro). Nenhum controle que escreve (`acaoDesativar`, o checkbox) é tocado.
- No formulário, as **ações programadas** vêm inteiras em `hdnATP_n`
  ("DESCRIÇÃO|base64"), um `InfraDTO` serializado pelo PHP, inclusive quando há
  mais de uma — os campos visíveis mostram só a primeira. As strings são
  Latin-1 com entidades HTML; `infra/eproc/phpSerializado.ts` lê o formato.
- Origem e destino **não** saem do formulário com uma ponta só
  (`selLocalizadoresRemove` vem `[]` e o id fica em `hdnIdLocalizadorRemove`).
  Por isso as pontas vêm sempre da **lista**, por nome; o detalhe dá o resto.
- O filtro "Evento/Tipo de Petição" só existe nos `append('…')` do script, em
  inputs `name="…[]"`, uma posição por condição. Os filtros multi grandes vêm
  com o `<select>` vazio e as opções em `input#valueOptions<Campo>`.
- O coletor devolve só os controles, com a opção escolhida de cada `<select>`
  (≈ 20 KB por regra, de 2,2 MB): opção não escolhida pode ser nome de servidor
  e não sai da página. O detalhe completo, sem iframe, levou **5 min 37 s** para
  as 279 regras (≈ 1,2 s por regra, 5,7 MB de recortes), sem nenhuma falha. As
  216 ações programadas foram lidas do serializado sem erro; **37 regras têm
  mais de uma ação** (a nota de 04/10 dizia que nenhuma tinha).
- Os códigos de `selDiaSemanaDataControle` são 0 = domingo … 6 = sábado, os
  mesmos que o D-27 tinha adotado sem levantar.

**Coletor à parte.** `extension/coletor/regrasAtp.ts` é uma segunda injeção,
depois da coleta da unidade, e não um trecho dela: roda também sozinha, para
uma regra, e o progresso do detalhe completo é lido em paralelo
(`window.__planejoProgressoAtp`).

**Merge.** O **detalhe não trazido numa coleta é mantido** do catálogo
anterior, pelo nº; regra que saiu da lista sai com ele. E, como pré-requisito,
toda lista acessória que falha (modelos, textos padrão, ações preferenciais,
consultas salvas, regras) fica com a da última sincronização da mesma unidade —
o fallback que o D-35 fez só para as preferências. Sem isso, uma coleta
interrompida apagaria as regras já trazidas.

**A observação mora fora do catálogo**, numa chave do silo
(`observacoesAtp`), pelo nº — sincronizar regrava o catálogo inteiro, o mesmo
motivo das anotações do D-25.

**Presença e conferência** (`features/painel/presencaRegras.ts`,
`features/canvas/conferirRegra.ts`). Um plano cita a regra pelo `eprocAtp` ou,
na falta dele, pelo nº escrito no nome do recurso, numa regra pendurada ou numa
nota. "Divergente" é origem ou destino que não batem por nome (sem emoji,
acento e caixa; origem "Nenhum" confere pelo localizador do filtro "Que
Contenha" ou por uma entrada por evento), ou regra desativada. Campo a campo, a
régua é a do checklist (`detalhesAtp`). A conferência **nunca move a seta**: só
avisa da ponta diferente.

**Custo assumido.**
- O parser do detalhe é guiado pelos descritores (D-27): parâmetro de ação que
  o descritor não conhece é descartado. Ficam de fora os filtros de partes em
  lista ("Representante", "Pessoa") e o classificador de conteúdo.
- "Por Tempo na Situação" e "Verificação sem movimentação" não tinham amostra
  no levantamento; o parser lê o que é previsível e deve ser conferido.
- A observação, como as outras chaves da unidade, não vai para o servidor.

**O que precisaria mudar para evoluir.**
- Relatório "Conferir com a unidade" (demo 10), por tipo de divergência, e
  "aceito" guardado por regra: a presença já calcula a matéria-prima.
- Detecção automática dos destinos de descarte (D-38) pelo uso nas regras.
- Conjuntos de localizadores e de tipos de petição contra as listas das regras
  (ideia 1 do "Plano Trabalhado").

---

## D-47 · Desenhar a partir da regra, por clique

> Da demo 11 (`demos/11-desenhar-a-partir-da-regra.html`), aprovada em 06/10/2026.
> Resolve o "Gerar arestas" do Roadmap FORA de escopo, na forma "por clique".

**Decisão.** No Fluxo, "Unidade → Regras de ATP da unidade" (ou Ctrl+K) abre
uma lista lateral com as regras sincronizadas: primeiro as que tocam algum
localizador do plano, agrupadas como no Eproc; as demais pela busca. Arrastar
uma regra para o quadro, ou clicar no "+", abre uma **prévia** — as peças
novas tracejadas e o que vai mudar em frases. Só **"Desenhar"** aplica, num
`set` só da store (um salvamento). "Desenhar as N" faz o grupo inteiro.

**Por que.** O usuário desenha o "como está", copiando regra por regra. A
decisão de produto que o roadmap pedia ("diagramar o que já está lá muda a
premissa do app?") foi tomada em 06/10: pode, **desde que nada nasça sozinho**.

**Como a regra vira desenho** (`features/canvas/desenharRegra.ts`, pura):
- Localizador e transição que já existem são reaproveitados; a regra entra como
  mais um recurso (D-24). Transição manual que recebe a regra passa a ATP.
- **"A E B" no destino segue o D-42, não o leque da demo**: uma seta até o
  primeiro destino, os outros em `outrosDestinos`. O "E"/"OU" da origem vira
  `outrasOrigens` com a condição. Sem mudança de schema e sem contar a regra
  duas vezes no checklist.
- Origem "Nenhum": o localizador do filtro "Que Contenha" vira a origem; sem
  ele, uma entrada por evento (D-38), reaproveitada se o rótulo já existe.
  "Todos os localizadores" também vira entrada.
- Destino de descarte (P, o invisível): a regra fica **pendurada** na origem,
  manual se o tipo de controle é "Por Ação Manual".
- O recurso nasce **já criado** e com `eprocAtp`; com o detalhe no catálogo, a
  `AtpRule` vem preenchida, senão o resumo da lista vai para as Observações.
  Localizador novo nasce já criado, menos o de sistema (D-23).
- Regra que já está no plano (pelo `eprocAtp`) não é desenhada de novo.

**Custo assumido.** Não há desfazer no app: a prévia é a rede de proteção. A
posição das peças novas é simples (à direita da origem, empilhando); arrumar o
desenho continua sendo do usuário.

**O que precisaria mudar para evoluir.** Arrastar a regra para cima de um nó
específico (escolher a origem pelo alvo do arrasto); sugerir, no painel da
aresta, as regras do Eproc daquela transição ("Inserir" / "Vincular a…"), como
previa a nota de 04/10.

---

## D-48 · Primeira versão da loja só com o modo local

**Decisão.** A versão 0.16.0, que vai para a Chrome Web Store, traz só o modo
local. "Entrar com código de lotação" e "Criar nova lotação" aparecem na tela
de entrada, desligados e com o selo "Em breve". Tudo depende de uma chave,
`LOTACAO_DISPONIVEL` em `infra/sync/config.ts`.

**Por que.**
- O backend da lotação (Apps Script, D-8) protege o acesso com códigos que não
  podem ser revogados e funciona como "Qualquer pessoa". Funciona no piloto, mas
  levar isso para um público aberto exige outra conversa: política de
  privacidade com servidor de terceiros, limite de uso e suporte.
- Cada permissão do manifest passa pela revisão da Google. Sem lotação saem
  `script.google.com`, `script.googleusercontent.com`, `alarms` e
  `notifications`. Ficam `storage`, `unlimitedStorage`, `tabs`, `scripting` e
  os hosts do Eproc, e cada uma tem justificativa em `loja/privacidade-e-permissoes.md`.
- Anunciar o recurso como "Em breve" em vez de escondê-lo diz ao usuário para
  onde a ferramenta vai, sem prometer uma data.

**Como a chave age.**
- `manifest.config.ts`: as permissões e os hosts da lotação saem do manifest.
- `SYNC_API_URL` fica vazia, então o cliente responde "não configurada" e a URL
  nem entra no bundle.
- Tela de entrada: o modo local sobe e vira o botão principal. A lista
  "Lotações usadas neste navegador" fica escondida.
- O popup só abre o editor. O service worker não registra alarme nem ouvinte de
  notificação: sem a permissão, `chrome.alarms` não existe, e o worker morreria
  antes de atender o popup.
- O código da lotação continua todo lá e testado. O store não ganhou trava,
  porque a interface e a URL vazia já bastam.

**`key` fora do zip da loja.** A loja recusa o campo num item novo. A chave
pública que ela gera vai para `CHAVE_PUBLICA` só nos builds de
desenvolvimento, para que tenham o mesmo ID da versão publicada.

**Revisão antes do primeiro envio (dezembro/2026): sem `tabs`.** A permissão
`tabs` saiu do manifest. Ela faz o Chrome avisar, na instalação, que a
extensão "lê o seu histórico de navegação", o pior aviso possível para uma
ferramenta que se apresenta como local, e não era necessária:
- a aba do Eproc é achada por `chrome.tabs.query({ url: PADROES_EPROC })`, e o
  filtro por endereço vale sem `tabs` para as abas cobertas pelos
  `host_permissions`, que são justamente essas;
- a aba do editor, que não entra em `host_permissions`, é achada por
  `chrome.runtime.getContexts` (Chrome 116+), que devolve `tabId` e
  `windowId` dos documentos da própria extensão sem pedir permissão. Daí o
  `minimum_chrome_version: '116'`.
`tabs.update`, `tabs.create` e `windows.update` nunca dependeram de `tabs`.
Com isso, os avisos de instalação ficam só no acesso aos endereços do Eproc.

**O que precisaria mudar para evoluir.** Trocar a chave para `true` e publicar
uma versão nova, que passa por nova revisão por causa das permissões que
voltam. Antes disso: rever o D-8 (códigos revogáveis, talvez login), estender a
política de privacidade ao servidor e decidir quem paga e mantém o backend.

---

## D-49 · Criar localizadores na unidade, atrás de uma chave de build

> Pedido de 06/12/2026: "criar localizadores dentro da unidade, direto pela
> extensão (um script inseriria) e, talvez, até regras de ATP e classificadores
> de conteúdo". **Reabre** o item "Escrever no Eproc" do Roadmap FORA de escopo e
> o "só leitura" do [D-16](#d-16--catálogo-lido-direto-da-unidade-no-eproc).

**Decisão.** O app passa a **criar localizadores** na unidade do Eproc, em
"Unidade → Criar localizadores na unidade" (e Ctrl+K, e o botão "Criar na unidade…"
do checklist). O script injetado grava **direto**, mas só depois de: uma **prévia**
(o que vai criar, o que já existe, o que está bloqueado e por quê), a
**confirmação por clique** num botão que diz quantos e onde, e com **relatório por
item** (criado, já existia, não criado, não confirmado) e **releitura da lista**
para provar que o item está lá. Fase 1 só de localizadores; a regra de ATP e o
classificador de conteúdo ficam para fases seguintes, e o contrato já nasce
genérico (`ItemACriar.tipo`).

**A escrita é uma chave de build, desligada na loja.** `ESCRITA_DISPONIVEL`
(`infra/eproc/escrita.ts`) vem de `import.meta.env.VITE_ESCRITA`: `npm run
build:escrita` liga (lê `.env.escrita`); `npm run build` — o da loja — não. É
constante, e não função, para o Rollup apagar o ramo desligado e o `import()` do
coletor com ele. `npm run verificar:loja` (e o CI) falha se o build da loja trouxer
o coletor escritor, e `--com-escrita` confere o contrário. Por isso a ficha da
loja, a política de privacidade e a divulgação, que dizem "só leitura", seguem
verdadeiras **por construção**, não só porque a interface esconde o botão.

**Fatos medidos na tela de cadastro** (eproc1g/TJMG, perfil ULA 2ª V.FAM.SUC /
Gerente, 06/12/2026; fixtures `localizadorOrgaoNovo.html` e
`localizadorOrgaoListarControles.html`):

- O "Novo" da listagem é um `<button type="button">` com
  `onclick="location.href='…'"`, e **não** um `<a href>`: a URL sai do `onclick`.
  Leva `acao=localizador_orgao_cadastrar`, `acao_origem`, `acao_retorno` e `hash`. O
  mesmo URL carrega duas vezes (o hash não é de uso único para ler o formulário).
- O formulário é `#frmLocalizadorOrgaoCadastro`, POST urlencoded, com `hash` no
  `action`. Campos: `txtNomeLocalizador` e `txtSigLocalizador` (`maxlength` 120,
  **separados**), `selSinLocalizadorFixo` (S/N, padrão N), `txtDesLocalizador`
  (opcional) e escondidos (`selSinLocalizadorSistema`, `hdnIdOrgao`,
  `hdnIdUsuarioInclusao`, `hdnInclusao` etc.). O botão `sbmCadastrarLocalizadorOrgao`
  ("Salvar") aparece duas vezes, com o mesmo nome.
- `hdnIdLocalizador`, `hdnIdLocalizadorOrgao` e `hdnInclusao` **mudam a cada
  carregamento**, e o id pré-gerado **não** é o id final. Por isso o formulário é
  buscado de novo para cada item.
- A página valida no cliente: nome e sigla obrigatórios, **sem apóstrofo**.
- A página é **windows-1252**. O envio nativo grava `ção` como byte e `📝` como
  `&#128221;`; voltou idêntico na listagem. `URLSearchParams` mandaria UTF-8 e o Eproc
  leria `Ã§Ã£o`, então o coletor codifica à mão (`infra/eproc/codificacaoEproc.ts`).
  O `maxlength` vale **depois** de codificado: o emoji conta nove.
- **Sucesso:** o POST responde **302** para a listagem, com `id_localizador` e
  `id_localizador_orgao` na URL. Esse id **não** é o da linha da tabela nem o do
  `<select>`: o `eprocId` continua vindo da sincronização.
- A listagem filtra por sigla (`txtSiglaDescricaoLocalizador`) sem recalcular
  `hdnInfraHashCriterios`, mas o filtro depende de acento e emoji chegarem certos;
  a conferência usa a **lista inteira**, que não depende disso (o ensaio
  leu 449 siglas distintas, paginando).
- Há "Desativar Localizador Órgão" por linha: um item criado por engano se desfaz
  **pelo Eproc**, não pelo app. Desativado, some da listagem.
- Duplicata e mensagem de recusa **não foram medidas**: o coletor evita a duplicata
  (confere por nome antes de enviar) e lê a mensagem de `#divInfraMsg`/`.infraMsg`,
  que é palpite até o primeiro caso real.

**Por que.**

- O checklist já diz o que falta cadastrar, mas cadastrar à mão, item a item, é o
  gargalo. O D-47 mostrou que "prévia mais clique" é o molde que o usuário aceita
  para o app mexer no que importa.
- O usuário decidiu reabrir o "só leitura" e pediu gravar direto, com prévia.

**Como o coletor escritor se protege** (`extension/coletor/criarLocalizadores.ts`,
quarta regra do coletor no `CLAUDE.md`):

1. Confere antes de gravar: host liberado (`HOSTS_COM_ESCRITA`, só o eproc1g), tela
   de localizadores, e **unidade e perfil iguais aos do ensaio** — lidos da listagem
   que o servidor acabou de devolver, não da página aberta. Divergência: zero POSTs.
2. Nunca monta URL; segue o botão "Novo".
3. Um formulário novo por item.
4. **Nunca repete um POST.** Erro de rede ao enviar vira `naoConfirmado`, e a
   releitura final decide.
5. Confirma lendo: o 302 prova que o Eproc aceitou, e a lista inteira, que o item está lá.
6. Para quando não é mais seguro: sessão expirada, perfil sem "Novo", unidade
   trocada, tela inesperada, 3 falhas seguidas, teto de 50 itens, ou "Parar".
7. Um frame só (`allFrames` repetiria a escrita) e sem `setTimeout` para ritmo: a
   aba em segundo plano estrangula timers, e o `await` do `fetch` já espaça.

Os itens ficam identificados pela **posição** no lote, não pela `chave`: dois itens
com a mesma chave não podem se confundir. Cópias do mesmo localizador no plano
(`gemeos.ts`) viram **um** item, e todos os nós são marcados.

**O app só grava no plano o que a prévia mostrou e a pessoa confirmou**
(`marcarLocalizadoresCriados`, um `set`, como o `desenharRegras` do D-47): `ja_criado`
dos criados agora e dos que já existiam. Depois relê a unidade, **na mesma aba**
(`tabId` fixado), para trazer o `eprocId`. O D-17 continua valendo: o service
worker não escreve nada.

**Custo assumido.**

- O app passa a agir como o usuário na produção do tribunal. Não há transação nem
  desfazer pelo app: a prévia é a rede de proteção, e desativar é com o Eproc.
- Depende do DOM e do hash do Eproc. Se o formulário mudar, o ensaio recusa
  (`formularioOk`), em vez de gravar errado.
- Só o eproc1g do TJMG foi levantado. Os outros hosts do manifest ficam recusados.
- O build com escrita e o da loja saem na mesma pasta (`dist-ext`), para o ID da
  extensão não mudar; só o `verificar:loja` os distingue.

**Fora desta decisão.** Regra de ATP: precisa do `eprocId` dos localizadores (a Fase 1
o traz pela releitura), de um serializador do `hdnATP_n` (hoje só há leitor) e de
criar **desativada**, se o formulário permitir, porque regra ativa move processos de
verdade. Classificador de conteúdo: hoje é só um filtro de texto livre da ATP; falta
achar a tela, coletá-lo na sincronização e decidir onde o plano o guarda (**D-50**).

**O que precisaria mudar para evoluir.** Ligar a chave na loja é uma versão nova
(0.17.0) com os textos reescritos: `loja/ficha.md`, a finalidade única e a
justificativa de `scripting` e dos hosts em `loja/privacidade-e-permissoes.md`, a
política de privacidade (`.md`, `.html` e a cópia pública), o resumo do manifest, e
`divulgacao/` (e-mail, perguntas frequentes, WhatsApp/Teams, guia rápido em `.md`,
`.html` e `.pdf`, slides e `deck.json`). Antes disso, vale perguntar se o TJMG pede
ciência institucional para distribuir um build que grava no Eproc.

---

## D-51 · Tutorial narrado, embutido na extensão

(O D-50 está reservado pelo D-49 ao classificador de conteúdo.)

**Situação.** Planejado em 08/12/2026, nada implementado. O plano completo está
em `tutorial/PLANO.md`.

**Decisão.** Um tutorial narrado, no formato do podcast de revisão de Processo
Penal II (palco animado, legenda, capítulos, palavras-gatilho), em quatro
módulos para o servidor que nunca criou uma regra de ATP: conceitos, a
ferramenta, do plano ao Eproc (com capturas do Eproc) e armadilhas. A página e
a mídia vão dentro da extensão. Uma cópia do mesmo build vai para a web, para
divulgação.

**Por que um tutorial além dos slides.** O D-20 previa os dois sinais, e os dois
chegaram: o roteiro cresceu além do que cabe num modal, e o iniciante precisa
de mais que "onde fica o botão". Precisa entender o que é localizador e regra de
ATP, e depois cadastrar no Eproc o que planejou. Os 8 slides continuam como
boas-vindas e ganham um link para o tutorial completo.

**Por que embutido.**

- Funciona em qualquer rede e offline. O acesso a `workers.dev` pela rede do
  TJMG não foi testado, e proxies de tribunal costumam bloquear domínios
  desconhecidos.
- O tutorial acompanha a versão instalada: ninguém vê tela que a extensão ainda
  não tem. Os links do checklist para os capítulos ficam no mesmo pacote,
  garantidos por teste.
- Nenhum servidor externo. A política de privacidade não muda.

A cópia na web não é um segundo alvo do editor (D-15): é a mesma página
estática, para quem ainda não instalou.

**Por que um áudio por fala.** O podcast usou um MP3 único de 30 minutos, e isso
custou duas coisas: a legenda tinha tempo estimado, e pular trechos esperava o
download inteiro. Um arquivo por fala, com id estável e o hash do texto ao lado,
deixa a sincronização exata no nível da fala e faz uma mudança de interface
regenerar só as falas afetadas. A narração cita botões pelo nome, nunca pela
posição, para que mudar o layout invalide só a captura.

**Por que as capturas do Eproc trocam texto em vez de tarjar.** Antes de
capturar, um script troca na página os dados sensíveis por fictícios, com os
nomes do plano de exemplo. A imagem sai natural, sem dado real nos pixels, e a
cena lado a lado mostra o mesmo localizador no PlanejoEproc e no Eproc. Tarja em
CSS por cima da imagem não protege, porque a imagem original continua acessível.

**Custos assumidos.**

- Tamanho: a extensão tem 2,4 MB e o tutorial pode somar até uns 10 MB, com
  áudio em Opus e capturas em WebP.
- Toda correção do tutorial é uma versão nova na loja, com revisão da Google.
- A CSP (`script-src 'self'`) obriga a página a carregar scripts de arquivos
  `.js` separados.
- As capturas do Eproc envelhecem com as versões do Eproc. Cada capítulo do
  módulo C mostra quando foi conferido.

**O que precisaria mudar para evoluir.** Se as correções forem frequentes demais
para o ciclo da loja, a web vira a fonte e a extensão passa a só apontar para
ela, depois de confirmar que o endereço abre na rede dos tribunais. Se o tamanho
da extensão incomodar, o áudio sai do pacote e é baixado sob demanda, e o modo
leitura continua offline. Quando "Criar localizadores na unidade" (D-49) chegar
à loja, o capítulo `c1-localizador` ganha a versão pela extensão.

---

## D-52 · O teclado fica dentro da janela aberta

**Decisão.** Toda janela usa o hook `components/useJanela.ts`: o foco entra nela
ao abrir, Tab dá a volta lá dentro, Esc fecha (menos com uma lista aberta) e o
foco volta para quem abriu.

**Por que.** As janelas são `div`s com `aria-modal`, que sozinho não prende nada.
Com o Detalhar aberto, o Tab andava pela tela de trás e o texto digitado caía em
"Observação"; com Setores aberto, o Enter abria o Checklist por trás. Trocar por
`<dialog>` daria o mesmo de graça, mas mexeria no desenho e na impressão de onze
janelas de uma vez.

**O que fica fora.** O modal dos códigos da lotação (D-48), que não foi mexido.
A paleta de busca já tinha o seu próprio controle. O aviso de plano danificado
não fecha com Esc, porque é o único lugar que entrega a cópia.

**O que precisaria mudar para evoluir.** Passar as janelas para `<dialog>` e
apagar o hook.

---

## D-53 · Cada aba lembra o plano que tem aberto

**Decisão.** O plano aberto fica na memória da aba. A chave de ativo do storage
passa a dizer só qual foi o último aberto, para a próxima aba. Quando outra aba
grava o mesmo plano, o conteúdo entra sem tirar a seleção (`atualizarPlano`);
quando grava outro, nada muda na tela.

**Por que.** Com uma chave só para o navegador inteiro, criar ou duplicar um
plano numa aba trocava o plano da outra, e o save seguinte ia para o plano
errado. Além disso, o Zod reordena as chaves ao ler, e a comparação por texto
via mudança onde não havia: uma aba regravava o que a outra acabara de gravar, e
o painel em que se digitava fechava.

**O que não resolve.** Duas abas editando o **mesmo** plano ao mesmo tempo: vale
o último a gravar, campo nenhum é combinado.

**O que precisaria mudar para evoluir.** Gravar por item do plano em vez do
plano inteiro, ou avisar que o plano já está aberto em outra aba.

---

## D-54 · Deduplicar o que o Eproc devolve pelo nome exato, não pela régua sem decoração

**Decisão.** A sincronização deduplica a listagem dos Localizadores do Órgão (e
as ações preferenciais) por `chaveExata`: o mesmo texto a menos de espaços e da
forma Unicode. O casamento com o `<select>`, para anexar o id do Eproc, tenta a
sigla exata primeiro e só cai para `semDecoracao` quando a régua aponta para um
id só.

**Por que.** A caça a bugs de dezembro/2026 achou, na lista real de 362
localizadores de `listas_json/`, quatro pares de localizadores diferentes, com
ids diferentes, que `semDecoracao` juntava ("🚨 URGENTE 🚨"/"URGENTE",
"SISBAJUD - NEGATIVO"/"SISBAJUD-NEGATIVO", "🟢CEJUSC"/"[📌] CEJUSC",
".🍌 Petição"/"PETIÇÃO"). A sincronização descartava um de cada par e o outro
podia ficar com o id errado. A repetição que existe de fato na coleta é a mesma
linha vinda de duas páginas, e essa a régua exata pega.

**O que fica como estava.** O D-25 continua: anotações, sugestões e as cópias do
mesmo localizador no quadro seguem com `semDecoracao`, de propósito, para casar
"📝 Minutar" com "MINUTAR" no que o usuário digita.

**O que precisaria mudar para evoluir.** Usar o `eprocId` como identidade onde
ele existir, e só cair para o nome sem ele (sugestão S10-3 da caça a bugs).

---

## D-55 · "Mesmo localizador" depende do que a unidade tem

**Decisão.** Para dizer se dois nomes são o mesmo localizador, o app usa
`reguaDeNomes` (`infra/eproc/nomeLocalizador.ts`), que conhece os nomes do
catálogo da unidade. Enquanto só um localizador atende por aquele nome sem
emoji nem pontuação, a régua folgada (`chaveNome`) vale. Havendo dois, o nome
precisa ser o de um deles, a menos de espaço e caixa. Usam a régua: desenhar a
partir da regra, conferir a regra, a presença nos planos e as anotações.

**Por que.** Usando a tela em dezembro/2026, a regra que levava a um
localizador foi desenhada no quadro de outro, que só diferia no emoji, e a
anotação de um aparecia no outro. Exigir o nome exato em tudo criaria o erro
contrário: quem planeja escreve "Minutar" para "📝 Minutar", e o desenho passaria
a duplicar localizadores.

**O que isso trouxe.**

- A prévia avisa quando o plano já tem um localizador de nome parecido e, na
  unidade, os dois são diferentes.
- A anotação de localizador é gravada pelo nome exato. A chave antiga continua
  sendo lida, e nunca é reescrita: ela pode ser do outro.
- Isto revê a última parte do D-54 no que toca às anotações. As sugestões e as
  cópias no quadro seguem com `semDecoracao`.

**O que precisaria mudar para evoluir.** Guardar o `eprocId` no localizador do
plano quando ele vem do catálogo, e comparar por ele.

---

## D-56 · Unidades no modo local, trocadas no cabeçalho

**Decisão.** O modo local passa a ter várias unidades, uma aberta por vez em cada
aba do navegador. O botão "Modo local" vira o seletor. Cada unidade tem o seu
silo (`planejoeproc:uni:<id>:`), com planos, setores, painel, mapas, conjuntos e
catálogos próprios. Pacote com mais de um plano pergunta para onde vai, e o
padrão é uma unidade nova. Direção escolhida pelo usuário entre três demos
(`demos/14` a `16`), com a consulta da 15 e a comparação da 16 nas etapas
seguintes.

**Por que.**

- **O isolamento por prefixo já existia (D-9); faltava ter mais de um local.** Um
  pacote recebido caía na lista aberta e fundia os setores dele nos daqui.
- **A principal não muda de chave.** É o silo `planejoeproc:` de sempre, sem id.
  Não há migração, e quem tem uma unidade só continua lendo "Modo local".
- **Os catálogos passam a ser da unidade.** Eram do navegador: com uma chave
  `ativa` só, a 1ª Vara de Família sugeriria localizadores da 2ª Cível. Isto
  revê o D-7, o D-16 e o D-25 nesse ponto. Na lotação, o do navegador vale até
  ela gravar o seu.
- **A sincronização confere antes de gravar.** Se a aba do Eproc está noutra
  unidade (host e sigla; o login pode mudar), nada é gravado e a pessoa diz onde
  guardar. Trocar de unidade durante a leitura também não grava.
- **Nome repetido ganha a origem entre parênteses**, e os atalhos entre os planos
  que chegam acompanham: o D-40 procura por nome quando o id é de outro lugar.
- **O pacote diz de onde veio** (`origem`: nome, sigla e ids dos planos), sem subir
  a versão e sem o login do Eproc. Os ids servem à comparação de versões, e por
  isso são gravados desde já.
- **Excluir segue uma lista de chaves**, nunca o prefixo: `planejoeproc:` é começo
  de todas as outras. Chave nova por silo entra em `SUFIXOS_DA_UNIDADE`. Pelo mesmo
  motivo a principal não pode ser apagada, só esvaziada (D-18).

**O que precisaria mudar para evoluir.**

- Etapa 2: abrir o arquivo só para consulta, e mover ou copiar planos entre
  unidades (hoje, só salvando cópia e abrindo na outra).
- Etapa 3: comparar a versão nova de um arquivo com a que se tem, pelos `planoIds`.
- Arquivo de **um** plano ainda entra direto na unidade aberta.
- A conferência do Eproc acontece depois da leitura completa. Antes dela, pediria
  uma leitura só da identificação da aba.
- "Levar os planos locais" para uma lotação (D-48, desligada) só olha a principal.

---

## D-57 · Comparar com um arquivo que voltou

**Decisão.** "Comparar com um arquivo…", no menu Plano, mostra o que uma proposta
muda: localizadores, transições e recursos (regras de ATP, preferências, modelos)
que entram, mudam ou saem, campo a campo. É a primeira de cinco fases da demo 17
(`demos/17-comparar-propostas.md`), feita para quem cuida das ATPs e recebe
sugestões de várias pessoas. **Nesta fase só mostra; não altera o plano.**

**Por que.**

- **Três lados.** Compara a cópia enviada, o plano de hoje e a proposta
  (`domain/comparacao.ts`). Só com dois, o que mudou aqui depois do envio pareceria
  desfeito por quem propôs. O que os dois lados mexeram vem separado, no topo.
- **Salvar cópia já guarda a versão enviada.** Não há comando novo: "Salvar cópia"
  registra as três últimas de cada plano na unidade (`infra/storage/envios.ts`).
  Um "Enviar para propostas" à parte seria esquecido na hora em que importa.
- **A cópia de origem é a que menos difere da proposta**, e não a mais nova. O
  arquivo não precisa carregar marca nenhuma, e quem propõe pode usar uma versão
  anterior do app. A pessoa pode trocar a base.
- **As peças se reconhecem pelo id**, que o arquivo preserva. Apagada e refeita,
  vale o nome do localizador, as pontas da seta ou o número da regra, e só quando
  o par é único: com nomes repetidos, "sai" e "entra" é mais honesto que adivinhar.
- **Posição, "já criado" e número da regra não são mudança.** São fatos de cada
  lugar. Setor se compara pelo nome, porque o id muda de unidade para unidade.
- **Notas, molduras, entradas e atalhos** só geram um aviso no rodapé.

**O que precisaria mudar para evoluir.**

- Fase 2: o quadro só leitura com as marcações, a seleção e "Como fica".
- Fase 3: aplicar no plano, com "alterar" e "desativar" no checklist. As
  dependências já saem do cálculo (`Mudanca.depende`).
- Fase 4: várias propostas ao mesmo tempo. Fase 5: a devolutiva.
- Cópias salvas antes desta versão não foram guardadas: a comparação usa o plano
  de hoje e avisa.

---

## D-58 · A comparação dentro do desenho, com decisões

**Decisão.** A comparação do D-57 abre no próprio desenho do plano, só leitura e
navegável: verde com `+` entra, âmbar com `±` muda, vermelho com `−` sai. Cada
mudança tem etiqueta com caixa de seleção, e se aceita, recusa ou deixa para
discutir, uma a uma ou em lote. "Como fica" mostra o plano só com o que foi
aceito. A lista da fase 1 continua, com as mesmas decisões. **Ainda não grava no
plano**, e fechar a janela perde as decisões, depois de perguntar.

**Por que.**

- **Um cálculo só.** `aplicarMudancas` (`domain/aplicarMudancas.ts`) devolve outro
  plano com as mudanças dadas. Ele desenha o quadro marcado e o "Como fica", e é o
  que a gravação vai usar: a prévia não promete o que o plano não recebe.
- **Peças de desenho próprias.** As do quadro do app leem setores, atalhos e
  molduras do plano aberto na store, e o botão de recolher moldura altera esse
  plano. As classes de CSS são as mesmas.
- **O traço é da seta, a etiqueta é da regra.** Regra nova em seta que já existe
  não faz a seta parecer nova.
- **O que é necessário entra junto, e a tela diz.** Deixar de aceitar o localizador
  devolve a "sem decisão" o que dependia dele.
- **Em lote, o que você também mexeu não é aceito.** Fica marcado, com o primeiro
  aberto. Aceitar vendo o painel é a escolha.
- **Retirada que leva trabalho seu é divergência.** Se depois do envio você ligou
  algo ao localizador que a proposta retira, o painel lista o que sairia junto.
- **O que entra chega por fazer e sem número do Eproc**, que são fatos do lugar de
  onde a proposta veio. A posição desce até não cobrir outro localizador.

**O que precisaria mudar para evoluir.**

- Fase 3: gravar o "Como fica" no plano, com cópia de segurança antes, e dizer no
  checklist o que é "alterar" e "desativar". Hoje a regra alterada mantém o "já
  criado" que tinha.
- Guardar as decisões para continuar depois (fase 5).
- Molduras aparecem sempre abertas no quadro da comparação.

---

## D-59 · Aplicar a proposta e dizer o que fazer no Eproc

**Decisão.** "Aplicar no plano" grava o "Como fica" da comparação. O checklist
passa a ter três tarefas: criar, **alterar** (selo no item, com uma linha por campo)
e **desativar** (grupo "Desativar no Eproc"). "Desfazer o que veio da proposta", no
menu Plano, volta o plano ao que era antes.

**Por que.**

- **A tarefa sai da diferença entre antes e depois**, e não das decisões
  (`features/comparacao/pendencias.ts`). Vale para qualquer caminho até o mesmo
  resultado, inclusive a regra que muda porque a seta foi religada.
- **`alterar` é texto gravado na peça.** O plano não guarda a versão anterior, e
  sem o texto o checklist diria só "mudou". A peça volta a "por fazer"; marcada,
  volta a "já criada". Uma segunda alteração antes da primeira ser feita se soma.
- **`Plano.retiradas` guarda o que saiu.** A peça não está mais no desenho para
  lembrar. Só entra o que existia no Eproc. Se a peça volta, sai da lista.
- **Setor, observação e ação preferencial mudados não pedem alteração**: o Eproc
  não tem os dois primeiros, e a ação é vinculada ou desvinculada à parte.
- **Cópia antes, ou nada.** Se a versão anterior não couber no armazenamento, não
  se aplica. Também não se aplica se outra aba mudou o plano durante a comparação.
- **Campos opcionais, sem versão nova do esquema**, como no D-23 e no D-46.
- "Criar na unidade" (D-49) bloqueia o localizador por alterar: criá-lo deixaria
  dois na unidade, o de nome antigo e o novo.

**O que precisaria mudar para evoluir.**

- Só a última aplicação de cada plano se desfaz, e desfazer perde o que veio depois.
- Editar à mão uma regra já criada ainda não a marca como "alterar".
- O app não sabe se outro plano usa o localizador a desativar; o item pede para
  conferir.

---

## D-60 · Várias propostas para o mesmo plano

**Decisão.** "Comparar com arquivos…" aceita vários de uma vez. As mudanças se
juntam por peça: propostas iguais viram uma versão só, e as diferentes pedem
escolha. Numa regra que todos alteram, escolhe-se campo a campo (como está hoje, a
de cada pessoa ou "Juntar todas"); quando uma muda e outra retira, a versão inteira.

**Por que.**

- **Cada proposta contra a cópia de que partiu.** Comparar uma com a outra
  mostraria como divergência o que só mudou entre os dois envios.
- **Peça nova de mesmo nome é a mesma peça** (`domain/compararVarias.ts`). Duas
  pessoas que criam "Verificar Paralisados" criaram ids diferentes, e aceitar as
  duas poria dois localizadores iguais no plano. O que já existia nunca é
  reconhecido pelo nome.
- **"Juntar todas" só quando ninguém tirou nada.** Somar listas em que alguém
  retirou um item o traria de volta sem avisar; nesse caso a opção não aparece.
- **Nada vem escolhido**, e em lote o que tem mais de uma versão não é aceito.
- **O que se contradiz não convive.** Aceitar a retirada de um localizador devolve
  a "sem decisão" a regra de outra pessoa que o usa.
- O nome de quem propôs sai do nome do arquivo e pode ser corrigido na tela.

**O que precisaria mudar para evoluir.**

- Localizador e transição com versões diferentes de entrada só se escolhem
  inteiros.
- Não há como escrever ali um valor que ninguém propôs; ajusta-se no plano depois.

---

## D-61 · A comparação fica guardada, e cada pessoa recebe resposta

**Decisão.** Propostas, decisões e comentários ficam guardados por plano até
"Encerrar comparação". Depois de aplicar, a janela segue aberta na "Devolutiva": um
texto por pessoa, para copiar.

**Por que.**

- **Decidir propostas de cinco pessoas não cabe numa sentada**, e as propostas não
  chegam no mesmo dia. Um arquivo novo se junta à comparação em andamento.
- **A decisão leva a assinatura do que foi visto** (versões e campos). Se chega uma
  versão diferente, ou o plano muda naquele ponto, a pessoa decide de novo. Outra
  proposta igual a uma existente não derruba a decisão.
- **A proposta guarda a cópia de que partiu.** O app mantém só as três últimas
  cópias salvas (D-57), e a base sumiria no meio da comparação.
- **O que foi aplicado sai da lista e fica em `aplicadas`**, com o destino da
  proposta de cada um. Sem isso, a versão preterida voltaria como mudança nova.
  Desfazer a aplicação (D-59) devolve os itens, com as decisões.
- Texto, e não arquivo: vai por e-mail ou Teams, e quem recebe não precisa do app.

**O que precisaria mudar para evoluir.**

- A comparação guardada não vai na cópia do plano: fica neste navegador.
- Duas abas na mesma comparação: vale a que guardar por último.
- O comentário é um por mudança, igual para todos que a propuseram.

---

1. Atribuir ID sequencial (`D-N`).
2. Estrutura: **Decisão** (1 frase) → **Por que** → **O que precisaria mudar para evoluir**.
3. Mencionar `decisoes.md#D-N` no commit ou no comentário do código onde a decisão se manifesta, para o leitor futuro encontrar o porquê.
