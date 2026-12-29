import { describe, expect, it } from 'vitest';
import { JUNTAR, MANTER, type ItemComparado, type Mudanca, type Peca } from '@/domain';
import {
  aceiteCompleto,
  decidir,
  decisoesValidas,
  destinosDoAceite,
  paraGuardar,
  tudoDaVersao,
  type Decisoes,
} from './decisoes';

const peca = (chave: string, nos: string[]): Peca => ({ chave, tipo: 'atp', nome: chave, origem: '', destino: '', nos, valores: {} });
const mud = (chave: string, extra: Partial<Mudanca> = {}): Mudanca => ({
  chave,
  tipo: 'atp',
  sentido: 'entra',
  campos: [],
  divergente: false,
  depende: [],
  ...extra,
});
/** Uma versão por mudança, das propostas p1, p2… */
const item = (...ms: Mudanca[]): ItemComparado => ({
  ...(ms[0] as Mudanca),
  campos: [...new Map(ms.flatMap((m) => m.campos).map((c) => [c.campo, c])).values()],
  porCampo: ms.length > 1 && ms.every((m) => m.sentido === 'muda'),
  versoes: ms.map((m, i) => ({ id: `p${i + 1}`, propostas: [`p${i + 1}`], m })),
});
const campos = (...l: string[]) => l.map((campo) => ({ campo, divergente: false }));
const VAZIO: Decisoes = new Map();
const itens = [
  item(mud('loc')),
  item(mud('r1', { depende: ['loc'] })),
  item(mud('r2', { depende: ['loc'] })),
  item(mud('div', { divergente: true })),
  item(mud('usaDiv', { depende: ['div'] })),
  item(mud('duas', { sentido: 'muda', campos: campos('a', 'b') }), mud('duas', { sentido: 'muda', campos: campos('b') })),
];
const aceitas = (d: Decisoes) => [...d].filter(([, r]) => r.decisao === 'aceita').map(([c]) => c).sort();

describe('decidir (D-58, D-60)', () => {
  it('aceitar leva junto o que é necessário, e diz', () => {
    const r = decidir(itens, VAZIO, ['r1'], 'aceita');
    expect(aceitas(r.decisoes)).toEqual(['loc', 'r1']);
    expect(r.juntas).toEqual(['loc']);
    expect(decidir(itens, VAZIO, ['r1', 'loc'], 'aceita').juntas).toEqual([]);
  });

  it('deixar de aceitar devolve o que dependia', () => {
    const { decisoes } = decidir(itens, VAZIO, ['r1', 'r2'], 'aceita');
    for (const d of ['recusada', 'discutir', null] as const) {
      const r = decidir(itens, decisoes, ['loc'], d);
      expect(r.devolvidas.sort()).toEqual(['r1', 'r2']);
      expect(r.decisoes.get('loc')?.decisao).toBe(d ?? undefined);
      expect(r.decisoes.has('r1')).toBe(false);
    }
  });

  it('em lote, o que diverge ou tem duas versões não é aceito calado', () => {
    const r = decidir(itens, VAZIO, ['r1', 'div', 'usaDiv', 'duas'], 'aceita');
    expect(r.pedemEscolha).toEqual(['div', 'usaDiv', 'duas']);
    expect(aceitas(r.decisoes)).toEqual(['loc', 'r1']);
    expect(aceitas(decidir(itens, VAZIO, ['div'], 'aceita').decisoes)).toEqual(['div']);
    expect(decidir(itens, VAZIO, ['r1', 'div'], 'recusada').decisoes.size).toBe(2);
  });

  it('a dependência vem na versão de quem propôs', () => {
    const dois = [
      item(mud('loc'), mud('loc', { depende: [] })),
      { ...item(mud('x')), versoes: [{ id: 'p2', propostas: ['p2'], m: mud('x', { depende: ['loc'] }) }] },
    ];
    expect(decidir(dois, VAZIO, ['x'], 'aceita').decisoes.get('loc')?.aceite).toEqual({ versao: 'p2' });
  });

  it('retirar o localizador e pôr regra nele não convivem', () => {
    const sai = item(mud('loc:a', { tipo: 'localizador', sentido: 'sai', enviado: peca('loc:a', ['a']) }));
    const usa = { ...item(mud('u')), versoes: [{ id: 'p2', propostas: ['p2'], m: mud('u', { proposta: peca('u', ['a', 'b']) }) }] };
    const um = decidir([sai, usa], VAZIO, ['u'], 'aceita').decisoes;
    const r = decidir([sai, usa], um, ['loc:a'], 'aceita');
    expect(aceitas(r.decisoes)).toEqual(['loc:a']);
    expect(r.devolvidas).toEqual(['u']);
    expect(decidir([sai, usa], VAZIO, ['u', 'loc:a'], 'aceita').pedemEscolha).toEqual(['loc:a']);
  });
});

describe('escolha por campo', () => {
  const duas = itens[5] as ItemComparado;

  it('só vale completa e com alguma mudança', () => {
    expect(aceiteCompleto(duas, { campos: { a: 'p1' } })).toBe(false);
    expect(aceiteCompleto(duas, { campos: { a: MANTER, b: MANTER } })).toBe(false);
    expect(aceiteCompleto(duas, { campos: { a: MANTER, b: JUNTAR } })).toBe(true);
    expect(tudoDaVersao(duas, 'p2')).toEqual({ campos: { a: MANTER, b: 'p2' } });
  });

  it('diz o que houve com a proposta de cada pessoa', () => {
    expect(destinosDoAceite(duas, { campos: { a: 'p1', b: 'p2' } })).toEqual({ p1: 'parte', p2: 'aceita' });
    expect(destinosDoAceite(duas, { campos: { a: 'p1', b: 'p1' } })).toEqual({ p1: 'aceita', p2: 'outra' });
    expect(destinosDoAceite(duas, { campos: { a: MANTER, b: JUNTAR } })).toEqual({ p1: 'parte', p2: 'aceita' });
  });
});

describe('retomar', () => {
  it('a decisão deixa de valer quando chega outra versão, mas não quando alguém concorda', () => {
    const antes = [item(mud('x', { sentido: 'muda', campos: campos('a') }))];
    const guardadas = paraGuardar(antes, decidir(antes, VAZIO, ['x'], 'aceita').decisoes);
    expect(decisoesValidas(antes, guardadas).get('x')?.decisao).toBe('aceita');
    const x = antes[0] as ItemComparado;
    const concorda = { ...x, versoes: x.versoes.map((v) => ({ ...v, propostas: ['p1', 'p2'] })) };
    expect(decisoesValidas([concorda], guardadas).size).toBe(1);
    const outra = item(x.versoes[0]?.m as Mudanca, mud('x', { sentido: 'sai' }));
    expect(decisoesValidas([outra], guardadas).size).toBe(0);
  });
});
