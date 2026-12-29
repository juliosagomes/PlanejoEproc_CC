import { beforeEach, describe, expect, it } from 'vitest';
import {
  CATALOGO_UNIDADE_VERSION,
  SETORES_VERSION,
  type CatalogoOrgao,
  type CatalogoUnidade,
  type Mapa,
  comparacaoVazia,
} from '@/domain';
import {
  UNIDADES_KEY,
  contarPlanosDaUnidade,
  criarPlano,
  espiarUnidade,
  excluirUnidade,
  existeUnidade,
  getUnidadeAberta,
  lerUnidades,
  listPlanos,
  loadCatalogoOrgao,
  loadCatalogoUnidadeAtiva,
  nomeDaUnidade,
  planoVazio,
  prefixo,
  guardarAntesDeAplicar,
  guardarComparacao,
  registrarEnvio,
  registrarUnidade,
  renomearUnidade,
  saveAnotacoesCatalogo,
  saveCamera,
  saveCatalogoOrgao,
  saveCatalogoUnidade,
  saveConjuntos,
  saveDestinosDescarte,
  saveMapa,
  saveObservacoesRegras,
  savePainel,
  saveSetores,
  setEscopo,
  setUnidadeAberta,
  unidadeLigadaAoEproc,
} from '@/infra/storage';

const catalogo = (sigla: string, login = 'f1'): CatalogoUnidade => ({
  version: CATALOGO_UNIDADE_VERSION,
  unidade: { chave: `host::${login}::${sigla}`, host: 'host', login, sigla },
  coletadoEm: '2026-12-29T00:00:00.000Z',
  localizadores: [{ sigla: 'X', nome: 'X', sistema: false }],
  fontes: {},
} as CatalogoUnidade);

const mapa = {
  version: 1,
  id: 'm1',
  nome: 'Mapa',
  formato: 'retrato',
  html: '<p>x</p>',
  atualizadoEm: '2026-12-29T00:00:00.000Z',
} as unknown as Mapa;

function criar(nome: string): string {
  const u = registrarUnidade(nome);
  if (!u) throw new Error('não registrou');
  return u.id;
}

/** Grava uma coisa de cada tipo que uma unidade guarda. */
function encher(id: string | null, sigla: string): void {
  espiarUnidade(id, () => {
    const { id: planoId } = criarPlano(`Plano ${sigla}`);
    registrarEnvio(planoId, planoVazio());
    guardarAntesDeAplicar(planoId, planoVazio());
    guardarComparacao(comparacaoVazia(planoId));
    saveCamera(planoId, { x: 1, y: 1, zoom: 1 });
    saveSetores({ version: SETORES_VERSION, itens: [] });
    savePainel({ version: 1, filas: [], grupos: [], foraDasFilas: [] } as unknown as Parameters<typeof savePainel>[0]);
    saveDestinosDescarte(['P']);
    saveObservacoesRegras({ '1': 'obs' });
    for (const c of ['eventos', 'tiposPeticao', 'documentos'] as const) {
      saveConjuntos(c, [{ id: 'c', rotulo: 'c', ids: ['1'] }]);
    }
    saveMapa(mapa);
    saveCatalogoOrgao({ version: 1, orgao: sigla, itens: [] } as unknown as CatalogoOrgao);
    saveAnotacoesCatalogo({ version: 1, itens: {} } as Parameters<typeof saveAnotacoesCatalogo>[0]);
    saveCatalogoUnidade(catalogo(sigla));
  });
}

beforeEach(() => {
  localStorage.clear();
  setEscopo({ tipo: 'local' });
});

describe('registro de unidades (D-56)', () => {
  it('sem registro existe só a principal, nas chaves de antes', () => {
    expect(lerUnidades().itens).toEqual([]);
    expect(prefixo()).toBe('planejoeproc:');
    expect(existeUnidade(null)).toBe(true);
    expect(localStorage.getItem(UNIDADES_KEY)).toBeNull();
  });

  it('cria e renomeia, inclusive a principal', () => {
    const id = criar('Família');
    renomearUnidade(id, ' 1ª Vara de Família ');
    renomearUnidade(null, 'Cível');
    expect(nomeDaUnidade(id)).toBe('1ª Vara de Família');
    expect(nomeDaUnidade(null)).toBe('Cível');
  });

  it('os planos de uma não aparecem na outra', () => {
    criarPlano('Da principal');
    const id = criar('Família');
    espiarUnidade(id, () => criarPlano('Alimentos'));
    expect(listPlanos().map((p) => p.nome)).toEqual(['Da principal']);
    expect(espiarUnidade(id, listPlanos).map((p) => p.nome)).toEqual(['Alimentos']);
    expect(contarPlanosDaUnidade(id)).toBe(1);
  });

  it('registro corrompido vira cópia, e não some', () => {
    localStorage.setItem(UNIDADES_KEY, '{ruim');
    expect(lerUnidades().itens).toEqual([]);
    const copias = Object.keys(localStorage).filter((k) => k.includes('corrompido:unidades'));
    expect(copias.map((k) => localStorage.getItem(k))).toEqual(['{ruim']);
  });

  it('a última aberta só vale enquanto existe', () => {
    const id = criar('Família');
    setUnidadeAberta(id);
    expect(getUnidadeAberta()).toBe(id);
    excluirUnidade(id);
    expect(getUnidadeAberta()).toBeNull();
  });
});

describe('catálogos por unidade (D-56)', () => {
  it('uma unidade não vê o catálogo do Eproc nem o do órgão da outra', () => {
    const id = criar('Família');
    saveCatalogoUnidade(catalogo('CIVEL'));
    espiarUnidade(id, () => {
      expect(loadCatalogoUnidadeAtiva()).toBeNull();
      expect(loadCatalogoOrgao()).toBeNull();
      saveCatalogoUnidade(catalogo('FAMILIA'));
    });
    expect(loadCatalogoUnidadeAtiva()?.unidade.sigla).toBe('CIVEL');
  });

  it('acha a unidade ligada pela sigla, mesmo com outro login', () => {
    const id = criar('Família');
    saveCatalogoUnidade(catalogo('CIVEL'));
    espiarUnidade(id, () => saveCatalogoUnidade(catalogo('FAMILIA', 'f2')));
    expect(unidadeLigadaAoEproc('host', 'FAMILIA')).toBe(id);
    expect(unidadeLigadaAoEproc('host', 'CIVEL')).toBeNull();
    expect(unidadeLigadaAoEproc('host', 'CRIME')).toBeUndefined();
  });

  it('a lotação segue lendo o catálogo do navegador até gravar o seu', () => {
    saveCatalogoUnidade(catalogo('CIVEL'));
    setEscopo({ tipo: 'lotacao', workspaceId: 'w' });
    expect(loadCatalogoUnidadeAtiva()?.unidade.sigla).toBe('CIVEL');
    saveCatalogoUnidade(catalogo('FAMILIA'));
    setEscopo({ tipo: 'local' });
    expect(loadCatalogoUnidadeAtiva()?.unidade.sigla).toBe('CIVEL');
  });
});

describe('excluirUnidade', () => {
  it('leva tudo o que é dela e nada do que é das outras', () => {
    encher(null, 'CIVEL');
    const fica = criar('Crime');
    encher(fica, 'CRIME');
    const antes = new Map(Object.entries({ ...localStorage }));
    const sai = criar('Família');
    encher(sai, 'FAMILIA');
    expect(Object.keys(localStorage).filter((k) => k.includes(`uni:${sai}:`)).length).toBeGreaterThan(14);

    excluirUnidade(sai);

    expect(Object.keys(localStorage).filter((k) => k.includes(sai))).toEqual([]);
    expect(new Map(Object.entries({ ...localStorage }))).toEqual(antes);
  });

  it('mantém o catálogo do Eproc que outra unidade ainda usa', () => {
    saveCatalogoUnidade(catalogo('CIVEL'));
    const id = criar('Rascunhos');
    espiarUnidade(id, () => saveCatalogoUnidade(catalogo('CIVEL')));
    excluirUnidade(id);
    expect(loadCatalogoUnidadeAtiva()?.unidade.sigla).toBe('CIVEL');
  });
});
