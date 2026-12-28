import { describe, expect, it } from 'vitest';
import { trocarTipoControle } from './GatilhoCampos';

describe('trocarTipoControle', () => {
  it('ir a outro tipo e voltar devolve o que estava preenchido', () => {
    const a = { tipo: 'A' as const, eventoIds: ['1'], peticaoTipoIds: ['48'], documentos: ['9'] };
    const l = trocarTipoControle(a, 'L');
    expect(l).toEqual({ tipo: 'L' });
    expect(trocarTipoControle(l, 'A', a)).toEqual(a);
  });

  it('na volta, vale o que mudou no caminho', () => {
    const a = { tipo: 'A' as const, eventoIds: ['1'], documentos: ['9'] };
    const e = { tipo: 'E' as const, eventoIds: ['1', '2'] };
    expect(trocarTipoControle(e, 'A', a)).toEqual({ tipo: 'A', eventoIds: ['1', '2'], documentos: ['9'] });
  });
});
