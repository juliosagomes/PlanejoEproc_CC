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

### scripting

**EN.** When the user clicks "Sync with the unit", the extension injects a
read-only script into the Eproc tab the user is already logged into, to read
the unit's queues, templates and automation rules. Nothing runs on Eproc
without that click; there are no declared content scripts. The script only
reads the unit's configuration screens, sending only the same read requests
Eproc's own screens send when you open and page through them; it does not
save, change or delete anything, and does not read case files.

### Permissões de host (`https://*.jus.br/eproc*/*` e variantes)

**EN.** Eproc is hosted by each Brazilian court under its own *.jus.br domain
and one of a few known paths (eproc, eproc1g, eproc2g, eprocV2_prod_1grau,
eprocV2_prod_2grau, eproc_1g_prod, eproc_2g_prod, eproc2trf4). The host
permission is limited to those paths and is needed for the user-initiated,
read-only sync described above: it lets the extension find the user's open
Eproc tab and run the read-only script there. The extension does not request
the "tabs" permission and cannot see the address of any other tab. No other
site is accessed, and nothing read from Eproc is sent anywhere.

## Código remoto (Remote code)

**Resposta:** "Não, não estou usando código remoto."

**EN (se pedirem justificativa).** All JavaScript, fonts and data are bundled
in the package. The release pipeline rejects any build that contains CDN
references, eval or new Function.

## Uso de dados (Data usage)

Marque **dois** itens:

- **Informações de identificação pessoal** (Personally identifiable
  information). A sincronização guarda o **login** do usuário no Eproc, que
  aparece no cabeçalho da página, para saber de qual unidade veio cada
  catálogo. A Google conta nome de usuário (username) como identificação
  pessoal, e conta também o que fica só no computador: as perguntas
  frequentes sobre dados do usuário dizem que a divulgação vale "even when
  data is processed or stored locally on a user's device". Deixar desmarcado
  seria uma divulgação incompleta, que é motivo de recusa.
- **Conteúdo do site** (Website content): os dados de configuração da unidade
  lidos das páginas do Eproc.

Deixe desmarcados: informações de saúde, informações financeiras, informações
de autenticação, comunicações pessoais, local, histórico da Web e atividade do
usuário.

Se o revisor perguntar pelo login: ele só identifica de qual unidade veio
cada catálogo (o mesmo usuário pode estar em várias), fica no navegador e não
é enviado a ninguém. Não há senha, token nem cookie lidos ou guardados.

Os nomes de servidores que o próprio usuário digita como marcador de
localizador (setor ou servidor) também ficam só no navegador. São dados que o
usuário cria, não coletados de site, e não pedem outra marcação.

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
