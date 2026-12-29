import { describe, expect, it } from 'vitest';
import { aplicarMudancas } from './aplicarMudancas';
import { compararPlanos, type Mudanca } from './comparacao';
import type { Edge, Localizador, LocalizadorData, Plano } from './plano';
import type { Subitem } from './subitems';

const no = (id: string, nome: string, data: Partial<LocalizadorData> = {}, x = 0, y = 0): Localizador => ({
  id,
  position: { x, y },
  data: { nome, ja_criado: true, flags: [], ...data },
});
const regra = (id: string, eventoIds: string[], extra: Partial<Subitem> = {}): Subitem => ({
  id,
  categoria: 'Regra de ATP',
  nome: `Regra ${id}`,
  ja_criado: true,
  atp: { implantar: true, trigger: { tipo: 'E', eventoIds } },
  ...extra,
});
const seta = (id: string, source: string, target: string, subitems: Subitem[] = []): Edge => ({
  id,
  source,
  target,
  data: { kind: subitems.length ? 'atp' : 'manual', resumo: '', observacao: '', subitems },
});
const plano = (nodes: Localizador[], edges: Edge[], extra: Partial<Plano> = {}): Plano => ({
  version: 4,
  planoNome: 'P',
  flowMode: 'sharp',
  flags: [],
  nodes,
  edges,
  ...extra,
});
const A = no('a', 'A');
const B = no('b', 'B', {}, 400);
const C = no('c', 'C', {}, 800);
const base = plano([A, B, C], [seta('e', 'a', 'b', [regra('r', ['1'])]), seta('f', 'b', 'c')]);

type Lados = Parameters<typeof aplicarMudancas>[0];
const aplicar = (lados: Lados, quais: (m: Mudanca) => boolean = () => true) =>
  aplicarMudancas(lados, compararPlanos(lados).mudancas.filter(quais));
/** Setas presas a algo que não existe não se desenham e travariam o plano. */
const soltas = (p: Plano) => {
  const ids = new Set([...p.nodes, ...(p.entradas ?? []), ...(p.grupos ?? [])].map((x) => x.id));
  return p.edges.filter((e) => !ids.has(e.source) || !ids.has(e.target));
};

describe('aplicarMudancas (D-58)', () => {
  const proposta = plano(
    [no('a', 'A2', { descricao: 'nova' }), B, no('n', 'Novo', {}, 410, 10)],
    [
      seta('e', 'a', 'b', [regra('r', ['1', '2']), regra('s', ['3'], { eprocAtp: 50 })]),
      seta('g', 'b', 'n', [regra('t', ['4'])]),
    ],
  );

  it('aceitar tudo deixa o plano sem nada mais a propor', () => {
    const lados = { enviado: base, hoje: base, proposta };
    const fica = aplicar(lados);
    expect(compararPlanos({ enviado: base, hoje: fica, proposta }).mudancas).toEqual([]);
    expect(compararPlanos({ hoje: fica, proposta }).mudancas).toEqual([]);
    expect(soltas(fica)).toEqual([]);
  });

  it('não altera o plano recebido, e sem mudanças devolve o mesmo', () => {
    const copia = structuredClone(base);
    aplicar({ hoje: base, proposta });
    expect(base).toEqual(copia);
    expect(aplicarMudancas({ hoje: base, proposta }, [])).toEqual(base);
  });

  it('cada mudança sozinha, com o que ela precisa, deixa um plano íntegro', () => {
    const lados = { enviado: base, hoje: base, proposta };
    const { mudancas } = compararPlanos(lados);
    for (const m of mudancas) expect(soltas(aplicarMudancas(lados, [m]))).toEqual([]);
  });

  it('muda só o campo proposto e preserva o que mudou aqui', () => {
    const hoje = plano(
      [no('a', 'A', { observacao: 'minha' }), B, C],
      [seta('e', 'a', 'b', [regra('r', ['1'], { nome: 'Meu nome', eprocAtp: 7 })]), seta('f', 'b', 'c')],
    );
    const fica = aplicar({ enviado: base, hoje, proposta }, (m) => m.sentido === 'muda');
    expect(fica.nodes[0]?.data).toMatchObject({ nome: 'A2', descricao: 'nova', observacao: 'minha' });
    expect(fica.edges[0]?.data.subitems).toEqual([regra('r', ['1', '2'], { nome: 'Meu nome', eprocAtp: 7 })]);
  });

  it('o que entra chega por fazer, sem o número de outro lugar e sem cobrir ninguém', () => {
    const fica = aplicar({ enviado: base, hoje: base, proposta }, (m) => m.sentido === 'entra');
    const novo = fica.nodes.find((n) => n.id === 'n');
    expect(novo?.data.ja_criado).toBe(false);
    expect(novo?.position).toEqual({ x: 410, y: 120 });
    const s = fica.edges[0]?.data.subitems.find((x) => x.id === 's');
    expect(s).toMatchObject({ ja_criado: false });
    expect(s).not.toHaveProperty('eprocAtp');
  });

  it('retirar a única regra tira a seta que a proposta tirou, e só ela', () => {
    const semSeta = plano([A, B, C], [seta('f', 'b', 'c')]);
    expect(aplicar({ hoje: base, proposta: semSeta }).edges.map((e) => e.id)).toEqual(['f']);
    const semRegra = plano([A, B, C], [seta('e', 'a', 'b'), seta('f', 'b', 'c')]);
    expect(aplicar({ hoje: base, proposta: semRegra }, (m) => m.tipo === 'atp').edges.map((e) => e.id)).toEqual(['e', 'f']);
    // Regra acrescentada aqui depois do envio segura a seta.
    const hoje = plano([A, B, C], [seta('e', 'a', 'b', [regra('r', ['1']), regra('minha', ['9'])]), seta('f', 'b', 'c')]);
    const fica = aplicar({ enviado: base, hoje, proposta: semSeta });
    expect(fica.edges[0]?.data.subitems.map((x) => x.id)).toEqual(['minha']);
  });

  it('retirar um localizador que passou a ser usado aqui diverge e diz o que leva', () => {
    const hoje = plano([A, B, C], [...base.edges, seta('z', 'c', 'a', [regra('minha', ['9'])])]);
    const semC = plano([A, B], [base.edges[0] as Edge]);
    const m = compararPlanos({ enviado: base, hoje, proposta: semC }).mudancas.find((x) => x.chave === 'loc:c');
    expect(m).toMatchObject({ sentido: 'sai', divergente: true });
    expect(m?.leva?.map((p) => p.chave)).toEqual(['rec:z:minha']);
    const fica = aplicar({ enviado: base, hoje, proposta: semC });
    expect(fica.nodes.map((n) => n.id)).toEqual(['a', 'b']);
    expect(soltas(fica)).toEqual([]);
  });

  it('retirar o localizador depende de religar a seta que a proposta religou', () => {
    const religada = plano([A, C], [{ ...(base.edges[0] as Edge), target: 'c' }]);
    const lados = { enviado: base, hoje: base, proposta: religada };
    const loc = compararPlanos(lados).mudancas.find((m) => m.chave === 'loc:b');
    expect(loc?.depende).toEqual(['seta:f', 'seta:e']);
    expect(aplicar(lados).edges.map((e) => [e.id, e.target, e.data.subitems.length])).toEqual([['e', 'c', 1]]);
  });

  it('regra nova sobre localizador retirado daqui diverge e o traz de volta', () => {
    const hoje = plano([A, B], [base.edges[0] as Edge]);
    const nova = plano([A, B, C], [...base.edges, seta('k', 'a', 'c', [regra('q', ['8'])])]);
    const lados = { enviado: base, hoje, proposta: nova };
    const m = compararPlanos(lados).mudancas.find((x) => x.chave === 'rec:k:q');
    expect(m?.divergente).toBe(true);
    const fica = aplicar(lados);
    expect(fica.nodes.map((n) => n.id)).toEqual(['a', 'b', 'c']);
    expect(soltas(fica)).toEqual([]);
  });

  it('leva o atalho, a entrada e a moldura em que a seta nova se prende', () => {
    const nova = plano(
      [A, B, C, no('t', '', { atalhoPara: 'n' }), no('n', 'Novo', {}, 0, 500)],
      [...base.edges, seta('k', 'x', 't', [regra('q', ['8'])]), seta('l', 'a', 'm')],
      {
        entradas: [{ id: 'x', position: { x: 0, y: 900 }, rotulo: 'Evento' }],
        grupos: [{ id: 'm', rotulo: 'M', cor: 1, position: { x: 0, y: 0 }, largura: 9, altura: 9, membros: ['a', 'n'] }],
      },
    );
    const lados = { enviado: base, hoje: base, proposta: nova };
    const fica = aplicar(lados, (m) => m.tipo !== 'localizador');
    expect(fica.nodes.map((n) => n.id).sort()).toEqual(['a', 'b', 'c', 'n', 't']);
    expect(soltas(fica)).toEqual([]);
  });

  it('setor casa pelo nome, e o que falta vem com a definição', () => {
    const f = (id: string, label: string) => ({ id, code: 'S', label, cor: 1 as const });
    const hoje = plano([A], [], { flags: [f('f1', 'Secretaria')] });
    const nova = plano([no('a', 'A', { flags: ['f1', 'f2'] })], [], { flags: [f('f1', 'Gabinete'), f('f2', 'Secretaria')] });
    const fica = aplicar({ hoje, proposta: nova });
    expect(fica.flags.map((x) => [x.id, x.label])).toEqual([['f1', 'Secretaria'], ['f1-p', 'Gabinete']]);
    expect(fica.nodes[0]?.data.flags).toEqual(['f1-p', 'f1']);
  });

  it('regra pendurada entra, muda e sai do localizador', () => {
    const pend = (id: string, tira: string) => ({ ...regra(id, ['1']), categoria: 'Regra de ATP' as const, efeito: 'limpeza' as const, tira });
    const com = (...regras: ReturnType<typeof pend>[]) => plano([no('a', 'A', regras.length ? { regrasSemMover: regras } : {})], []);
    const ler = (p: Plano) => p.nodes[0]?.data.regrasSemMover?.map((r) => `${r.id}:${r.tira}`);
    const hoje = com(pend('p', 'X'), pend('q', 'X'));
    expect(ler(aplicar({ hoje, proposta: com(pend('p', 'Y'), pend('n', 'Z')) }))).toEqual(['p:Y', 'n:Z']);
    expect(aplicar({ hoje, proposta: com() }).nodes[0]?.data).not.toHaveProperty('regrasSemMover');
  });

  it('preferência: muda o tipo sem perder o resto', () => {
    const pref = (tipo: string): Subitem => ({ id: 'p', categoria: 'Preferência', nome: 'P', ja_criado: true, pref: { implantar: true, tipo, acao: 'x' } as never });
    const com = (t: string) => plano([A, B], [seta('e', 'a', 'b', [pref(t)])]);
    const fica = aplicar({ hoje: com('T1'), proposta: com('T2') });
    expect(fica.edges[0]?.data.subitems[0]?.pref).toEqual({ implantar: true, tipo: 'T2', acao: 'x' });
  });
});
