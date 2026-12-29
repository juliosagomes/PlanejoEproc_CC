# Módulo A · Os conceitos

Para quem nunca criou uma regra de ATP. Os exemplos vêm todos do plano de
exemplo, "Vara Cível · Conhecimento", que reaparece nos módulos B e C.

---

## a1-localizador · O localizador é uma fila de trabalho

### a1-01
Cena: cards, três localizadores do exemplo, apagados
Gatilhos: "localizadores"

No Eproc, todo processo da vara está em pelo menos um localizador. Pense no
localizador como uma fila. Ele junta os processos que estão esperando a mesma
coisa.

### a1-02
Cena: cards, acende "Ag. Contestação"
Gatilhos: "Ag. Contestação"

Alguns localizadores são de espera. "Ag. Contestação" junta os processos em que
o prazo da contestação está correndo. Ninguém precisa abrir esses processos
agora. Eles só estão aguardando.

### a1-03
Cena: cards, acende "Analisar Contestação" e depois "Conclusos para Decisão"
Gatilhos: "Analisar Contestação", "Conclusos para Decisão"

Outros são de trabalho. "Analisar Contestação" junta os processos em que a
contestação chegou e alguém da secretaria precisa ler. "Conclusos para Decisão"
é uma fila do gabinete.

### a1-04
Cena: um processo, representado por um cartão, aparece em dois localizadores ao
mesmo tempo
Gatilhos: "mais de um"

Um processo pode estar em mais de um localizador ao mesmo tempo. Isso vai
importar daqui a pouco, quando falarmos das regras.

### a1-05
Cena: cards, cada localizador ganha a sigla do setor (P, S, G)
Gatilhos: "setor", "sua fila"

Quando a vara organiza bem os localizadores, cada setor abre o Eproc e sabe o
que fazer. Basta olhar a sua fila.

---

## a2-como-anda · Como o processo muda de localizador

### a2-01
Cena: cards, três colunas vazias: Manual, Preferência, ATP
Gatilhos: "três jeitos"

O processo muda de localizador de três jeitos. A diferença entre eles é quanto
depende de alguém lembrar.

### a2-02
Cena: cards, acende "Manual", com a seta cinza tracejada do quadro
Gatilhos: "manual"

O jeito manual é o mais simples. Alguém da vara abre o processo e troca o
localizador. Funciona, mas depende de a pessoa lembrar de fazer, e de saber
para onde mandar.

### a2-03
Cena: cards, acende "Preferência", com a seta verde do quadro
Gatilhos: "preferência", "evento", "minuta"

Na preferência, a pessoa ainda age, mas o caminho já está pronto. A preferência
é um ato configurado de antemão, como um evento ou uma minuta, que já leva o
processo para o localizador certo. Quem pratica o ato não precisa lembrar para
onde o processo vai.

### a2-04
Cena: cards, acende "ATP", com a seta azul animada do quadro
Gatilhos: "ATP", "sozinho"

Na ATP, ninguém precisa fazer nada. ATP quer dizer Automatização de Tramitação
Processual. É uma regra cadastrada na unidade: quando alguma coisa acontece no
processo, o Eproc o leva sozinho para outro localizador.

### a2-05
Cena: flow, "Ag. Contestação" → contestação juntada → "Analisar Contestação",
com a bolinha andando
Gatilhos: "Ag. Contestação", "contestação", "Analisar Contestação"

Um exemplo. O processo está em "Ag. Contestação". O réu junta a contestação. A
regra de ATP percebe a petição e, na mesma hora, leva o processo para
"Analisar Contestação". Ele já está na fila de quem vai ler.

### a2-06
Cena: pergunta

Agora você decide qual dos três jeitos serve para cada situação.

> Na tela: **1.** O prazo da contestação terminou e o réu não respondeu. O
> processo deve ir para "Decorrido Prazo de Contestação".
> Resposta: **ATP.** O Eproc lança o evento "Decorrido prazo", e a regra pode
> reagir a ele. Ninguém precisa conferir prazo por prazo.
>
> **2.** A secretaria leu a contestação e vai intimar o autor para a réplica. O
> processo deve ir para "Ag. Réplica".
> Resposta: **Preferência.** Alguém decide intimar. A preferência junta a
> intimação e a mudança de localizador num ato só.
>
> **3.** Depois da réplica, o juiz entende que dá para julgar sem provas. O
> processo vai para "Conclusos para Sentença".
> Resposta: **Manual.** É uma decisão caso a caso, que nenhum evento antecipa.

---

## a3-regra-atp · O que uma regra de ATP diz

### a3-01
Cena: tela, o cartão da regra "Contestação juntada" no quadro do exemplo
Gatilhos: "Contestação juntada"

Toda regra de ATP responde às mesmas perguntas. Vamos usar uma regra do exemplo,
"Contestação juntada", e responder uma por uma.

### a3-02
Cena: flow, seis etapas: origem, tipo de controle, destino, comportamento da
origem, ação programada, filtros. Acende a primeira
Gatilhos: "origem", "Ag. Contestação"

Primeira pergunta: onde o processo está. É o localizador de origem, aqui
"Ag. Contestação". A regra só olha para os processos que estão nele.

### a3-03
Cena: flow, acende "tipo de controle"
Gatilhos: "tipo de controle", "Por Tipo de Petição", "nove", "por data"

Segunda: o que faz a regra agir. O Eproc chama isso de tipo de controle. Aqui é
"Por Tipo de Petição", e o tipo escolhido é contestação. Existem nove tipos de
controle. Os mais usados reagem a um evento, a uma petição ou a um documento, e
agem na hora. Outro muito usado é o "Por Data ou Periodicamente": a regra roda
uma vez por dia, de manhã.

### a3-04
Cena: flow, acende "destino"
Gatilhos: "destino", "Analisar Contestação"

Terceira: para onde o processo vai. É o localizador de destino, aqui "Analisar
Contestação".

### a3-05
Cena: flow, acende "comportamento da origem"
Gatilhos: "comportamento", "sai", "nos dois"

Quarta: o que acontece com a origem. O campo se chama "Comportamento do
Localizador ORIGEM". Ele decide se o processo sai de "Ag. Contestação" ao entrar
no destino, ou se fica nos dois. Nesta regra, ele sai.

### a3-06
Cena: flow, acende "ação programada"
Gatilhos: "ação programada", "localizador de erro"

Quinta, e opcional: o que mais o Eproc faz depois de mover o processo. São as
ações programadas, como lançar um evento ou expedir uma intimação. Se uma ação
falhar, o processo vai para o localizador de erro, para alguém ver o que
aconteceu. Esta regra não tem ação.

### a3-07
Cena: flow, acende "filtros"
Gatilhos: "filtros", "classe"

Por último, os filtros opcionais. Eles restringem a regra, por exemplo, a uma
classe processual.

### a3-08
Cena: tela, a frase da regra escrita no topo da janela "Detalhar" do
PlanejoEproc, acendendo trecho por trecho
Gatilhos: "quando for juntada", "vai para", "sai de"

Juntando tudo, a regra diz isto: quando for juntada petição do tipo
contestação, o processo que estiver em "Ag. Contestação" vai para "Analisar
Contestação" e sai de "Ag. Contestação". O PlanejoEproc escreve assim cada
regra que você planeja. É essa frase que você vai cadastrar no Eproc.

---

## a4-modelos · Modelos e textos padrão

### a4-01
Cena: cards, "Modelo"
Gatilhos: "modelo"

Modelo é o texto de um documento que a vara usa sempre, como um despacho ou uma
intimação. Quem vai redigir abre o modelo e só completa o que muda de um
processo para outro.

### a4-02
Cena: cards, "Texto padrão"
Gatilhos: "texto padrão"

Texto padrão é um trecho menor, que entra no meio de outro documento. Um
parágrafo que se repete em várias decisões, por exemplo.

### a4-03
Cena: tela, a transição "Intimar para réplica" no quadro, com os recursos
atrelados: a preferência e o modelo "Intimação para réplica"
Gatilhos: "réplica", "modelo"

Eles entram no plano porque muitas transições dependem deles. Para intimar o
autor para a réplica, a vara precisa do modelo dessa intimação. Se o modelo não
existir, a transição fica bonita no desenho e não funciona no dia a dia.

### a4-04
Cena: cards, "Ação programada" ligada a "Modelo"
Gatilhos: "minuta"

Uma regra de ATP também pode usar um modelo. Uma das ações programadas cria a
minuta sozinha, a partir do modelo escolhido.

---

## a5-planejar · Por que desenhar antes de cadastrar

### a5-01
Cena: tela, o grupo "Contestação" do quadro, com as duas setas que saem de
"Ag. Contestação"
Gatilhos: "duas regras"

Cada regra, sozinha, é simples. A dificuldade aparece quando elas se encontram.
De "Ag. Contestação" saem duas regras: uma para quando a contestação chega,
outra para quando o prazo termina sem resposta.

### a5-02
Cena: flow, a seta "Prazo decorrido" acende. Um cartão do autor, com o prazo
dele encerrado, desce de "Ag. Contestação" para "Decorrido Prazo de
Contestação", enquanto o prazo do réu ainda corre
Gatilhos: "Decorrido prazo", "autor", "antes da hora"

A regra do prazo reage ao evento "Decorrido prazo". Só que o Eproc lança esse
evento sempre que um prazo termina, inclusive o do autor. Pensada sozinha, a
regra tiraria o processo de "Ag. Contestação" antes da hora, com o réu ainda no
prazo. Quem olha as duas saídas juntas pergunta o que mais lança aquele evento.
A resposta é um filtro, que você vai cadastrar no módulo C.

### a5-03
Cena: um localizador sem nenhuma seta saindo, piscando
Gatilhos: "sem saída", "nenhum setor"

Outro problema comum é o localizador sem saída. Os processos entram, nenhuma
regra os tira dali, e nenhum setor abre aquela fila. Eles ficam parados sem que
ninguém perceba.

### a5-04
Cena: o quadro inteiro do exemplo
Gatilhos: "desenhar", "PlanejoEproc"

Desenhar antes mostra esses buracos no papel, quando corrigir ainda é fácil. O
PlanejoEproc serve para isso: você desenha o fluxo, confere, e só então
cadastra no Eproc.
