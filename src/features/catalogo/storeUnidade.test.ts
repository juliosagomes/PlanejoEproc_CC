import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CATALOGO_UNIDADE_VERSION, type CatalogoUnidade } from '@/domain';
import { saveCatalogoUnidade, setEscopo } from '@/infra/storage';

const chamadas: unknown[] = [];

vi.mock('@/extension/unidade', () => ({
  coletarDaUnidade: vi.fn(async () => ({
    host: 'eproc1g.tjmg.jus.br',
    escopo: { unidadeTexto: 'VARA A/GERENTE', perfilTexto: 'login a' },
    fontes: {},
  })),
  coletarRegrasAtp: vi.fn(async () => ({ lista: { status: 'ok', fragmentos: [] }, detalhes: {}, falhas: {} })),
}));

vi.mock('@/infra/eproc/escopoUnidade', () => ({
  montarUnidade: () => ({ chave: 'host::a::VARA A', host: 'host', login: 'a', sigla: 'VARA A' }),
}));

vi.mock('@/infra/eproc/aplicarColeta', () => ({
  aplicarColeta: (_c: unknown, _a: unknown, anterior: unknown) => {
    chamadas.push(anterior);
    return { ok: false, erro: 'parado no teste' };
  },
}));

function catalogo(chave: string, sigla: string): CatalogoUnidade {
  return {
    version: CATALOGO_UNIDADE_VERSION,
    unidade: { chave, host: 'host', login: 'a', sigla },
    coletadoEm: '2026-12-27T00:00:00.000Z',
    localizadores: [{ sigla: 'Conclusos', nome: 'Conclusos', sistema: false }],
    fontes: {},
  } as CatalogoUnidade;
}

beforeEach(() => {
  localStorage.clear();
  setEscopo({ tipo: 'local' });
  chamadas.length = 0;
});

describe('sincronizar A, depois B, e de novo A (caça a bugs, B06-1)', () => {
  it('usa como reserva o catálogo gravado de A, e não o ativo de B', async () => {
    const { useUnidadeStore } = await import('./storeUnidade');
    const deA = catalogo('host::a::VARA A', 'VARA A');
    const deB = catalogo('host::a::VARA B', 'VARA B');
    saveCatalogoUnidade(deA);
    saveCatalogoUnidade(deB);
    useUnidadeStore.setState({ catalogo: deB });

    await useUnidadeStore.getState().sincronizar();

    expect(chamadas).toHaveLength(1);
    expect((chamadas[0] as CatalogoUnidade).unidade.chave).toBe('host::a::VARA A');
  });
});
