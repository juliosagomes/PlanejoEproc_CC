# Aba "Práticas de privacidade"

Respostas para o painel do desenvolvedor, versão 0.16.0. Os textos em
português servem para conferência; o painel aceita português, mas o revisor
costuma ler inglês, então cada campo traz as duas versões. Cole a em inglês.

## Finalidade única (Single purpose)

**PT.** Planejar o fluxo de trabalho de uma unidade no Eproc (localizadores,
transições e regras de ATP) e gerar a lista do que configurar no sistema.

**EN.** Plan a court unit's workflow in the Eproc case management system
(queues, transitions and automation rules) and generate the checklist of what
to configure in Eproc.

## Justificativa das permissões

### storage

**EN.** Saves the user's plans, unit catalog and settings locally in the
browser. The extension has no server.

### unlimitedStorage

**EN.** A plan with its unit catalog (queues, templates, rules imported from
Eproc) can exceed the 10 MB default quota of chrome.storage.local. Without it,
saving fails on large units.

### tabs

**EN.** Used to find the user's open Eproc tab when they click "Sync with the
unit", and to focus the editor tab that is already open instead of opening a
second one (which would lose unsaved canvas state). No browsing history is read
or stored.

### scripting

**EN.** When the user clicks "Sync with the unit", the extension injects a
read-only script into the Eproc tab the user is already logged into, to read
the unit's queues, templates and automation rules. Nothing runs on Eproc
without that click; there are no declared content scripts.

### Permissões de host (`https://*.jus.br/eproc*/*` e variantes)

**EN.** Eproc is hosted by each Brazilian court under its own *.jus.br domain
and one of a few known paths (eproc, eproc1g, eproc2g, eprocV2_prod_1grau,
eprocV2_prod_2grau, eproc_1g_prod, eproc_2g_prod, eproc2trf4). The host
permission is limited to those paths and is needed for the user-initiated,
read-only sync described above. No other site is accessed.

## Código remoto (Remote code)

**Resposta:** "Não, não estou usando código remoto."

**EN (se pedirem justificativa).** All JavaScript, fonts and data are bundled
in the package. The release pipeline rejects any build that contains CDN
references, eval or new Function.

## Uso de dados (Data usage)

Marque **só** "Conteúdo do site" (Website content). Deixe desmarcados:
informações de identificação pessoal, informações de saúde, informações
financeiras, informações de autenticação, comunicações pessoais, local,
histórico da Web e atividade do usuário.

Por que "conteúdo do site". A sincronização lê, das páginas do Eproc, os
dados de configuração da unidade e, para rotular o catálogo, o login do
usuário e a sigla da unidade que aparecem no cabeçalho da página. Isso fica no
navegador e não sai dele.

Se o revisor perguntar pelo login: ele só identifica de qual unidade veio
cada catálogo (o mesmo usuário pode estar em várias). Não há senha, token nem
cookie lidos ou guardados.

Marque as três declarações:

- Não vendo nem transfiro dados de usuários a terceiros, fora dos casos de uso
  aprovados.
- Não uso nem transfiro dados de usuários para fins não relacionados à
  finalidade única do item.
- Não uso nem transfiro dados de usuários para determinar a qualidade de
  crédito ou para fins de empréstimo.

## Política de privacidade

URL: o link público da página publicada a partir de
`loja/politica-privacidade.md`. Ver `passo-a-passo-publicacao.md`, passo 4.
