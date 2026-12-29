/**
 * Chave de recurso do trabalho em lotação (criar uma, entrar com código,
 * baixar e enviar ao servidor, verificação de fundo) — decisoes.md#D-48.
 *
 * Desligada na versão da Chrome Web Store: o primeiro lançamento é só o modo
 * local. Com ela em `false`, o manifest sai sem os hosts do Apps Script e sem
 * `alarms`/`notifications`, os dois botões da tela de entrada aparecem como
 * "Em breve" e o service worker não toca nessas APIs (que nem existiriam, sem
 * a permissão). Reativar é trocar para `true` e publicar versão nova — a loja
 * revisa de novo por causa das permissões que voltam.
 */
export const LOTACAO_DISPONIVEL = false;

/**
 * URL do Google Apps Script Web App que serve o backend de sincronização
 * (ver `apps-script/README.md` para deploy). Só é usada com
 * `LOTACAO_DISPONIVEL`; sem ela o cliente trata o compartilhamento como
 * indisponível.
 */
export const SYNC_API_URL = LOTACAO_DISPONIVEL
  ? 'https://script.google.com/macros/s/AKfycbzQFKDM4KavxwLCCsNuG4iOjFLYWGsysQ9zOWpjstns-lC2gjnesmuyaqB9KdX67r2o/exec'
  : '';
