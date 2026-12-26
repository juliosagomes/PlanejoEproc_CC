# Ficha da Chrome Web Store

Textos para colar no painel do desenvolvedor, aba **Ficha da loja**
(Store listing). Versão 0.16.0, só modo local (decisoes.md#D-48).

## Campos

| Campo | Valor |
|---|---|
| Nome | PlanejoEproc |
| Resumo (vem do manifest, até 132 caracteres) | Desenhe localizadores, transições e regras de ATP da sua unidade no Eproc e gere o checklist do que configurar no sistema. |
| Categoria | Produtividade → Ferramentas |
| Idioma | Português (Brasil) |
| Ícone da loja | `loja/imagens/icone-loja-128.png` (arte de 96 px com 16 px de margem, como a loja pede) |
| Site oficial | (deixar em branco, ou o link do repositório se ele for público) |
| URL de suporte | mailto:julio.sa@tjmg.jus.br |
| E-mail de contato (aba Conta) | julio.sa@tjmg.jus.br |
| Nome do publicador | Júlio Henrique de Sá Gomes |
| Status de comerciante (DSA, UE) | Não comerciante: extensão gratuita, sem venda |

## Descrição

Copie a partir da linha abaixo.

---

O PlanejoEproc é um quadro para planejar o fluxo de trabalho da sua unidade no Eproc antes de configurá-lo no sistema.

Cada localizador vira uma caixa no quadro, e as setas entre eles são as transições: regra de ATP, ação preferencial ou movimentação manual. Você desenha como os processos devem andar, detalha cada regra e, no fim, a extensão gera a lista do que precisa ser cadastrado no Eproc, com o progresso de cada item.

O QUE DÁ PARA FAZER

• Desenhar o fluxo da unidade com localizadores, grupos, notas, atalhos e entradas por evento.
• Detalhar regras de ATP com os mesmos blocos da tela "Cadastrar Nova Regra de ATP": Regras, Executar Ação e Filtros Opcionais. A regra também aparece escrita em português, para conferir se diz o que você quer.
• Marcar quem trabalha cada localizador, por setor ou por servidor.
• Montar o painel da unidade com as filas de trabalho de cada setor e conferir se algum localizador ficou sem fila.
• Escrever mapas descritivos do fluxo, em documento ou em slides, com a figura do fluxo pronta para imprimir.
• Gerar o checklist do que configurar no Eproc e acompanhar o que já foi feito.
• Buscar localizadores, regras e comandos com Ctrl+K.
• Salvar uma cópia do plano em arquivo e abri-la em outro computador.

LER A UNIDADE DIRETO DO EPROC

Com o Eproc aberto e logado em outra aba, o menu Unidade → "Sincronizar com a unidade" traz para o planejamento os localizadores, as preferências, os modelos, os textos padrão, as ações preferenciais, as consultas salvas e as regras de ATP já cadastradas. A leitura acontece só quando você clica, usa a sua própria sessão e não altera nada no Eproc.

Quem não pode sincronizar consegue importar o catálogo de localizadores pela planilha que o próprio Eproc exporta.

SEUS DADOS FICAM NO SEU NAVEGADOR

Os planos ficam guardados só neste navegador. A extensão não tem servidor, não envia dados a terceiros e não usa ferramenta de análise.

EM BREVE: TRABALHO EM EQUIPE

Uma próxima versão vai permitir criar uma lotação e entrar numa lotação com um código, para a equipe compartilhar os mesmos planos. Os dois botões já aparecem na tela de entrada, desligados até lá.

ENDEREÇOS DO EPROC ATENDIDOS

A sincronização funciona nos endereços *.jus.br/eproc, eproc1g, eproc2g, eprocV2_prod_1grau, eprocV2_prod_2grau, eproc_1g_prod, eproc_2g_prod e eproc2trf4. O planejamento em si funciona sem o Eproc.

AVISO

O PlanejoEproc é uma ferramenta independente, feita por um servidor do TJMG. Não é produto oficial do TJMG, do TRF4 nem de outro tribunal ou mantenedor do Eproc.

Dúvidas e sugestões: julio.sa@tjmg.jus.br

---

## Imagens

| Peça | Tamanho | Arquivo |
|---|---|---|
| Capturas de tela (1 a 5) | 1280×800 | `loja/imagens/captura-1-fluxo.png` … `captura-5-mapa.png` |
| Bloco promocional pequeno (opcional; sem ele o item aparece depois nos resultados) | 440×280 | `loja/imagens/promo-pequeno-440x280.png` |
| Bloco promocional grande (opcional; só para destaque na loja) | 1400×560 | `loja/imagens/promo-grande-1400x560.png` |

Ordem sugerida das capturas: fluxo, regra de ATP, checklist, painel da unidade, mapa descritivo. As capturas saem do espelho com `ESPELHO_LOJA=1 npm run build:espelho` (marca v1 e marcadores no lugar do nome e do e-mail do rodapé); o mapa usa `editor.html?zerar=1&entrar=local&tema=claro&gerarMapa=1`. Todas usam o plano fictício `loja/exemplos/demo-vara-civel.json`, gerado por `node loja/exemplos/gerar-demo.mjs`.
