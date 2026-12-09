# c3-regra-atp · Cadastrar a regra de ATP, campo por campo

Capítulo piloto do módulo C. A regra é "Prazo de contestação decorrido", do
plano de exemplo: a única regra de ATP do grupo "Contestação" que ainda está
pendente no checklist. O destino dela, "Decorrido Prazo de Contestação", é
criado no capítulo `c1-localizador`.

Regra no plano:

| Campo | Valor |
|---|---|
| Localizador ORIGEM | Ag. Contestação |
| Localizador DESTINO | Decorrido Prazo de Contestação |
| Comportamento do Localizador ORIGEM | Remover o processo do(s) localizador(es) informado(s) |
| Tipo de Controle | Por Evento: "Decorrido prazo" |
| Executar Ação | nenhuma |
| Filtros Opcionais | Prazo: "Processos COM prazo FECHADO por evento/petição da regra (inclusive decurso de prazo) - prazo DO POLO PASSIVO" |

Capturas necessárias do Eproc, com dados trocados (`../PLANO.md`, Capturas): o
caminho do menu até a lista de regras, a tela "Cadastrar Nova Regra de ATP"
vazia, a mesma tela preenchida e a lista de regras com a regra nova e o número
dela. Os `[captura: ...]` se resolvem ao capturar essas telas.

---

### c3-01
Cena: tela, o checklist do exemplo, com o item "Prazo de contestação decorrido"
destacado
Gatilhos: "checklist", "Prazo de contestação decorrido"

Vamos cadastrar no Eproc uma regra do plano de exemplo: "Prazo de contestação
decorrido". No checklist ela ainda está pendente. O localizador de destino dela
já foi criado no capítulo sobre localizadores.

### c3-02
Cena: tela, o quadro do exemplo: clique na seta entre "Ag. Contestação" e
"Decorrido Prazo de Contestação", painel aberto, botão "Detalhar" do recurso
destacado
Gatilhos: "seta", "Recursos atrelados", "Detalhar"

Primeiro, no PlanejoEproc, abra a regra. Clique na seta entre "Ag. Contestação"
e "Decorrido Prazo de Contestação". No painel, em "Recursos atrelados", clique
em "Detalhar". Deixe essa janela aberta ao lado. Ela é o seu roteiro.

### c3-03
Cena: tela, o caminho do menu do Eproc até a lista de regras de ATP, um item
por vez
Gatilhos: "Automatizar Tramitação Processual", [captura: botão de regra nova]

Agora vá ao Eproc. No menu, clique em "Automatizar Tramitação Processual -
ATP". Abre a lista de regras da unidade. Peça uma regra nova.

[captura: o rótulo do botão de regra nova, para a fala citá-lo pelo nome.]

### c3-04
Cena: par, as duas telas vazias lado a lado. Os três blocos acendem nos dois
lados ao mesmo tempo
Gatilhos: "Regras", "Executar Ação", "Filtros Opcionais"

Compare as duas telas. O Eproc tem três blocos: Regras, Executar Ação e Filtros
Opcionais. O PlanejoEproc tem os mesmos três, com os mesmos nomes e na mesma
ordem. É só copiar de um lado para o outro, de cima para baixo.

### c3-05
Cena: par, acendem "Localizador ORIGEM" e depois "Localizador DESTINO", nos dois
lados
Gatilhos: "origem", "Ag. Contestação", "destino", "Decorrido Prazo de Contestação"

No bloco Regras, comece pelas pontas. Localizador de origem: "Ag. Contestação".
Localizador de destino: "Decorrido Prazo de Contestação". Os nomes são iguais
dos dois lados, porque o plano usa os localizadores que a unidade já tem.

### c3-06
Cena: par, acende "Comportamento do Localizador ORIGEM"
Gatilhos: "comportamento", "remover"

Em seguida, o comportamento da origem. Escolha "Remover o processo do
localizador informado". Assim o processo sai de "Ag. Contestação" quando chega
ao destino.

### c3-07
Cena: par, acende "Tipo de Controle". Do lado do Eproc, o campo do evento
aparece depois da escolha
Gatilhos: "Tipo de Controle", "Por Evento", "Decorrido prazo"

Agora o tipo de controle. Escolha "Por Evento". A tela passa a mostrar o campo
do evento. Escolha "Decorrido prazo".

[captura: o rótulo do campo do evento, para a cena acender o campo certo.]

### c3-08
Cena: par, o bloco Executar Ação vazio nos dois lados
Gatilhos: "Executar Ação", "localizador de erro"

O bloco Executar Ação fica vazio, porque esta regra só move o processo. Quando
o plano tiver uma ação programada, ela aparece aqui, com o localizador de erro.

### c3-09
Cena: par, acende o filtro "Prazo" nos dois lados, com a opção do polo passivo
Gatilhos: "Filtros Opcionais", "autor", "Prazo", "polo passivo"

Os Filtros Opcionais, nesta regra, são indispensáveis. O Eproc lança "Decorrido
prazo" sempre que um prazo termina, inclusive o do autor. Sem filtro, o
processo sairia de "Ag. Contestação" antes da hora. No filtro "Prazo", escolha
"Processos com prazo fechado por evento ou petição da regra", na opção do polo
passivo. Assim a regra só age quando o prazo que terminou é o do réu.

### c3-10
Cena: par, as duas telas preenchidas. Cada campo acende em sequência, como numa
conferência
Gatilhos: "compare", "de verdade"

Antes de salvar, compare as duas telas campo por campo. A regra nasce ativa.
Assim que você salva, ela passa a mover processos de verdade.

### c3-11
Cena: tela, a lista de regras do Eproc com a regra nova e o número dela
destacado
Gatilhos: "salve", "número"

Salve. Na lista de regras, a regra nova aparece com um número. Anote esse
número.

### c3-12
Cena: tela, a janela "Detalhar" do PlanejoEproc: campo "Nº da regra no Eproc"
preenchido, e depois o cartão do recurso com "Já criado no Eproc" marcado
Gatilhos: "Nº da regra no Eproc", "Já criado no Eproc", "checklist"

De volta ao PlanejoEproc, escreva o número no campo "Nº da regra no Eproc". No
cartão do recurso, marque "Já criado no Eproc". No checklist, o item aparece
riscado e passa a contar como concluído.

### c3-13
Cena: tarefa

Não crie regras de teste na unidade: toda regra salva age sobre processos
reais. Pratique no plano de exemplo.

> Na tela: **Agora faça você.** No plano de exemplo, abra a regra "Prazo de
> provas decorrido", no grupo "Provas". Ela também está pendente. Compare com a
> regra que acabamos de cadastrar: quais campos mudam?
> Resposta: as pontas. A origem é "Ag. Especificação de Provas" e o destino
> é "Decorrido Prazo de Provas". O tipo de controle e o evento são os mesmos.
> [ Feito ]

[conferir: a regra de provas precisa de filtro de prazo? Na especificação de
provas, em geral, as duas partes são intimadas. O filtro do polo passivo, sozinho,
faria a regra agir quando termina o prazo do réu, mesmo com o do autor aberto.
Qual opção você usaria? Conforme a resposta, o exercício passa a perguntar
também pelo filtro.]
