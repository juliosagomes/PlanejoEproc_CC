import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CATALOGO_UNIDADE_VERSION, type CatalogoUnidade, type Plano } from '@/domain';
import { useCanvasStore } from '@/features/canvas/store';
import { useUnidadeStore } from '@/features/catalogo/storeUnidade';
import {
  PlanoBundleSchema,
  contarPlanosDaUnidade,
  espiarUnidade,
  excluirUnidade,
  getEscopo,
  listPlanos,
  loadCatalogoUnidadeAtiva,
  planoVazio,
  saveCatalogoUnidade,
  setEscopo,
} from '@/infra/storage';
import { montarPacote } from './planosLocais';
import { useSessaoStore } from './store';

const catalogo = (sigla: string): CatalogoUnidade => ({
  version: CATALOGO_UNIDADE_VERSION,
  unidade: { chave: `host::f0344267::${sigla}`, host: 'host', login: 'f0344267', sigla },
  coletadoEm: '2026-12-29T00:00:00.000Z',
  localizadores: [{ sigla, nome: sigla, sistema: false }],
  fontes: {},
} as CatalogoUnidade);

let lida = catalogo('FAMILIA');
let duranteAColeta = () => {};
vi.mock('@/extension/unidade', () => ({
  coletarDaUnidade: vi.fn(async () => {
    duranteAColeta();
    return { host: 'host', fontes: {} };
  }),
  coletarRegrasAtp: vi.fn(async () => ({ lista: { status: 'ok', fragmentos: [] }, detalhes: {}, falhas: {} })),
}));
vi.mock('@/infra/eproc/aplicarColeta', () => ({
  aplicarColeta: () => ({ ok: true, catalogo: lida, resumo: {} }),
}));

const s = () => useSessaoStore.getState();
const plano = (nome: string): Plano => ({ ...planoVazio(), planoNome: nome });
const aberta = () => {
  const sessao = s().sessao;
  return sessao?.tipo === 'local' ? (sessao.unidadeId ?? null) : undefined;
};

beforeEach(() => {
  localStorage.clear();
  setEscopo(null);
  useSessaoStore.setState({ sessao: null, unidades: { version: 1, itens: [] } });
  useUnidadeStore.setState({ catalogo: null, divergencia: null, erro: null, ultimoResumo: null });
  lida = catalogo('FAMILIA');
  duranteAColeta = () => {};
  s().entrarLocal();
});

describe('unidades do modo local (D-56)', () => {
  it('a edição pendente fica na unidade de onde se saiu', () => {
    useCanvasStore.getState().setPlanoNome('Editado na principal');
    s().criarUnidade('Família');
    const familia = aberta();
    useCanvasStore.getState().setPlanoNome('Editado na família');
    s().entrarUnidade(null);
    expect(listPlanos().map((p) => p.nome)).toEqual(['Editado na principal']);
    expect(useCanvasStore.getState().planoNome).toBe('Editado na principal');
    expect(espiarUnidade(familia ?? null, listPlanos).map((p) => p.nome)).toEqual(['Editado na família']);
  });

  it('volta à última unidade na próxima entrada', () => {
    s().criarUnidade('Família');
    const id = aberta();
    s().sair();
    s().entrarLocal();
    expect(id).toBeTruthy();
    expect(aberta()).toBe(id);
  });

  it('arquivo em unidade nova não toca nos planos daqui', () => {
    s().criarUnidade('Juizado', [plano('Conhecimento'), plano('Execução')]);
    expect(listPlanos()).toHaveLength(2);
    expect(contarPlanosDaUnidade(null)).toBe(1);
  });

  it('juntar a uma unidade distingue o nome repetido', () => {
    useCanvasStore.getState().setPlanoNome('Conhecimento');
    s().receberPlanos(null, [plano('Conhecimento')], 'Juizado');
    expect(listPlanos().map((p) => p.nome)).toEqual(['Conhecimento', 'Conhecimento (Juizado)']);
  });

  it('apagar a aberta leva à principal, sem ressuscitar o que estava por gravar', () => {
    s().criarUnidade('Família');
    const id = aberta() ?? '';
    useCanvasStore.getState().setPlanoNome('Pendente');
    s().excluirUnidadeLocal(id);
    expect(aberta()).toBeNull();
    expect(Object.keys(localStorage).filter((k) => k.includes(id))).toEqual([]);
  });

  it('unidade apagada noutra aba: esta sai dela sem gravar', () => {
    s().criarUnidade('Família');
    const id = aberta() ?? '';
    useCanvasStore.getState().setPlanoNome('Pendente');
    excluirUnidade(id);
    s().relerUnidades();
    expect(getEscopo()).toEqual({ tipo: 'local' });
    expect(Object.keys(localStorage).filter((k) => k.includes(id))).toEqual([]);
  });

  it('o pacote diz a origem e não leva o login', () => {
    s().criarUnidade('Juizado', [plano('A'), plano('B')]);
    saveCatalogoUnidade(catalogo('JESP'));
    const texto = JSON.stringify(montarPacote());
    expect(texto).not.toContain('f0344267');
    const lido = PlanoBundleSchema.parse(JSON.parse(texto));
    expect(lido.origem).toMatchObject({ nome: 'Juizado', sigla: 'JESP' });
    expect(lido.origem?.planoIds).toEqual(listPlanos().map((p) => p.id));
    // Pacote antigo, sem origem, e origem estranha continuam abrindo.
    expect(PlanoBundleSchema.safeParse({ ...lido, origem: undefined }).success).toBe(true);
    expect(PlanoBundleSchema.safeParse({ ...lido, origem: 3 }).success).toBe(true);
  });
});

describe('sincronizar com o Eproc em outra unidade (D-56)', () => {
  const comCivel = () => {
    saveCatalogoUnidade(catalogo('CIVEL'));
    useUnidadeStore.getState().hidratar();
  };

  it('não grava nada até a pessoa decidir', async () => {
    comCivel();
    await useUnidadeStore.getState().sincronizar();
    expect(useUnidadeStore.getState().divergencia?.catalogo.unidade.sigla).toBe('FAMILIA');
    expect(loadCatalogoUnidadeAtiva()?.unidade.sigla).toBe('CIVEL');
  });

  it('guardar numa unidade nova deixa a de origem como estava', async () => {
    comCivel();
    await useUnidadeStore.getState().sincronizar();
    s().criarUnidade('Família');
    useUnidadeStore.getState().aceitarDivergencia();
    expect(loadCatalogoUnidadeAtiva()?.unidade.sigla).toBe('FAMILIA');
    s().entrarUnidade(null);
    expect(useUnidadeStore.getState().catalogo?.unidade.sigla).toBe('CIVEL');
  });

  it('a primeira sincronização e a mesma unidade gravam direto', async () => {
    await useUnidadeStore.getState().sincronizar();
    await useUnidadeStore.getState().sincronizar();
    expect(useUnidadeStore.getState().divergencia).toBeNull();
    expect(loadCatalogoUnidadeAtiva()?.unidade.sigla).toBe('FAMILIA');
  });

  it('trocar de unidade no meio da leitura não grava na errada', async () => {
    duranteAColeta = () => void s().criarUnidade('Outra');
    await useUnidadeStore.getState().sincronizar();
    expect(useUnidadeStore.getState().erro).toMatch(/mudou durante a leitura/);
    expect(loadCatalogoUnidadeAtiva()).toBeNull();
  });
});
