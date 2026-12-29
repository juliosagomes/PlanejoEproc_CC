import { describe, expect, it } from 'vitest';
import { nomeSugerido, semRepetirNomes } from './unidadesLocais';
import type { Plano } from './plano';

const plano = (planoNome: string, atalho?: string): Plano =>
  ({
    planoNome,
    nodes: atalho
      ? [{ id: 'n', position: { x: 0, y: 0 }, data: { nome: '', atalhoOutroPlano: { planoId: 'x', noId: 'y', planoNome: atalho, nome: 'Z' } } }]
      : [],
  }) as unknown as Plano;

describe('semRepetirNomes (D-56)', () => {
  it('dá a origem só ao nome repetido, e o atalho entre os que chegam acompanha', () => {
    const [a, b] = semRepetirNomes([plano('Conhecimento'), plano('Execução', 'Conhecimento')], ['Conhecimento'], 'Juizado');
    expect([a?.planoNome, b?.planoNome]).toEqual(['Conhecimento (Juizado)', 'Execução']);
    expect(b?.nodes[0]?.data.atalhoOutroPlano?.planoNome).toBe('Conhecimento (Juizado)');
  });

  it('juntar o mesmo arquivo duas vezes numera', () => {
    const [a] = semRepetirNomes([plano('C')], ['C', 'C (J)'], 'J');
    expect(a?.planoNome).toBe('C (J 2)');
  });
});

describe('nomeSugerido', () => {
  it('usa a origem, ou o nome do arquivo limpo', () => {
    expect(nomeSugerido({ nome: 'Juizado', planoIds: [] }, 'x.json')).toBe('Juizado');
    expect(nomeSugerido({ sigla: 'JESP', planoIds: [] }, 'x.json')).toBe('JESP');
    expect(nomeSugerido(undefined, 'planos-juizado.json')).toBe('Planos juizado');
    expect(nomeSugerido(undefined, 'planejoeproc-bundle-2026-12-29 (1).json')).toBe('Planos recebidos');
  });
});
