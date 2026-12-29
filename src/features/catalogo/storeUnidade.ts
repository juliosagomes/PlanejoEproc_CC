import { create } from 'zustand';
import type { CatalogoUnidade, LocalizadorUnidade, RegraAtpUnidade, UnidadeEproc } from '@/domain';
import { aplicarColeta, type ResumoColeta } from '@/infra/eproc/aplicarColeta';
import { aplicarRegrasAtpNoCatalogo } from '@/infra/eproc/aplicarRegrasAtp';
import type { ProgressoRegrasAtp } from '@/infra/eproc/tipos';
import { montarUnidade } from '@/infra/eproc/escopoUnidade';
import {
  loadCatalogoUnidade,
  loadCatalogoUnidadeAtiva,
  prefixo,
  saveCatalogoUnidade,
} from '@/infra/storage';

/* ============================================================================
 * STORE DO CATÁLOGO DA UNIDADE
 *
 * O irmão automático do `store.ts` (catálogo do XLS). Mantém em memória o
 * catálogo da última unidade sincronizada e expõe `sincronizar`.
 *
 * **`catalogo` nasce `null`, não lido do storage.** O `store.ts` lê no topo do
 * módulo, e isso é um bug na extensão: `main.tsx` importa `App` — e com ele toda
 * a árvore de stores — *antes* de `inicializarPlataforma()` resolver, então a
 * leitura acontece contra um `localStorage` vazio em vez do espelho do
 * `chrome.storage`. Aqui a hidratação é explícita, chamada pelo `App` depois do
 * primeiro render.
 * ========================================================================== */

/** O Eproc está noutra unidade: nada foi gravado, e a pessoa decide (D-56). */
export interface DivergenciaUnidade {
  /** A que o catálogo daqui diz ser. */
  esperada: UnidadeEproc;
  catalogo: CatalogoUnidade;
  resumo: ResumoColeta;
}

const TROCOU_DE_UNIDADE =
  'A unidade aberta no PlanejoEproc mudou durante a leitura, e nada foi gravado. Sincronize de novo.';

interface UnidadeState {
  catalogo: CatalogoUnidade | null;
  sincronizando: boolean;
  erro: string | null;
  ultimoResumo: ResumoColeta | null;
  divergencia: DivergenciaUnidade | null;
  /** Só false enquanto ninguém chamou `hidratar`. */
  hidratado: boolean;
  /** "Regra N de M" do detalhe completo das regras de ATP, enquanto corre. */
  progressoAtp: ProgressoRegrasAtp | null;
}

export type ResultadoRegraAtp =
  | { ok: true; regra: RegraAtpUnidade }
  | { ok: false; erro: string };

interface UnidadeActions {
  hidratar: () => void;
  /**
   * `detalheAtp` abre o formulário de cada regra de ATP, o que leva minutos.
   * Sem ele vem só a lista, e o detalhe lido antes é mantido (D-46).
   */
  sincronizar: (opcoes?: { detalheAtp?: boolean; tabId?: number }) => Promise<void>;
  /** Traz só uma regra de ATP, com o detalhe, e a grava no catálogo (D-46). */
  sincronizarRegraAtp: (numero: number) => Promise<ResultadoRegraAtp>;
  /** Guarda na unidade aberta o catálogo que ficou à espera da decisão. */
  aceitarDivergencia: () => void;
  resetMensagens: () => void;
}

export type UnidadeStore = UnidadeState & UnidadeActions;

export const useUnidadeStore = create<UnidadeStore>((set, get) => ({
  catalogo: null,
  sincronizando: false,
  erro: null,
  ultimoResumo: null,
  divergencia: null,
  hidratado: false,
  progressoAtp: null,

  hidratar: () => {
    set({ catalogo: loadCatalogoUnidadeAtiva(), hidratado: true });
  },

  sincronizar: async (opcoes) => {
    const silo = prefixo();
    set({ sincronizando: true, erro: null, ultimoResumo: null, divergencia: null, progressoAtp: null });
    try {
      // Import tardio: `@/extension/unidade` toca `chrome.*`, e carregá-lo no
      // topo faria o `npm run dev` (e os testes) puxarem a ponte sem necessidade.
      const { coletarDaUnidade, coletarRegrasAtp } = await import('@/extension/unidade');
      const coleta = await coletarDaUnidade(opcoes?.tabId);
      if (!coleta.erro) {
        // As regras vêm numa injeção à parte. Se ela falha, a fonte fica
        // marcada e o catálogo anterior cobre a falta (comReserva).
        try {
          const atp = await coletarRegrasAtp(
            opcoes?.detalheAtp ? 'todas' : [],
            (p) => set({ progressoAtp: p }),
            opcoes?.tabId,
          );
          coleta.fontes.regrasAtp = atp.lista;
          coleta.detalhesAtp = atp.detalhes;
          coleta.falhasAtp = atp.falhas;
        } catch (err) {
          coleta.fontes.regrasAtp = {
            status: 'falhou',
            fragmentos: [],
            motivo: err instanceof Error ? err.message : String(err),
          };
        }
      }
      // A reserva (detalhe das regras, listas que falharem) tem de ser o
      // catálogo gravado **desta** unidade. O ativo pode ser o de outra, e
      // sincronizar A, depois B e de novo A apagava o detalhe de A.
      const chaveColetada = coleta.escopo ? montarUnidade(coleta.host, coleta.escopo)?.chave : undefined;
      const ativo = get().catalogo;
      const anterior =
        chaveColetada && ativo?.unidade.chave !== chaveColetada
          ? (loadCatalogoUnidade(chaveColetada) ?? ativo)
          : ativo;
      const resultado = aplicarColeta(coleta, undefined, anterior);
      if (!resultado.ok) {
        set({ sincronizando: false, erro: resultado.erro });
        return;
      }
      // O silo é estado de módulo: gravar depois de uma troca cairia na outra.
      if (prefixo() !== silo) {
        set({ sincronizando: false, erro: TROCOU_DE_UNIDADE, progressoAtp: null });
        return;
      }
      const lida = resultado.catalogo.unidade;
      if (ativo && (ativo.unidade.host !== lida.host || ativo.unidade.sigla !== lida.sigla)) {
        set({
          sincronizando: false,
          progressoAtp: null,
          divergencia: { esperada: ativo.unidade, catalogo: resultado.catalogo, resumo: resultado.resumo },
        });
        return;
      }
      saveCatalogoUnidade(resultado.catalogo);
      set({
        catalogo: resultado.catalogo,
        ultimoResumo: resultado.resumo,
        sincronizando: false,
        erro: null,
        progressoAtp: null,
      });
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Erro inesperado ao sincronizar com a unidade. Verifique o console.';
      if (!(err instanceof Error)) console.error('[unidade] sincronização falhou', err);
      set({ sincronizando: false, erro: msg, progressoAtp: null });
    }
  },

  sincronizarRegraAtp: async (numero) => {
    const silo = prefixo();
    const atual = get().catalogo;
    if (!atual) {
      return { ok: false, erro: 'Sincronize com a unidade primeiro: a regra é lida da mesma unidade.' };
    }
    try {
      const { coletarRegrasAtp } = await import('@/extension/unidade');
      const coleta = await coletarRegrasAtp([numero]);
      const falha = coleta.falhas[numero];
      const r = aplicarRegrasAtpNoCatalogo(atual, coleta);
      if (r.erro) return { ok: false, erro: r.erro };
      if (prefixo() !== silo) return { ok: false, erro: TROCOU_DE_UNIDADE };
      // Releitura: outra sincronização pode ter gravado no meio do caminho.
      const base = get().catalogo ?? atual;
      const catalogo = base === atual ? r.catalogo : { ...base, regrasAtp: r.catalogo.regrasAtp };
      saveCatalogoUnidade(catalogo);
      set({ catalogo });
      const regra = catalogo.regrasAtp?.find((x) => x.numero === numero);
      if (!regra) return { ok: false, erro: falha ?? `A regra ${numero} não existe no Eproc.` };
      if (falha) return { ok: false, erro: falha };
      return { ok: true, regra };
    } catch (err) {
      return { ok: false, erro: err instanceof Error ? err.message : String(err) };
    }
  },

  aceitarDivergencia: () => {
    const d = get().divergencia;
    if (!d) return;
    saveCatalogoUnidade(d.catalogo);
    set({ catalogo: d.catalogo, ultimoResumo: d.resumo, divergencia: null });
  },

  resetMensagens: () => set({ erro: null, ultimoResumo: null, divergencia: null }),
}));

/** Localizadores da unidade (vazio se nunca sincronizou). */
export function selectLocalizadoresUnidade(state: UnidadeStore): LocalizadorUnidade[] {
  return state.catalogo?.localizadores ?? [];
}
