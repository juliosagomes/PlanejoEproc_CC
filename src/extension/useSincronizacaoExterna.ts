import { useEffect } from 'react';
import { assinarMudancaExterna, ehExtensao } from '@/infra/plataforma';
import { UNIDADES_KEY } from '@/infra/storage';

/* ============================================================================
 * O editor ouvindo o mundo de fora
 *
 * Sobrou uma coisa que mexe no silo sem passar por esta aba: **outra aba do
 * editor** gravando. O espelho do `chrome.storage` reconcilia sozinho, mas a UI
 * daqui continuaria mostrando o índice antigo.
 *
 * Havia uma segunda: o service worker pedindo "sincronize você" antes de
 * baixar os planos em segundo plano. Ela sumiu com o D-17 — o worker verifica e
 * notifica, não escreve, e não há mais o que delegar.
 *
 * Fora da extensão o hook não faz nada — no servidor de dev (`npm run dev`) e
 * nos testes não há service worker nem outras abas com a mesma origem.
 * ========================================================================== */

/**
 * Chaves cuja mudança externa deve fazer a UI recarregar.
 *
 * `setores` entra junto porque a lista é da unidade (decisoes.md#D-26): outra
 * aba criando um setor precisa aparecer aqui, e o recarregamento já reidrata a
 * store de setores no mesmo caminho dos planos.
 */
function afetaPlanos(chaves: string[]): boolean {
  return chaves.some((c) => c.includes(':plan') || c.endsWith(':setores'));
}

export interface OpcoesSincronizacaoExterna {
  /** Alguém de fora gravou planos; recarregue índice e plano ativo. */
  aoMudarPlanos: (chaves: string[]) => void;
  /** Outra aba criou, renomeou ou apagou uma unidade (decisoes.md#D-56). */
  aoMudarUnidades: () => void;
}

export function useSincronizacaoExterna({
  aoMudarPlanos,
  aoMudarUnidades,
}: OpcoesSincronizacaoExterna): void {
  useEffect(() => {
    if (!ehExtensao()) return;
    return assinarMudancaExterna((chaves) => {
      // Antes dos planos: a unidade aberta aqui pode ter deixado de existir.
      if (chaves.includes(UNIDADES_KEY)) aoMudarUnidades();
      if (afetaPlanos(chaves)) aoMudarPlanos(chaves);
    });
  }, [aoMudarPlanos, aoMudarUnidades]);
}
