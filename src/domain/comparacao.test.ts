import { describe, expect, it } from 'vitest';
import { compararPlanos, envioDeOrigem, parentesco, type PlanoEnviado } from './comparacao';
import type { Edge, Localizador, LocalizadorData, Plano } from './plano';
import type { Subitem } from './subitems';

const no = (id: string, nome: string, data: Partial<LocalizadorData> = {}): Localizador => ({
  id,
  position: { x: 0, y: 0 },
  data: { nome, ja_criado: false, flags: [], ...data },
});
const regra = (id: string, eventoIds: string[], extra: Partial<Subitem> = {}): Subitem => ({
  id,
  categoria: 'Regra de ATP',
  nome: `Regra ${id}`,
  ja_criado: false,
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
const A = no('a', 'Ag. Réplica');
const B = no('b', 'Analisar Réplica');
const base = plano([A, B], [seta('e', 'a', 'b', [regra('r', ['1'])])]);
const comRegra = (r: Subitem) => plano([A, B], [seta('e', 'a', 'b', [r])]);
const resumo = (l: Parameters<typeof compararPlanos>[0]) =>
  compararPlanos(l).mudancas.map((m) => `${m.sentido} ${m.chave}${m.divergente ? ' !' : ''}`);

describe('compararPlanos (D-57)', () => {
  it('posição, "já criado", número da regra e ordem dos códigos não são mudança', () => {
    const proposta = plano(
      [{ ...A, position: { x: 90, y: 9 }, data: { ...A.data, ja_criado: true, descricao: ' ' } }, B],
      [seta('e', 'a', 'b', [regra('r', ['2', '1'], { eprocAtp: 9, ja_criado: true })])],
    );
    expect(compararPlanos({ hoje: comRegra(regra('r', ['1', '2'])), proposta })).toEqual({ mudancas: [], fora: [] });
  });

  it('diz o campo da regra que mudou', () => {
    const [m] = compararPlanos({ hoje: base, proposta: comRegra(regra('r', ['1', '2'])) }).mudancas;
    expect(m).toMatchObject({ tipo: 'atp', sentido: 'muda', campos: [{ campo: 'trigger', divergente: false }] });
  });

  it('localizador novo com a regra que o usa: a seta não aparece à parte, e a regra depende dele', () => {
    const proposta = plano([A, B, no('c', 'Novo')], [...base.edges, seta('n', 'b', 'c', [regra('x', ['3'])])]);
    const { mudancas } = compararPlanos({ enviado: base, hoje: base, proposta });
    expect(mudancas.map((m) => m.chave)).toEqual(['loc:c', 'rec:n:x']);
    expect(mudancas[1]?.depende).toEqual(['loc:c']);
  });

  it('seta sem recurso aparece como transição', () => {
    const proposta = plano([A, B], [...base.edges, seta('n', 'b', 'a')]);
    expect(resumo({ hoje: base, proposta })).toEqual(['entra seta:n']);
  });

  it('retirar o localizador depende de retirar o que passa por ele', () => {
    const { mudancas } = compararPlanos({ hoje: base, proposta: plano([A], []) });
    expect(mudancas.map((m) => [m.sentido, m.chave, m.depende])).toEqual([
      ['sai', 'loc:b', ['rec:e:r']],
      ['sai', 'rec:e:r', []],
    ]);
  });

  it('o que mudou aqui depois do envio não é atribuído a quem propôs', () => {
    const hoje = plano([A, B, no('d', 'Meu')], [seta('e', 'a', 'b', [regra('r', ['1', '7'])])]);
    expect(resumo({ enviado: base, hoje, proposta: base })).toEqual([]);
    expect(resumo({ hoje, proposta: base })).toEqual(['muda rec:e:r', 'sai loc:d']);
  });

  it('marca divergência quando os dois lados mexeram no mesmo campo', () => {
    const proposta = comRegra(regra('r', ['1', '2']));
    expect(resumo({ enviado: base, hoje: comRegra(regra('r', ['1', '7'])), proposta })).toEqual(['muda rec:e:r !']);
    // Em campos diferentes, não há disputa.
    expect(resumo({ enviado: base, hoje: comRegra(regra('r', ['1'], { nome: 'Outro' })), proposta })).toEqual(['muda rec:e:r']);
    // Os dois fizeram a mesma mudança: não há o que decidir.
    expect(resumo({ enviado: base, hoje: proposta, proposta })).toEqual([]);
  });

  it('altera de um lado e retira do outro, nos dois sentidos', () => {
    const alterada = comRegra(regra('r', ['1', '2']));
    const semSeta = plano([A, B], []);
    expect(resumo({ enviado: base, hoje: semSeta, proposta: alterada })).toEqual(['muda rec:e:r !']);
    expect(resumo({ enviado: base, hoje: alterada, proposta: semSeta })).toEqual(['sai rec:e:r !']);
    expect(resumo({ enviado: base, hoje: semSeta, proposta: semSeta })).toEqual([]);
  });

  it('reconhece o que foi apagado e refeito igual', () => {
    const proposta = plano([A, no('b2', 'Analisar Réplica')], [seta('e2', 'a', 'b2', [regra('r', ['1'])])]);
    expect(resumo({ hoje: base, proposta })).toEqual([]);
    const numerada = comRegra(regra('r', ['1'], { eprocAtp: 34 }));
    const refeita = comRegra(regra('z', ['1', '2'], { eprocAtp: 34, nome: 'Regra r' }));
    expect(resumo({ hoje: numerada, proposta: refeita })).toEqual(['muda rec:e:r']);
  });

  it('com nomes repetidos não adivinha qual é qual', () => {
    const hoje = plano([no('a', 'X'), no('b', 'X')], []);
    expect(resumo({ hoje, proposta: plano([no('c', 'X')], []) })).toEqual(['entra loc:c', 'sai loc:a', 'sai loc:b']);
  });

  it('setor se compara pelo nome, porque o id muda de unidade para unidade', () => {
    const f = (id: string, label: string) => ({ flags: [{ id, code: 'S', label, cor: 1 as const }] });
    const hoje = plano([no('a', 'A', { flags: ['f1'] })], [], f('f1', 'Secretaria'));
    expect(resumo({ hoje, proposta: plano([no('a', 'A', { flags: ['f9'] })], [], f('f9', 'Secretaria')) })).toEqual([]);
    const outro = plano([no('a', 'A', { flags: ['f9'] })], [], f('f9', 'Gabinete'));
    expect(compararPlanos({ hoje, proposta: outro }).mudancas[0]?.campos).toEqual([{ campo: 'setores', divergente: false }]);
  });

  it('atalho vale pelo alvo, e renomear o localizador não mexe nas setas dele', () => {
    const hoje = plano([A, B, no('t', '', { atalhoPara: 'b' })], [seta('e', 'a', 't')]);
    const proposta = plano([A, no('b', 'Outro nome')], [seta('e', 'a', 'b')]);
    const r = compararPlanos({ hoje, proposta });
    expect(r.mudancas.map((m) => m.chave)).toEqual(['loc:b']);
    expect(r.fora).toEqual(['atalhos']);
  });

  it('regra pendurada no localizador também se compara', () => {
    const pend = (tira: string) =>
      plano([no('a', 'A', { regrasSemMover: [{ ...regra('p', ['1']), categoria: 'Regra de ATP', efeito: 'limpeza', tira }] })], []);
    const [m] = compararPlanos({ hoje: pend('X'), proposta: pend('Y') }).mudancas;
    expect(m?.campos.map((c) => c.campo)).toEqual(['tira']);
  });
});

describe('achar a cópia de origem', () => {
  const envio = (id: string, em: string, p: Plano): PlanoEnviado => ({ id, em, plano: p, planoId: 'x' });

  it('é a que menos difere da proposta, não a mais recente', () => {
    const v2 = plano([A, B, no('d', 'Meu'), no('f', 'Meu 2')], base.edges);
    const envios = [envio('v1', '2026-12-01', base), envio('v2', '2026-12-20', v2)];
    expect(envioDeOrigem(envios, comRegra(regra('r', ['1', '2'])))?.id).toBe('v1');
    expect(envioDeOrigem(envios, v2)?.id).toBe('v2');
    expect(envioDeOrigem([], base)).toBeUndefined();
  });

  it('planos sem nada em comum têm parentesco zero', () => {
    expect(parentesco(base, plano([no('z', 'Ag. Réplica')], []))).toBe(0);
    expect(parentesco(base, plano([A], []))).toBe(1);
  });
});
