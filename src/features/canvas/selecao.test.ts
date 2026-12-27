import { afterEach, describe, expect, it, vi } from 'vitest';
import { confirmarApagarSelecao, deleteValeNoQuadro } from './selecao';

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

describe('deleteValeNoQuadro', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('vale com o foco no quadro ou em lugar nenhum', () => {
    document.body.innerHTML = '<div class="react-flow"><div id="no" tabindex="0"></div></div>';
    expect(deleteValeNoQuadro(document.getElementById('no'))).toBe(true);
    expect(deleteValeNoQuadro(document.body)).toBe(true);
  });

  it('não vale com o foco numa lista ou num botão do painel', () => {
    document.body.innerHTML = '<aside><select id="s"></select><button id="b"></button></aside>';
    expect(deleteValeNoQuadro(document.getElementById('s'))).toBe(false);
    expect(deleteValeNoQuadro(document.getElementById('b'))).toBe(false);
  });

  it('não vale com uma janela aberta, mesmo com o foco no quadro', () => {
    document.body.innerHTML =
      '<div class="react-flow"><div id="no" tabindex="0"></div></div><div class="modal" role="dialog"></div>';
    expect(deleteValeNoQuadro(document.getElementById('no'))).toBe(false);
    expect(deleteValeNoQuadro(document.body)).toBe(false);
  });
});
