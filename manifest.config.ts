/**
 * Manifest da extensão (MV3).
 *
 * Mora na raiz, ao lado de `vite.config.ts` e `tailwind.config.ts`, porque é o
 * artefato de configuração mais importante do projeto — é ele que define o que
 * a extensão pode fazer. O `vite.config.ts` o emite como parte do build (ver o
 * plugin `extensao()` lá), então `dist-ext/` já sai completo a cada compilação,
 * inclusive em watch. Não há passo de empacotamento depois do Vite.
 *
 * A `version` vem do `package.json` — manter dois números em sincronia à mão é
 * o tipo de coisa que só se descobre quebrada na hora de publicar.
 */

/**
 * Chave pública fixa da extensão.
 *
 * Carregando sem compactação, o Chrome deriva o ID da extensão do **caminho da
 * pasta**. Sem `key`, mover ou renomear `dist-ext/` cria uma extensão nova — e
 * como `chrome.storage.sync` é indexado por ID, os códigos de lotação
 * replicados (decisoes.md#D-14) ficariam para trás.
 *
 * Como gerar a sua (uma vez só, ver README):
 *   1. chrome://extensions → "Pacote de extensão" apontando para dist-ext/
 *   2. guarde o .pem gerado FORA do repo (está no .gitignore)
 *   3. openssl rsa -in chave.pem -pubout -outform DER | openssl base64 -A
 *   4. cole o resultado aqui
 *
 * Vazia = sem `key` no manifest: funciona, mas o ID passa a depender do caminho.
 * O build avisa enquanto estiver assim.
 *
 * **O zip da Chrome Web Store vai sem `key`** (decisoes.md#D-48): a loja recusa
 * o campo num item novo e gera o ID sozinha. Depois do primeiro envio, a chave
 * pública aparece no painel do desenvolvedor (Pacote → "Ver chave pública"); é
 * ela que entra aqui, para os builds de desenvolvimento terem o mesmo ID da
 * versão publicada. Antes de gerar o zip da loja, esvazie de novo.
 */
import { PADROES_EPROC } from './src/extension/eprocUrls';
import { LOTACAO_DISPONIVEL } from './src/infra/sync/config';

export const CHAVE_PUBLICA = '';

/** Hosts do backend de lotação — só entram com `LOTACAO_DISPONIVEL`. */
const HOSTS_LOTACAO = ['https://script.google.com/*', 'https://script.googleusercontent.com/*'];

/** Permissões da verificação de fundo da lotação (decisoes.md#D-17). */
const PERMISSOES_LOTACAO = ['alarms', 'notifications'];

export function montarManifest(
  version: string,
  lotacao: boolean = LOTACAO_DISPONIVEL,
): Record<string, unknown> {
  return {
    manifest_version: 3,
    name: 'PlanejoEproc',
    version,
    // Até 132 caracteres: é o resumo da ficha da loja (loja/ficha.md).
    description:
      'Desenhe localizadores, transições e regras de ATP da sua unidade no Eproc e gere o checklist do que configurar no sistema.',
    ...(CHAVE_PUBLICA ? { key: CHAVE_PUBLICA } : {}),
    action: {
      default_popup: 'popup.html',
      default_title: 'PlanejoEproc',
      default_icon: { 16: 'icons/icon16.png', 32: 'icons/icon32.png' },
    },
    // `type: module` é o que permite ao service worker fazer `import` estático
    // dos chunks compartilhados que o Vite emite — é por isso que ele não
    // precisa ser um arquivo único.
    background: { service_worker: 'assets/background.js', type: 'module' },
    // `chrome.runtime.getContexts`, usado para focar o editor já aberto, chegou
    // no Chrome 116. Abaixo disso a loja nem oferece a instalação, em vez de o
    // botão "Abrir editor" falhar em silêncio.
    minimum_chrome_version: '116',
    // Mínimo necessário. `scripting` é o que permite injetar o coletor na aba
    // do Eproc quando o usuário clica em "Sincronizar com a unidade" — não há
    // content script declarado, então nada roda no Eproc sem o clique.
    //
    // Sem `tabs` (decisoes.md#D-48, revisão): achar a aba do Eproc pelo
    // endereço já é permitido pelos `host_permissions`, e a aba do editor é
    // achada por `chrome.runtime.getContexts`. `tabs` só servia para ler o
    // endereço de qualquer aba, e é ela que faz o Chrome avisar, na
    // instalação, que a extensão "lê o seu histórico de navegação".
    permissions: [
      'storage',
      'unlimitedStorage',
      ...(lotacao ? PERMISSOES_LOTACAO : []),
      'scripting',
    ],
    // O /exec do Apps Script responde 302 para script.googleusercontent.com.
    // Sem a segunda entrada, o fetch do service worker morre depois do redirect
    // com um erro de rede genérico, difícil de diagnosticar.
    //
    // Os padrões do Eproc vêm de src/extension/eprocUrls.ts, que é a mesma lista
    // usada no chrome.tabs.query. Divergir as duas produziria o pior sintoma
    // possível: o app acha a aba e a injeção falha por falta de permissão.
    host_permissions: [...(lotacao ? HOSTS_LOTACAO : []), ...PADROES_EPROC],
    icons: {
      16: 'icons/icon16.png',
      32: 'icons/icon32.png',
      48: 'icons/icon48.png',
      128: 'icons/icon128.png',
    },
  };
}
