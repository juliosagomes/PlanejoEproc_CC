# Passo a passo da publicação na Chrome Web Store

Versão 0.16.0, só modo local (decisoes.md#D-48). Os textos para colar estão em
`ficha.md` e `privacidade-e-permissoes.md`. As imagens estão em `imagens/`.

## 1. Conta de desenvolvedor (uma vez só)

1. Acesse https://chrome.google.com/webstore/devconsole com a conta Google que
   vai ser dona da extensão. Para não depender de uma conta de trabalho que
   pode ser desativada, prefira uma conta pessoal.
2. Ative a verificação em duas etapas na conta Google. Sem ela, o painel não
   deixa publicar.
3. Aceite o contrato e pague a taxa única de registro (US$ 5, no cartão).
4. Na aba **Conta**, preencha o nome do publicador (Júlio Henrique de Sá Gomes)
   e o e-mail de contato (julio.sa@tjmg.jus.br). O painel manda um link de
   confirmação para esse e-mail.
5. Status de comerciante: **não comerciante**.

## 2. Gerar o pacote

O zip precisa ter o `manifest.json` na raiz e **não** pode ter o campo `key`.
Confira que `CHAVE_PUBLICA` está vazia em `manifest.config.ts`.

Pelo GitHub (recomendado):

```
git tag v0.16.0
git push origin v0.16.0
```

O workflow `release` roda typecheck, testes, build e as verificações de CDN e
`eval`, e anexa o `PlanejoEproc-v0.16.0.zip` à release no GitHub.

Sem GitHub, no PowerShell, dentro de `PlanejoEproc_CC`:

```
npm run build
cd dist-ext; tar -a -c -f ..\PlanejoEproc-v0.16.0.zip *; cd ..
```

Não use `Compress-Archive` no PowerShell 5.1: ele grava os caminhos com barra
invertida, e a loja não encontra os arquivos das subpastas.

## 3. Enviar o item

1. No painel, clique em **Novo item** e envie o zip.
2. Aba **Pacote**: confira a versão 0.16.0 e as permissões (`storage`,
   `unlimitedStorage`, `scripting` e os hosts `*.jus.br/eproc…`; `tabs` não
   aparece mais, ver decisoes.md#D-48, revisão).
   Depois do primeiro envio, a aba mostra a **chave pública** do item. Anote-a:
   colada em `CHAVE_PUBLICA`, ela dá aos builds de desenvolvimento o mesmo ID da
   versão da loja. Esvazie de novo antes de gerar o próximo zip.

## 4. Política de privacidade

A página já está publicada:
https://claude.ai/artifact/TBRfV9LuG5VbadnJvqLwGb

Ela nasceu visível só para você. Abra o link, use **Compartilhar** e ative o
link público. Depois teste o endereço numa janela anônima: o revisor da Google
precisa abri-lo sem login. Se preferir outro endereço (GitHub Pages, site
pessoal), o conteúdo está em `politica-privacidade.html`, pronto para hospedar.

## 5. Preencher as abas

- **Ficha da loja**: descrição, categoria, idioma, ícone, capturas e blocos
  promocionais, tudo de `ficha.md` e `imagens/`.
- **Práticas de privacidade**: finalidade única, justificativas, código remoto,
  uso de dados e a URL da política, tudo de `privacidade-e-permissoes.md`.
- **Distribuição**: gratuito, em todas as regiões (ou só no Brasil).

## 6. Visibilidade

- **Não listado**: só quem tem o link encontra. Serve para um piloto com
  algumas unidades antes do anúncio geral. A revisão é a mesma.
- **Público**: aparece na busca da loja.

## 7. Enviar para revisão

Clique em **Enviar para revisão**. A Google costuma responder em poucos dias, e
pode levar mais com permissões de host amplas. O resultado chega por e-mail.
Ao enviar, você pode marcar a publicação para depois da aprovação ou para
quando você mandar. A segunda opção deixa escolher o dia do anúncio.

## 8. Se for recusado

O e-mail cita a política violada. Os motivos mais comuns para uma extensão como
esta, e o que fazer:

- **Permissão sem uso ou ampla demais**: responda com o texto da justificativa
  e diga quando o código a usa (clique em "Sincronizar com a unidade").
- **Descrição que não bate com o comportamento**: confira que a ficha não
  promete a lotação como recurso pronto.
- **Política de privacidade inacessível**: o link não está público.
- **Aparência de produto oficial**: reforce o aviso de ferramenta independente
  na descrição.

Corrija, envie o pacote ou a ficha de novo e peça nova revisão. Dá para recorrer
pelo link do próprio e-mail.

## 9. Depois de publicado

- Troque `[LINK]` nos textos de `divulgacao/` pelo endereço da loja.
- Toda versão nova precisa de `version` maior em `package.json`, um zip novo e
  uma nova revisão.
- Para ligar a lotação, troque `LOTACAO_DISPONIVEL` para `true`. As permissões
  que voltam disparam uma revisão mais demorada, e o Chrome pede ao usuário que
  aceite as permissões novas. Antes disso, atualize a política de privacidade.
