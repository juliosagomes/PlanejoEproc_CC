import { describe, expect, it } from 'vitest';
import { aplicarMudancas, compararPlanos, type Edge, type Localizador, type LocalizadorData, type Plano, type Subitem } from '@/domain';
import { PlanoSchema } from '@/infra/storage';
import { checklistToMarkdown, contarChecklist, deriveChecklist } from '@/features/checklist/derive';
import { comPendencias } from './pendencias';

const no = (id: string, nome: string, data: Partial<LocalizadorData> = {}): Localizador => ({
  id,
  position: { x: 0, y: 0 },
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
const hoje = plano([A, B, no('c', 'C')], [seta('e', 'a', 'b', [regra('r', ['1'], { eprocAtp: 7 })])]);
const aplicar = (de: Plano, proposta: Plano) =>
  comPendencias(de, aplicarMudancas({ hoje: de, proposta }, compararPlanos({ hoje: de, proposta }).mudancas));
const lista = (p: Plano) => deriveChecklist(p.nodes, p.edges, [], [], p.retiradas);

describe('comPendencias (D-59)', () => {
  it('o que existe no Eproc e mudou vira "alterar", com o que fazer', () => {
    const fica = aplicar(hoje, plano([no('a', 'A novo'), B, no('c', 'C')], [seta('e', 'a', 'b', [regra('r', ['1', '2'], { eprocAtp: 7 })])]));
    expect(fica.nodes[0]?.data).toMatchObject({ ja_criado: false, alterar: 'Nome: de "A" para "A novo"' });
    const r = fica.edges[0]?.data.subitems[0];
    expect(r).toMatchObject({ ja_criado: false, eprocAtp: 7 });
    expect(r?.alterar).toMatch(/^Quando: pôr "Evento: /);
    expect(fica.retiradas).toBeUndefined();
    const md = checklistToMarkdown('P', lista(fica));
    expect(md).toContain('- [ ] **Alterar** A novo');
    expect(md).toContain('  - Nome: de "A" para "A novo"');
    // Sobrevive a gravar e reler.
    expect(PlanoSchema.parse(JSON.parse(JSON.stringify(fica)))).toEqual(fica);
  });

  it('o que ainda não existe lá continua por criar', () => {
    const porCriar = plano([no('a', 'A', { ja_criado: false }), B], []);
    const fica = aplicar(porCriar, plano([no('a', 'A2', { ja_criado: false }), B], []));
    expect(fica.nodes[0]?.data).not.toHaveProperty('alterar');
  });

  it('anotação do plano não é tarefa no Eproc', () => {
    const fica = aplicar(hoje, plano([no('a', 'A', { observacao: 'x' }), B, no('c', 'C')], hoje.edges));
    expect(fica.nodes[0]?.data).toMatchObject({ ja_criado: true, observacao: 'x' });
  });

  it('a segunda alteração soma à primeira, se ela não foi feita', () => {
    const p = (nome: string, d?: string) => plano([no('a', nome, d ? { descricao: d } : {}), B, no('c', 'C')], hoje.edges);
    const um = aplicar(hoje, p('A2'));
    expect(aplicar(um, p('A2', 'desc')).nodes[0]?.data.alterar).toBe('Nome: de "A" para "A2"\nDescrição: de "" para "desc"');
    const feita = { ...um, nodes: um.nodes.map((n) => ({ ...n, data: { ...n.data, ja_criado: true } })) };
    expect(aplicar(feita, p('A2', 'desc')).nodes[0]?.data.alterar).toBe('Descrição: de "" para "desc"');
  });

  it('o que saiu e existe lá vira "desativar"; o que voltou deixa a lista', () => {
    const sem = aplicar(hoje, plano([A, B], []));
    expect(sem.retiradas?.map((r) => [r.tipo, r.nome, r.eprocAtp])).toEqual([
      ['localizador', 'C', undefined],
      ['atp', 'Regra r', 7],
    ]);
    const g = lista(sem);
    expect(g['Desativar no Eproc'].map((i) => i.nome)).toEqual(['Localizador: C', 'Regra 7: Regra r']);
    expect(contarChecklist(g)).toEqual({ total: 4, done: 2 });
    expect(aplicar(sem, hoje).retiradas).toBeUndefined();
  });

  it('cópia do mesmo localizador que continua no plano não é para desativar', () => {
    const com = plano([A, no('a2', 'A')], []);
    expect(aplicar(com, plano([A], [])).retiradas).toBeUndefined();
  });

  it('seta religada: a regra muda de destino', () => {
    const fica = aplicar(hoje, plano(hoje.nodes, [seta('e', 'a', 'c', [regra('r', ['1'], { eprocAtp: 7 })])]));
    expect(fica.edges[0]?.data.subitems[0]?.alterar).toBe('Vai para: tirar "B"; pôr "C"');
  });

  it('ação preferencial: a que ficou mantém o estado, a que saiu é para desativar', () => {
    const acao = (id: string, nome: string, ja_criado: boolean) => ({ id, nome, ja_criado });
    const de = plano([no('a', 'A', { acoesPreferenciais: [acao('1', 'X', true), acao('2', 'Y', true)] })], []);
    const fica = aplicar(de, plano([no('a', 'A', { acoesPreferenciais: [acao('9', 'X', false), acao('8', 'Z', true)] })], []));
    expect(fica.nodes[0]?.data.acoesPreferenciais).toEqual([acao('1', 'X', true), acao('8', 'Z', false)]);
    expect(fica.retiradas?.map((r) => r.nome)).toEqual(['Y']);
  });
});
