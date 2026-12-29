# Política de privacidade do PlanejoEproc

Vigente a partir da versão 0.16.0, de dezembro de 2026.

O PlanejoEproc é uma extensão do Google Chrome para planejar o fluxo de trabalho de unidades judiciárias que usam o Eproc. Ela é mantida por Júlio Henrique de Sá Gomes, servidor do TJMG, e não é produto oficial de nenhum tribunal.

## Onde os dados ficam

Tudo o que você cria na extensão (planos, catálogo da unidade, setores, painel, mapas, anotações e preferências de tela) fica guardado no armazenamento local do Chrome, no seu computador. A extensão não tem servidor, não envia esses dados a ninguém e não usa ferramenta de análise, publicidade ou rastreamento.

Os dados só saem do navegador quando você mesmo usa "Salvar cópia" ou imprime um mapa. Nesses casos o arquivo vai para onde você escolher.

## O que a extensão lê do Eproc

A leitura acontece só quando você clica em "Sincronizar com a unidade", na aba do Eproc em que você já está logado. A extensão usa a sua própria sessão e não altera nada no Eproc. Ela lê:

- localizadores da unidade;
- preferências, grupos de preferências e ações preferenciais;
- modelos e textos padrão (nome e identificação, não o conteúdo dos documentos);
- nomes das consultas salvas nas telas de relatório;
- regras de ATP cadastradas;
- o seu login e a sigla da unidade, que aparecem no cabeçalho do Eproc, para saber de qual unidade veio cada catálogo. O login fica guardado só no seu computador.

A extensão não lê processos, documentos de processos, senhas nem cookies. Se uma regra de ATP filtrar por um nome (de usuário, advogado ou parte), esse texto vem com a regra, fica no seu computador e vai junto quando você salva uma cópia do plano.

## Permissões do Chrome

- **Armazenamento** (`storage`, `unlimitedStorage`): guardar os planos no seu computador.
- **Scripts** (`scripting`) e acesso aos endereços `*.jus.br/eproc…`: achar a aba do Eproc que você já abriu e fazer a leitura descrita acima, só depois do seu clique. A extensão não pede a permissão de abas e não vê o endereço de nenhuma outra aba.

## Apagar os dados

A lista de planos, aberta pelo nome do plano no cabeçalho, tem "Apagar todos os planos". Remover a extensão do Chrome apaga tudo o que ela guardou.

## Mudanças

Se uma versão futura passar a enviar dados a um servidor, por exemplo para o trabalho em equipe por lotação, esta política será atualizada antes, dizendo o que é enviado, para onde e por quê.

## Contato

julio.sa@tjmg.jus.br
