/* ============================================================================
 * ESCOPO DE ARMAZENAMENTO
 *
 * Cada sessão (ver domain/sessao.ts) tem seu próprio silo de chaves no
 * localStorage. Entrar numa lotação nunca mistura planos com os de outra nem
 * com os do modo local — o isolamento é estrutural (prefixo de chave), não um
 * filtro que alguém possa esquecer de aplicar.
 *
 *   modo local        →  planejoeproc:plans:index
 *                        planejoeproc:plan:<id>
 *   outra unidade     →  planejoeproc:uni:<id>:plans:index   (decisoes.md#D-56)
 *   lotação <wsId>    →  planejoeproc:lot:<wsId>:plans:index
 *                        planejoeproc:lot:<wsId>:plan:<id>
 *
 * O modo local mantém o prefixo histórico, então planos criados antes deste
 * rework continuam onde estavam — sem migração.
 *
 * Escopo `null` = nenhuma sessão ativa (o app está na tela de login). Nesse
 * estado toda leitura devolve vazio e toda escrita é no-op: o canvas em
 * branco que existe antes do login não pode sobrescrever plano nenhum.
 * ========================================================================== */

export type Escopo =
  /** Sem `unidadeId` é a unidade principal: os planos de antes do D-56. */
  | { tipo: 'local'; unidadeId?: string }
  | { tipo: 'lotacao'; workspaceId: string };

const PREFIXO_LOCAL = 'planejoeproc:';

/**
 * Estado de módulo em vez de parâmetro em toda função: `savePlano` é chamado
 * pela subscription da store do canvas, que não tem (nem deveria ter) acesso
 * à sessão. O escopo é trocado num único ponto — `features/sessao/store.ts`.
 */
let escopoAtual: Escopo | null = null;

export function getEscopo(): Escopo | null {
  return escopoAtual;
}

export function setEscopo(escopo: Escopo | null): void {
  escopoAtual = escopo;
}

/** Prefixo de todas as chaves do escopo corrente, ou null se não há sessão. */
export function prefixo(): string | null {
  if (escopoAtual === null) return null;
  if (escopoAtual.tipo === 'local') {
    return escopoAtual.unidadeId ? `${PREFIXO_LOCAL}uni:${escopoAtual.unidadeId}:` : PREFIXO_LOCAL;
  }
  return `${PREFIXO_LOCAL}lot:${escopoAtual.workspaceId}:`;
}

export function indexKey(): string | null {
  const p = prefixo();
  return p === null ? null : `${p}plans:index`;
}

export function activeKey(): string | null {
  const p = prefixo();
  return p === null ? null : `${p}plans:active`;
}

export function planKey(id: string): string | null {
  const p = prefixo();
  return p === null ? null : `${p}plan:${id}`;
}

/**
 * Roda `fn` sob outro escopo e restaura o anterior ao final. Serve para
 * espiar um silo sem entrar nele — a tela de login, por exemplo, precisa
 * saber se há planos no modo local antes de o usuário escolher qualquer coisa.
 *
 * Só é seguro com `fn` **síncrona**: o escopo é estado de módulo, então uma
 * função assíncrona devolveria o controle com o escopo ainda trocado.
 */
export function comEscopo<T>(escopo: Escopo | null, fn: () => T): T {
  const anterior = escopoAtual;
  escopoAtual = escopo;
  try {
    return fn();
  } finally {
    escopoAtual = anterior;
  }
}

/** `true` só na unidade principal — é dela a chave legada single-plano. */
export function isEscopoLocal(): boolean {
  return escopoAtual?.tipo === 'local' && !escopoAtual.unidadeId;
}

/** Id da unidade local aberta, ou `null` na principal, em lotação e sem sessão. */
export function getUnidadeLocalId(): string | null {
  return escopoAtual?.tipo === 'local' ? (escopoAtual.unidadeId ?? null) : null;
}

/**
 * Chave de um catálogo, que é da unidade (decisoes.md#D-56). Na principal, e sem
 * sessão, o resultado é a chave de antes, quando os catálogos eram do navegador.
 * A lotação já lia a do navegador: ela fica de `reserva` até a primeira gravação.
 */
export function chaveCatalogo(sufixo: string): { chave: string; reserva: string | null } {
  const global = `${PREFIXO_LOCAL}${sufixo}`;
  const chave = `${prefixo() ?? PREFIXO_LOCAL}${sufixo}`;
  return { chave, reserva: escopoAtual?.tipo === 'lotacao' ? global : null };
}

/** `workspaceId` da lotação corrente, ou null (modo local ou sem sessão). */
export function getWorkspaceId(): string | null {
  return escopoAtual?.tipo === 'lotacao' ? escopoAtual.workspaceId : null;
}
