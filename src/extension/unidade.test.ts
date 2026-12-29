import { afterEach, describe, expect, it, vi } from 'vitest';
import { coletarDaUnidade, ehEnderecoDoEproc, SemAbaDoEprocError, SemAcessoAoEprocError } from './unidade';

type Aba = { id?: number; url?: string };

function chromeFalso(abas: Aba[], acesso = true) {
  const executeScript = vi.fn().mockResolvedValue([{ result: { fontes: { x: 1 } } }]);
  vi.stubGlobal('chrome', {
    storage: { local: {} },
    tabs: { query: vi.fn().mockResolvedValue(abas) },
    scripting: { executeScript },
    permissions: { contains: vi.fn().mockResolvedValue(acesso) },
  });
  return executeScript;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('aba do Eproc sem a permissão tabs (D-48, revisão)', () => {
  it('injeta na aba do Eproc', async () => {
    const exec = chromeFalso([{ id: 7, url: 'https://eproc1g.tjmg.jus.br/eproc/controlador.php' }]);
    await coletarDaUnidade();
    expect(exec.mock.calls[0]![0].target.tabId).toBe(7);
  });

  it('ignora abas de outros sites que o Chrome devolve quando o acesso foi tirado', async () => {
    const exec = chromeFalso([
      { id: 1 },
      { id: 2, url: 'https://www.google.com/' },
      { id: 3, url: 'https://eproc1g.tjmg.jus.br/eproc/' },
    ]);
    await coletarDaUnidade();
    expect(exec.mock.calls[0]![0].target.tabId).toBe(3);
  });

  it('sem acesso ao site, explica como devolver o acesso', async () => {
    const exec = chromeFalso([{ id: 1 }, { id: 2 }], false);
    await expect(coletarDaUnidade()).rejects.toBeInstanceOf(SemAcessoAoEprocError);
    expect(exec).not.toHaveBeenCalled();
  });

  it('com acesso e sem aba aberta, pede para abrir o Eproc', async () => {
    chromeFalso([], true);
    await expect(coletarDaUnidade()).rejects.toBeInstanceOf(SemAbaDoEprocError);
  });
});

describe('ehEnderecoDoEproc', () => {
  it.each([
    ['https://eproc1g.tjmg.jus.br/eproc/controlador.php', true],
    ['https://eproc.trf4.jus.br/eproc2trf4/', true],
    ['http://eproc1g.tjmg.jus.br/eproc/', false],
    ['https://eproc1g.tjmg.jus.br/outro/', false],
    ['https://jus.br.exemplo.com/eproc/', false],
    ['https://exemplojus.br/eproc/', false],
    [undefined, false],
  ])('%s → %s', (url, esperado) => {
    expect(ehEnderecoDoEproc(url)).toBe(esperado);
  });
});
