import { describe, expect, it } from 'vitest';
import { ESCRITA_DISPONIVEL, HOSTS_COM_ESCRITA, hostComEscrita } from './escrita';

describe('chave de escrita no Eproc (D-49)', () => {
  it('vem desligada: só o build com escrita (--mode escrita) a liga', () => {
    // Se este teste falhar, alguém deixou VITE_ESCRITA=1 no ambiente do build
    // da loja — e a ficha da loja, que diz "só leitura", deixa de ser verdade.
    expect(ESCRITA_DISPONIVEL).toBe(false);
  });

  it('só libera o host em que a tela de cadastro foi levantada', () => {
    expect(HOSTS_COM_ESCRITA).toEqual(['eproc1g.tjmg.jus.br']);
    expect(hostComEscrita('eproc1g.tjmg.jus.br')).toBe(true);
    expect(hostComEscrita(' EPROC1G.TJMG.JUS.BR ')).toBe(true);
    expect(hostComEscrita('eproc2g.tjmg.jus.br')).toBe(false);
    expect(hostComEscrita('eproc.trf4.jus.br')).toBe(false);
    expect(hostComEscrita('')).toBe(false);
  });
});
