import { describe, expect, it } from 'vitest';
import { deslocamentoParaCaber } from './useFocoNoQuadro';

describe('deslocamentoParaCaber', () => {
  it('não move o que já está à vista', () => {
    expect(deslocamentoParaCaber(10, 50, 0, 100)).toBe(0);
  });
  it('move o mínimo para mostrar o que passou de um lado ou do outro', () => {
    expect(deslocamentoParaCaber(120, 160, 0, 100)).toBe(-60);
    expect(deslocamentoParaCaber(-30, 10, 0, 100)).toBe(30);
  });
  it('maior do que a área mostra o começo', () => {
    expect(deslocamentoParaCaber(40, 240, 0, 100)).toBe(-40);
  });
});
