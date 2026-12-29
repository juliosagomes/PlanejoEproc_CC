/**
 * O que saiu do plano mas ainda existe no Eproc (decisoes.md#D-59). Fica no
 * plano porque é tarefa da secretaria, e a peça que a lembraria já não está no
 * desenho.
 */
export interface Retirada {
  id: string;
  tipo: 'localizador' | 'atp' | 'preferencia' | 'acao' | 'recurso';
  nome: string;
  /** Onde ficava: "L1 → L2" ou o localizador. */
  contexto?: string;
  eprocAtp?: number;
  /** Já desativado no Eproc. */
  feito: boolean;
}

/** Está no Eproc: criado, ou criado e à espera de uma alteração. */
export const existeNoEproc = (x: { ja_criado: boolean; alterar?: string }): boolean =>
  x.ja_criado || x.alterar !== undefined;
