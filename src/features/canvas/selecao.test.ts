import { afterEach, describe, expect, it, vi } from 'vitest';
import { confirmarApagarSelecao, confirmarDesfazerGrupo, deleteValeNoQuadro } from './selecao';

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

describe('confirmarDesfazerGrupo', () => {
  const setas = [
    { source: 'g', target: 'a' },
    { source: 'b', target: 'g' },
    { source: 'a', target: 'b' },
  ];

  it('avisa quantas transições presas à moldura saem junto', () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    expect(confirmarDesfazerGrupo('g', setas)).toBe(false);
    expect(confirm.mock.calls[0]![0]).toContain('2 transições ligadas à moldura');
  });

  it('sem seta na moldura, não pergunta', () => {
    const confirm = vi.spyOn(window, 'confirm');
    expect(confirmarDesfazerGrupo('outro', setas)).toBe(true);
    expect(confirm).not.toHaveBeenCalled();
  });
});

describe('deleteValeNoQuadro', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('vale com o foco no quadro ou em lugar nenhum', () => {
    document.body.innerHTML = '<div class="react-flow"><div id="no" tabindex="0"></div></div>';
    expect(deleteValeNoQuadro(document.getElementById('no'), true)).toBe(true);
    expect(deleteValeNoQuadro(document.body, true)).toBe(true);
  });

  it('sem foco, só vale se o último clique foi no quadro (fechar uma janela solta o foco)', () => {
    document.body.innerHTML = '<div class="react-flow"><div id="no" tabindex="0"></div></div>';
    expect(deleteValeNoQuadro(document.body, false)).toBe(false);
    expect(deleteValeNoQuadro(document.getElementById('no'), false)).toBe(true);
  });

  it('não vale com o foco numa lista ou num botão do painel', () => {
    document.body.innerHTML = '<aside><select id="s"></select><button id="b"></button></aside>';
    expect(deleteValeNoQuadro(document.getElementById('s'), true)).toBe(false);
    expect(deleteValeNoQuadro(document.getElementById('b'), true)).toBe(false);
  });

  it('não vale com uma janela aberta, mesmo com o foco no quadro', () => {
    document.body.innerHTML =
      '<div class="react-flow"><div id="no" tabindex="0"></div></div><div class="modal" role="dialog"></div>';
    expect(deleteValeNoQuadro(document.getElementById('no'), true)).toBe(false);
    expect(deleteValeNoQuadro(document.body, true)).toBe(false);
  });
});
