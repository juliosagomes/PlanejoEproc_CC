import { beforeEach, describe, expect, it } from 'vitest';
import { anotacoesVazias, type CatalogoUnidade } from '@/domain';
import { chaveAnotacaoAntiga } from '@/infra/catalogo/chaveAnotacao';
import { buscarAnotacao, useAnotacoesStore } from './storeAnotacoes';
import { useUnidadeStore } from './storeUnidade';

const unidade = (...siglas: string[]) =>
  useUnidadeStore.setState({
    catalogo: { localizadores: siglas.map((sigla) => ({ sigla, nome: sigla })) } as unknown as CatalogoUnidade,
  });
const ler = (nome: string) =>
  buscarAnotacao(useAnotacoesStore.getState().anotacoes, 'Localizador', nome)?.descricao;
const definir = (nome: string, descricao: string) =>
  useAnotacoesStore.getState().definir('Localizador', nome, { descricao });
const comAntiga = (nome: string, descricao: string) =>
  useAnotacoesStore.setState({
    anotacoes: {
      ...anotacoesVazias(),
      itens: { [chaveAnotacaoAntiga(nome)]: { descricao, atualizadoEm: '2026-01-01T00:00:00Z' } },
    },
  });

beforeEach(() => {
  localStorage.clear();
  useAnotacoesStore.setState({ anotacoes: anotacoesVazias() });
  useUnidadeStore.setState({ catalogo: null });
});

describe('anotação de localizador (D-55)', () => {
  it('não passa para outro localizador que só difere no emoji', () => {
    unidade('🔔 TRIAGEM 🔔', 'TRIAGEM');
    definir('🔔 TRIAGEM 🔔', 'réu preso');
    expect(ler('🔔 TRIAGEM 🔔')).toBe('réu preso');
    expect(ler('TRIAGEM')).toBeUndefined();
    definir('TRIAGEM', 'os demais');
    expect(ler('🔔 TRIAGEM 🔔')).toBe('réu preso');
  });

  it('segue colada quando o mesmo localizador chega escrito de outro jeito', () => {
    definir('MINUTAR SECRETARIA', 'decisões simples');
    unidade('📝 Minutar (Secretaria)', 'Outro');
    expect(ler('📝 Minutar (Secretaria)')).toBe('decisões simples');
    // E editar por lá mexe na mesma anotação, sem deixar duas.
    definir('📝 Minutar (Secretaria)', 'só despachos');
    expect(Object.keys(useAnotacoesStore.getState().anotacoes.itens)).toHaveLength(1);
    expect(ler('MINUTAR SECRETARIA')).toBe('só despachos');
  });

  it('lê a anotação gravada pela chave antiga, e apagar apaga de vez', () => {
    comAntiga('TRIAGEM', 'antiga');
    expect(ler('TRIAGEM')).toBe('antiga');
    definir('TRIAGEM', '');
    expect(ler('TRIAGEM')).toBeUndefined();
  });

  it('editar a partir da antiga não mexe no que o outro nome mostrava', () => {
    unidade('🔔 TRIAGEM 🔔', 'TRIAGEM');
    comAntiga('TRIAGEM', 'antiga');
    definir('TRIAGEM', 'nova');
    expect(ler('TRIAGEM')).toBe('nova');
    expect(ler('🔔 TRIAGEM 🔔')).toBe('antiga');
  });
});
