import { describe, expect, it } from 'vitest';
import type { Mudanca } from '@/domain';
import { decidir, type Decisoes } from './decisoes';

const m = (chave: string, depende: string[] = [], divergente = false): Mudanca => ({
  chave,
  tipo: 'atp',
  sentido: 'entra',
  campos: [],
  divergente,
  depende,
});
const mudancas = [m('loc'), m('r1', ['loc']), m('r2', ['loc']), m('div', [], true), m('usaDiv', ['div'])];
const VAZIO: Decisoes = new Map();

describe('decidir (D-58)', () => {
  it('aceitar leva junto o que é necessário, e diz', () => {
    const r = decidir(mudancas, VAZIO, ['r1'], 'aceita');
    expect([...r.decisoes.keys()]).toEqual(['loc', 'r1'].reverse());
    expect(r.juntas).toEqual(['loc']);
    expect(decidir(mudancas, VAZIO, ['r1', 'loc'], 'aceita').juntas).toEqual([]);
  });

  it('deixar de aceitar devolve o que dependia', () => {
    const { decisoes } = decidir(mudancas, VAZIO, ['r1', 'r2'], 'aceita');
    for (const d of ['recusada', 'discutir', null] as const) {
      const r = decidir(mudancas, decisoes, ['loc'], d);
      expect(r.devolvidas.sort()).toEqual(['r1', 'r2']);
      expect(r.decisoes.get('loc')).toBe(d ?? undefined);
      expect(r.decisoes.has('r1')).toBe(false);
    }
  });

  it('em lote, o que você também mexeu não é aceito calado', () => {
    const r = decidir(mudancas, VAZIO, ['r1', 'div', 'usaDiv'], 'aceita');
    expect(r.pedemEscolha).toEqual(['div', 'usaDiv']);
    expect([...r.decisoes.keys()].sort()).toEqual(['loc', 'r1']);
    expect(decidir(mudancas, VAZIO, ['div'], 'aceita').decisoes.get('div')).toBe('aceita');
    // Recusar em lote não perde nada daqui.
    expect(decidir(mudancas, VAZIO, ['r1', 'div'], 'recusada').decisoes.size).toBe(2);
  });
});
