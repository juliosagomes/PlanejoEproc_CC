import { describe, expect, it } from 'vitest';
import { JUNTAR, MANTER, aplicarAceites, compararVarias, valorSomado, type Aceite } from './compararVarias';
import type { Edge, Localizador, LocalizadorData, Plano } from './plano';
import type { AtpRule } from './regras';
import type { Subitem } from './subitems';

const no = (id: string, nome: string, data: Partial<LocalizadorData> = {}): Localizador => ({
  id,
  position: { x: 0, y: 0 },
  data: { nome, ja_criado: false, flags: [], ...data },
});
const regra = (id: string, eventoIds: string[], atp: Partial<AtpRule> = {}, extra: Partial<Subitem> = {}): Subitem => ({
  id,
  categoria: 'Regra de ATP',
  nome: 'Decurso',
  ja_criado: false,
  atp: { implantar: true, trigger: { tipo: 'E', eventoIds }, ...atp },
  ...extra,
});
const seta = (id: string, source: string, target: string, subitems: Subitem[] = []): Edge => ({
  id,
  source,
  target,
  data: { kind: 'atp', resumo: '', observacao: '', subitems },
});
const plano = (nodes: Localizador[], edges: Edge[]): Plano => ({
  version: 4,
  planoNome: 'P',
  flowMode: 'sharp',
  flags: [],
  nodes,
  edges,
});
const A = no('a', 'A');
const B = no('b', 'B');
const com = (r: Subitem) => plano([A, B], [seta('e', 'a', 'b', [r])]);
const hoje = com(regra('r', ['1']));
const receber = (...planos: Plano[]) => planos.map((p, i) => ({ id: `p${i + 1}`, plano: p, enviado: hoje }));
const aceitar = (c: ReturnType<typeof compararVarias>, a: Record<string, Aceite>) =>
  aplicarAceites(hoje, c, new Map(Object.entries(a)));

describe('compararVarias (D-60)', () => {
  it('quem propôs o mesmo vira uma versão só', () => {
    const c = compararVarias(hoje, receber(com(regra('r', ['1', '2'])), com(regra('r', ['2', '1'])), com(regra('r', ['3']))));
    expect(c.itens).toHaveLength(1);
    expect(c.itens[0]?.versoes.map((v) => v.propostas)).toEqual([['p1', 'p2'], ['p3']]);
    expect(c.itens[0]?.porCampo).toBe(true);
  });

  it('escolhe o gatilho de uma e o nome de outra, e mantém o resto', () => {
    const c = compararVarias(
      hoje,
      receber(com(regra('r', ['2'], { observacoes: 'x' })), com(regra('r', ['3'], {}, { nome: 'Outro' }))),
    );
    const fica = aceitar(c, { 'rec:e:r': { campos: { trigger: 'p1', nome: 'p2', observacoes: MANTER } } });
    expect(fica.edges[0]?.data.subitems).toEqual([regra('r', ['2'], {}, { nome: 'Outro' })]);
  });

  it('soma o que as versões acrescentam, e não soma quando alguém tirou', () => {
    const c = compararVarias(hoje, receber(com(regra('r', ['1', '2'])), com(regra('r', ['1', '3']))));
    const fica = aceitar(c, { 'rec:e:r': { campos: { trigger: JUNTAR } } });
    expect(fica.edges[0]?.data.subitems[0]?.atp?.trigger).toEqual({ tipo: 'E', eventoIds: ['1', '2', '3'] });
    const tira = compararVarias(hoje, receber(com(regra('r', ['2'])), com(regra('r', ['1', '3']))));
    expect(tira.itens[0] && valorSomado(tira.itens[0], 'trigger')).toBeUndefined();
    const tipos = compararVarias(
      hoje,
      receber(com(regra('r', ['1', '2'])), com(regra('r', [], { trigger: { tipo: 'P', peticaoTipoIds: ['9'] } }))),
    );
    expect(tipos.itens[0] && valorSomado(tipos.itens[0], 'trigger')).toBeUndefined();
  });

  it('o mesmo localizador criado por duas pessoas é um item só', () => {
    const nova = (n: string, e: string, r: string, eventos: string[]) =>
      plano([A, B, no(n, 'Paralisados')], [...hoje.edges, seta(e, 'b', n, [regra(r, eventos, {}, { nome: 'Parada' })])]);
    const c = compararVarias(hoje, receber(nova('n1', 'e1', 'r1', ['5']), nova('n2', 'e2', 'r2', ['6'])));
    expect(c.itens.map((i) => [i.chave, i.versoes.length])).toEqual([['loc:n1', 1], ['rec:e1:r1', 2]]);
    expect(c.itens[0]?.versoes[0]?.propostas).toEqual(['p1', 'p2']);
    const fica = aceitar(c, { 'loc:n1': { versao: 'p1' }, 'rec:e1:r1': { versao: 'p2' } });
    expect(fica.nodes).toHaveLength(3);
    expect(fica.edges[1]).toMatchObject({ source: 'b', target: 'n1' });
    expect(fica.edges[1]?.data.subitems[0]?.atp?.trigger).toEqual({ tipo: 'E', eventoIds: ['6'] });
  });

  it('cópia nova de um localizador que já existe não rouba o id dele', () => {
    const c = compararVarias(hoje, receber(plano([A, B, no('copia', 'B')], hoje.edges), hoje));
    expect(c.itens.map((i) => i.chave)).toEqual(['loc:copia']);
    expect(c.propostas[1]?.plano).toEqual(hoje);
  });

  it('uma muda e outra retira: versões inteiras', () => {
    const c = compararVarias(hoje, receber(com(regra('r', ['1', '2'])), plano([A, B], [])));
    const item = c.itens.find((i) => i.chave === 'rec:e:r');
    expect(item?.versoes.map((v) => v.m.sentido)).toEqual(['muda', 'sai']);
    expect(item?.porCampo).toBe(false);
    expect(aceitar(c, { 'rec:e:r': { versao: 'p2' } }).edges).toEqual([]);
    expect(aceitar(c, { 'rec:e:r': { versao: 'p1' } }).edges[0]?.data.subitems).toEqual([regra('r', ['1', '2'])]);
  });

  it('propostas que partiram de cópias diferentes não brigam pelo que só a cópia mudou', () => {
    const agora = com(regra('r', ['1', '9']));
    const c = compararVarias(agora, [
      { id: 'p1', enviado: hoje, plano: com(regra('r', ['1'], {}, { nome: 'N' })) },
      { id: 'p2', enviado: agora, plano: com(regra('r', ['1', '9'], {}, { nome: 'N' })) },
    ]);
    expect(c.itens[0]?.versoes).toHaveLength(1);
    const fica = aplicarAceites(agora, c, new Map([['rec:e:r', { versao: 'p1' }]]));
    expect(fica.edges[0]?.data.subitems[0]).toEqual(regra('r', ['1', '9'], {}, { nome: 'N' }));
  });
});
