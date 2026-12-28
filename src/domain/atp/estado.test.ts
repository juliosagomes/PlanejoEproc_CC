import { describe, expect, it } from 'vitest';
import { faltaNoGatilho } from './estado';

describe('faltaNoGatilho: número que não existe conta como falta', () => {
  it('dia do mês fora de 1 a 31, ou quebrado', () => {
    const dia = (diaMes: number) => faltaNoGatilho({ tipo: 'D', tipoData: 'M', diaMes });
    expect(dia(45)).toBe('dia do mês');
    expect(dia(0)).toBe('dia do mês');
    expect(dia(1.5)).toBe('dia do mês');
    expect(dia(31)).toBeUndefined();
  });

  it('dias negativos ou quebrados; zero vale', () => {
    expect(faltaNoGatilho({ tipo: 'V', dias: -1.5 })).toBe('quantos dias sem movimentação');
    expect(faltaNoGatilho({ tipo: 'L', dias: 1.5 })).toBe('quantos dias no localizador');
    expect(faltaNoGatilho({ tipo: 'L', dias: 0 })).toBeUndefined();
  });
});
