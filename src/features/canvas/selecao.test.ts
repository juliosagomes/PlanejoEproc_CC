import { afterEach, describe, expect, it, vi } from 'vitest';
import { confirmarApagarSelecao } from './selecao';

afterEach(() => vi.restoreAllMocks());

describe('confirmarApagarSelecao', () => {
  it('conta notas, entradas e molduras, que também são apagadas', () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
    confirmarApagarSelecao(2, 0, 1, 1);
    const texto = confirm.mock.calls[0]![0] as string;
    expect(texto).toContain('2 localizadores');
    expect(texto).toContain('1 nota ou entrada por evento');
    expect(texto).toContain('1 moldura');
  });
});
