import { create } from 'zustand';
import { useCanvasStore } from '@/features/canvas/store';
import { useUnidadeStore } from '@/features/catalogo/storeUnidade';
import { montarUnidade, type EscopoBruto } from '@/infra/eproc/escopoUnidade';
import {
  LIMITES_PADRAO,
  type ProgressoCriacao,
  type RetornoCriacao,
} from '@/infra/eproc/tiposCriacao';
import { itensParaCriar, planejarCriacao, type PlanoDeCriacao } from './planejar';

/* ============================================================================
 * STORE DE "CRIAR NA UNIDADE" (decisoes.md#D-49)
 *
 * Molde: `storeUnidade.ts` (import tardio da ponte, estado de erro) e a prévia
 * do D-47 (só o clique aplica). Três etapas, e nenhuma grava sozinha:
 *
 *   abrir      → planeja a partir do plano e do catálogo, e faz um **ensaio**
 *                na aba (só leitura): confere unidade, formulário e o que já
 *                existe de verdade. Termina na prévia.
 *   confirmar  → grava o que a pessoa marcou, com progresso.
 *   concluído  → marca no plano o que foi criado ou já existia, e relê a unidade.
 * ========================================================================== */

export type FaseCriacao = 'fechado' | 'preparando' | 'previa' | 'executando' | 'resultado';

interface CriacaoState {
  fase: FaseCriacao;
  plano: PlanoDeCriacao | null;
  /** Chaves marcadas na prévia para criar. */
  escolhidos: ReadonlySet<string>;
  /** Texto cru da aba que o ensaio leu: é o que a gravação confere antes de cada item. */
  escopo: EscopoBruto | null;
  /** "ULA 2ª V.FAM.SUC" — o que a prévia mostra como destino. */
  destino: string | null;
  erro: string | null;
  progresso: ProgressoCriacao | null;
  resultado: RetornoCriacao | null;
  /** A releitura da unidade depois de criar. */
  releitura: 'pendente' | 'ok' | 'falhou' | null;
  releituraErro: string | null;
}

interface CriacaoActions {
  abrir: () => Promise<void>;
  alternar: (chave: string) => void;
  /** Sem nada a criar: só marca no plano o que a unidade já tem. Não toca o Eproc. */
  marcarExistentes: () => void;
  confirmar: () => Promise<void>;
  cancelarLote: () => Promise<void>;
  fechar: () => void;
}

export type CriacaoStore = CriacaoState & CriacaoActions;

const VAZIO: CriacaoState = {
  fase: 'fechado',
  plano: null,
  escolhidos: new Set(),
  escopo: null,
  destino: null,
  erro: null,
  progresso: null,
  resultado: null,
  releitura: null,
  releituraErro: null,
};

/** A aba onde o ensaio correu: a gravação e a releitura vão à mesma. */
let abaEscolhida: { tabId: number; host: string } | null = null;

const mensagem = (e: unknown): string => (e instanceof Error ? e.message : String(e));

export const useCriacaoStore = create<CriacaoStore>((set, get) => ({
  ...VAZIO,

  abrir: async () => {
    set({ ...VAZIO, fase: 'preparando' });
    try {
      const { nodes } = useCanvasStore.getState();
      const catalogo = useUnidadeStore.getState().catalogo;
      const plano = planejarCriacao(nodes, catalogo);
      const aCriar = itensParaCriar(plano, new Set(plano.itens.map((p) => p.item.chave)));

      // Sem nada a criar não há o que conferir na aba: a prévia só explica.
      if (!catalogo || aCriar.length === 0) {
        set({ fase: 'previa', plano, escolhidos: new Set() });
        return;
      }

      const { escolherAbaDeEscrita, executarCriacao } = await import('@/extension/criacao');
      abaEscolhida = await escolherAbaDeEscrita();
      const ensaio = await executarCriacao(abaEscolhida, {
        modo: 'ensaio',
        escopoEsperado: null,
        itens: aCriar,
        limites: LIMITES_PADRAO,
      });
      if (ensaio.erro) {
        set({ fase: 'previa', plano, escolhidos: new Set(), erro: ensaio.erro });
        return;
      }

      // A unidade da aba tem de ser a do catálogo: é com ela que o plano foi comparado.
      const naAba = ensaio.escopo ? montarUnidade(abaEscolhida.host, ensaio.escopo) : null;
      if (!naAba || naAba.chave !== catalogo.unidade.chave) {
        set({
          fase: 'previa',
          plano,
          escolhidos: new Set(),
          erro:
            `A aba do Eproc está em ${naAba?.sigla ?? 'outra unidade'}, mas o catálogo sincronizado é de ` +
            `${catalogo.unidade.sigla}. Troque o perfil no Eproc ou sincronize de novo.`,
        });
        return;
      }

      // A aba viu a unidade ao vivo: o que ela diz que já existe vale mais que o catálogo.
      const jaNaUnidade = new Set(
        ensaio.resultados.filter((r) => r.status === 'jaExistia').map((r) => r.chave),
      );
      const refinado: PlanoDeCriacao = {
        ...plano,
        itens: plano.itens.map((p) =>
          p.estado === 'criar' && jaNaUnidade.has(p.item.chave) ? { ...p, estado: 'jaExiste' as const } : p,
        ),
      };
      set({
        fase: 'previa',
        plano: refinado,
        escolhidos: new Set(refinado.itens.filter((p) => p.estado === 'criar').map((p) => p.item.chave)),
        escopo: ensaio.escopo,
        destino: naAba.nome ? `${naAba.sigla} — ${naAba.nome}` : naAba.sigla,
      });
    } catch (e) {
      set({ fase: 'previa', erro: mensagem(e), plano: get().plano ?? { itens: [], semCatalogo: false } });
    }
  },

  alternar: (chave) => {
    const atual = new Set(get().escolhidos);
    if (atual.has(chave)) atual.delete(chave);
    else atual.add(chave);
    set({ escolhidos: atual });
  },

  marcarExistentes: () => {
    const plano = get().plano;
    if (!plano) return;
    const ids = plano.itens.filter((p) => p.estado === 'jaExiste').flatMap((p) => p.nodeIds);
    useCanvasStore.getState().marcarLocalizadoresCriados(ids);
  },

  confirmar: async () => {
    const { plano, escolhidos, escopo } = get();
    if (!plano || !escopo || !abaEscolhida) return;
    const itens = itensParaCriar(plano, escolhidos);
    if (itens.length === 0) return;
    set({ fase: 'executando', erro: null, progresso: { feitos: 0, total: itens.length } });
    try {
      const { executarCriacao } = await import('@/extension/criacao');
      const resultado = await executarCriacao(
        abaEscolhida,
        { modo: 'gravar', escopoEsperado: escopo, itens, limites: LIMITES_PADRAO },
        (p) => set({ progresso: p }),
      );

      // Só o que a prévia mostrou e a pessoa confirmou: criados agora, ou que já estavam lá.
      const existiam = plano.itens.filter((p) => p.estado === 'jaExiste').flatMap((p) => p.nodeIds);
      const confirmados = new Set(
        resultado.resultados.filter((r) => r.status === 'criado' || r.status === 'jaExistia').map((r) => r.chave),
      );
      const criadosAgora = plano.itens.filter((p) => confirmados.has(p.item.chave)).flatMap((p) => p.nodeIds);
      useCanvasStore.getState().marcarLocalizadoresCriados([...criadosAgora, ...existiam]);

      set({ fase: 'resultado', resultado, releitura: resultado.erro ? null : 'pendente' });

      // A releitura traz o `eprocId` dos novos e atualiza o catálogo. Só lê. O
      // resultado dela entra neste modal; o da sincronização comum não precisa
      // abrir por cima.
      if (!resultado.erro) {
        const unidade = useUnidadeStore.getState();
        await unidade.sincronizar({ tabId: abaEscolhida.tabId });
        const erroDaReleitura = useUnidadeStore.getState().erro;
        unidade.resetMensagens();
        set({ releitura: erroDaReleitura ? 'falhou' : 'ok', releituraErro: erroDaReleitura });
      }
    } catch (e) {
      set({ fase: 'resultado', erro: mensagem(e), resultado: null });
    }
  },

  cancelarLote: async () => {
    if (!abaEscolhida || get().fase !== 'executando') return;
    try {
      const { cancelarCriacao } = await import('@/extension/criacao');
      await cancelarCriacao(abaEscolhida);
    } catch {
      // Sem resposta da aba, o lote termina sozinho; o resultado conta o que houve.
    }
  },

  fechar: () => {
    abaEscolhida = null;
    set({ ...VAZIO });
  },
}));
