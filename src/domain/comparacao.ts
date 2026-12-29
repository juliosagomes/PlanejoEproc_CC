import { ehAtalho, noEfetivo, nomeEfetivo, rotuloOutroPlano } from './atalhos';
import type { Edge, Localizador, Plano } from './plano';
import { nomeEntrada } from './quadro';
import type { RegraSemMover } from './regrasSemMover';
import type { Subitem } from './subitems';

/* ============================================================================
 * COMPARAR UMA PROPOSTA COM O PLANO (decisoes.md#D-57)
 *
 * Três lados: o que foi **enviado**, o plano de **hoje** e a **proposta** que
 * voltou. Mudança é o que a proposta tem de diferente do enviado; sem ele, a
 * edição feita aqui depois do envio pareceria desfeita por quem propôs.
 *
 * Cada plano vira uma lista de peças (localizador, transição, recurso), e peça
 * se compara com peça pelo id, que o arquivo preserva.
 *
 * O que não é proposta de fluxo fica fora: posição no desenho, "já criado" e o
 * número da regra, que são fatos de cada lugar.
 * ========================================================================== */

export type TipoPeca = 'localizador' | 'transicao' | 'atp' | 'preferencia' | 'recurso';

export interface Peca {
  chave: string;
  tipo: TipoPeca;
  nome: string;
  /** Pontas da seta. Na regra pendurada, só a origem. */
  origem: string;
  destino: string;
  /** Localizadores deste plano em que a peça se apoia. */
  nos: string[];
  /** Seta que contém o recurso; ela mesma, na transição. */
  aresta?: string;
  recurso?: Subitem | RegraSemMover;
  valores: Record<string, unknown>;
}

export interface CampoMudado {
  campo: string;
  /** O campo também mudou aqui depois do envio, e para outra coisa. */
  divergente: boolean;
}

export interface Mudanca {
  chave: string;
  tipo: TipoPeca;
  sentido: 'entra' | 'muda' | 'sai';
  enviado?: Peca;
  hoje?: Peca;
  proposta?: Peca;
  /** Vazio quando a peça entra ou sai inteira. */
  campos: CampoMudado[];
  /** Mexida aqui depois do envio de um jeito que bate de frente com a proposta. */
  divergente: boolean;
  /** Chaves de outras mudanças sem as quais esta não se sustenta. */
  depende: string[];
  /** Peças de hoje que a proposta não conhecia e que esta retirada levaria junto. */
  leva?: Peca[];
}

/** O que mudou no desenho e não entra na lista. */
export type ForaDaLista = 'nome do plano' | 'notas' | 'molduras' | 'entradas por evento' | 'atalhos';

export interface Comparacao {
  mudancas: Mudanca[];
  fora: ForaDaLista[];
}

/* ---------- valores comparáveis ---------- */

/**
 * Forma canônica: sem vazios, com chaves em ordem e listas de códigos
 * ordenadas. Marcar os mesmos eventos noutra ordem não é mudança; trocar a ordem
 * das ações programadas (objetos) é.
 */
function canonico(v: unknown): unknown {
  if (typeof v === 'string') return v.trim() || undefined;
  if (Array.isArray(v)) {
    const l = v.map(canonico).filter((x) => x !== undefined);
    if (l.length === 0) return undefined;
    return l.every((x) => typeof x === 'string') ? [...l].sort() : l;
  }
  if (v !== null && typeof v === 'object') {
    const pares = Object.entries(v)
      .filter(([k]) => k !== 'id')
      .map(([k, x]) => [k, canonico(x)] as const)
      .filter(([, x]) => x !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : 1));
    return pares.length ? Object.fromEntries(pares) : undefined;
  }
  return v === null || v === false ? undefined : v;
}

export const mesmoValor = (a: unknown, b: unknown) => JSON.stringify(canonico(a)) === JSON.stringify(canonico(b));

export function camposDiferentes(a: Peca, b: Peca): string[] {
  const nomes = new Set([...Object.keys(a.valores), ...Object.keys(b.valores)]);
  return [...nomes].filter((c) => !mesmoValor(a.valores[c], b.valores[c]));
}

/* ---------- peças ---------- */

const chaveNo = (id: string) => `loc:${id}`;

function pecaLocalizador(plano: Plano, n: Localizador): Peca {
  // Setor por nome: o id muda quando o arquivo é aberto noutra unidade.
  const setores = n.data.flags.flatMap((id) => plano.flags.find((f) => f.id === id)?.label ?? []);
  return {
    chave: chaveNo(n.id),
    tipo: 'localizador',
    nome: n.data.nome,
    origem: '',
    destino: '',
    nos: [n.id],
    valores: {
      nome: n.data.nome,
      setores,
      descricao: n.data.descricao,
      observacao: n.data.observacao,
      acoesPreferenciais: (n.data.acoesPreferenciais ?? []).map((a) => a.nome),
    },
  };
}

function valoresRecurso(s: Subitem | RegraSemMover): Record<string, unknown> {
  const base = { nome: s.nome, categoria: s.categoria, descricao: s.descricao };
  if (s.categoria === 'Regra de ATP') {
    const { implantar: _, ...atp } = s.atp ?? { implantar: false };
    const sem = 'efeito' in s ? { efeito: s.efeito, destino: s.destino, tira: s.tira } : {};
    return { ...base, ...atp, ...sem };
  }
  if (s.categoria === 'Preferência') {
    const { implantar: _, tipo, ...pref } = s.pref ?? { implantar: false };
    return { ...base, ...pref, tipoPref: tipo };
  }
  return base;
}

const tipoRecurso = (s: Subitem): TipoPeca =>
  s.categoria === 'Regra de ATP' ? 'atp' : s.categoria === 'Preferência' ? 'preferencia' : 'recurso';

/** Uma ponta de seta: como se compara, como se lê e o localizador daqui, se houver. */
function ponta(plano: Plano, id: string): { ref: string; nome: string; no?: string } {
  const entrada = plano.entradas?.find((e) => e.id === id);
  if (entrada) return { ref: `entrada:${id}`, nome: nomeEntrada(entrada.rotulo) };
  const fora = plano.nodes.find((n) => n.id === id)?.data.atalhoOutroPlano;
  // Pelos nomes: os ids do outro plano mudam quando ele troca de lugar.
  if (fora) return { ref: `fora:${fora.planoNome.trim()}|${fora.nome.trim()}`, nome: rotuloOutroPlano(fora) };
  const alvo = noEfetivo(plano.nodes, id);
  return alvo
    ? { ref: alvo.id, nome: nomeEfetivo(plano.nodes, id), no: alvo.id }
    : { ref: `orfao:${id}`, nome: '' };
}

function pecasDaAresta(plano: Plano, e: Edge): Peca[] {
  const de = ponta(plano, e.source);
  const para = ponta(plano, e.target);
  const comum = {
    origem: de.nome,
    destino: para.nome,
    nos: [de.no, para.no].filter((x): x is string => x !== undefined),
    aresta: e.id,
  };
  return [
    {
      ...comum,
      chave: `seta:${e.id}`,
      tipo: 'transicao',
      nome: e.data.resumo,
      valores: { kind: e.data.kind, de: de.ref, para: para.ref, resumo: e.data.resumo, observacao: e.data.observacao },
    },
    ...e.data.subitems.map(
      (s): Peca => ({
        ...comum,
        chave: `rec:${e.id}:${s.id}`,
        tipo: tipoRecurso(s),
        nome: s.nome,
        recurso: s,
        valores: valoresRecurso(s),
      }),
    ),
  ];
}

/** Tudo o que se compara num plano. Atalho não é peça: vale o alvo dele. */
export function pecasDoPlano(plano: Plano): Map<string, Peca> {
  const pecas = plano.nodes.flatMap((n): Peca[] =>
    ehAtalho(n)
      ? []
      : [
          pecaLocalizador(plano, n),
          ...(n.data.regrasSemMover ?? []).map(
            (r): Peca => ({
              chave: `pend:${n.id}:${r.id}`,
              tipo: 'atp',
              nome: r.nome,
              origem: n.data.nome,
              destino: '',
              nos: [n.id],
              recurso: r,
              valores: valoresRecurso(r),
            }),
          ),
        ],
  );
  pecas.push(...plano.edges.flatMap((e) => pecasDaAresta(plano, e)));
  return new Map(pecas.map((p) => [p.chave, p]));
}

/* ---------- reconhecer o que foi apagado e refeito ---------- */

/** Pares únicos dos dois lados: com duas opções, adivinhar seria pior que mostrar "sai" e "entra". */
function parearUnicos<T>(antes: T[], depois: T[], chave: (x: T) => string): [T, T][] {
  const contar = (l: T[]) => {
    const m = new Map<string, T[]>();
    for (const x of l) if (chave(x)) m.set(chave(x), [...(m.get(chave(x)) ?? []), x]);
    return m;
  };
  const b = contar(depois);
  return [...contar(antes)].flatMap(([k, a]): [T, T][] => {
    const d = b.get(k);
    return a.length === 1 && d?.length === 1 && a[0] && d[0] ? [[a[0], d[0]]] : [];
  });
}

/** Id de regra só é único dentro da seta. */
export const idDaRegra = (arestaId: string, regraId: string) => `${arestaId}:${regraId}`;

/**
 * Devolve a proposta com os ids da base onde a peça é a mesma, refeita:
 * localizador de nome igual, seta entre as mesmas pontas, e regra de mesmo número
 * no Eproc ou, sem número, de mesmo nome na mesma seta.
 *
 * `fixos` são ids da proposta que já têm dono e não podem ser trocados.
 */
export function alinharProposta(base: Plano, proposta: Plano, fixos: ReadonlySet<string> = new Set()): Plano {
  const semPar = <T extends { id: string }>(l: readonly T[], outros: readonly { id: string }[]) =>
    l.filter((x) => !outros.some((o) => o.id === x.id));
  const livres = <T extends { id: string }>(l: T[]) => l.filter((x) => !fixos.has(x.id));
  const nome = (n: Localizador) => (ehAtalho(n) ? '' : n.data.nome.trim());
  const nos = new Map(
    parearUnicos(semPar(base.nodes, proposta.nodes), livres(semPar(proposta.nodes, base.nodes)), nome).map(
      ([a, d]) => [d.id, a.id],
    ),
  );
  const no = (id: string) => nos.get(id) ?? id;
  const nodes = proposta.nodes.map((n) => ({
    ...n,
    id: no(n.id),
    data: n.data.atalhoPara ? { ...n.data, atalhoPara: no(n.data.atalhoPara) } : n.data,
  }));
  const edges = proposta.edges.map((e) => ({ ...e, source: no(e.source), target: no(e.target) }));

  const pontas = (e: Edge) => `${e.source}>${e.target}`;
  const setas = new Map(
    parearUnicos(semPar(base.edges, edges), livres(semPar(edges, base.edges)), pontas).map(([a, d]) => [d.id, a]),
  );
  return {
    ...proposta,
    nodes,
    edges: edges.map((e) => {
      const antes = setas.get(e.id) ?? base.edges.find((x) => x.id === e.id);
      if (!antes) return e;
      const regras = new Map<string, string>();
      const parear = (chave: (s: Subitem) => string) => {
        const pareadas = new Set([...regras.keys(), ...regras.values()]);
        const daBase = semPar(antes.data.subitems, e.data.subitems).filter((s) => !pareadas.has(s.id));
        const daqui = semPar(e.data.subitems, antes.data.subitems).filter(
          (s) => !pareadas.has(s.id) && !fixos.has(idDaRegra(e.id, s.id)),
        );
        for (const [a, d] of parearUnicos(daBase, daqui, chave)) regras.set(d.id, a.id);
      };
      parear((s) => (s.eprocAtp === undefined ? '' : String(s.eprocAtp)));
      parear((s) => (s.nome.trim() ? `${s.categoria}:${s.nome.trim()}` : ''));
      const subitems = e.data.subitems.map((s) => ({ ...s, id: regras.get(s.id) ?? s.id }));
      return { ...e, id: antes.id, data: { ...e.data, subitems } };
    }),
  };
}

/* ---------- comparar ---------- */

/** O que não sobrevive sem a peça: as setas e regras do localizador, os recursos da seta. */
function pecasLevadas(peca: Peca, agora: ReadonlyMap<string, Peca>): Peca[] {
  const id = peca.nos[0] ?? '';
  const outras = [...agora.values()].filter((p) => p.chave !== peca.chave);
  if (peca.tipo === 'transicao') return outras.filter((p) => p.tipo !== 'transicao' && p.aresta === peca.aresta);
  if (peca.tipo !== 'localizador') return [];
  const usam = outras.filter((p) => p.tipo !== 'localizador' && p.nos.includes(id));
  // A seta com recursos já se lê pelos recursos.
  return usam.filter((p) => p.tipo !== 'transicao' || !usam.some((x) => x !== p && x.aresta === p.aresta));
}

/** Seta que entra ou sai com recursos aparece pelos recursos, e não duas vezes. */
function semSetaRepetida(mudancas: Mudanca[]): Mudanca[] {
  const comRecurso = new Set(
    mudancas.filter((m) => m.sentido !== 'muda' && m.tipo !== 'transicao').map((m) => `${m.sentido}:${(m.proposta ?? m.enviado)?.aresta}`),
  );
  return mudancas.filter(
    (m) => m.tipo !== 'transicao' || m.sentido === 'muda' || !comRecurso.has(`${m.sentido}:${(m.proposta ?? m.enviado)?.aresta}`),
  );
}

function ligarDependencias(mudancas: Mudanca[]): Mudanca[] {
  const de = (sentido: Mudanca['sentido']) => mudancas.filter((m) => m.sentido === sentido);
  const novos = new Set(de('entra').filter((m) => m.tipo === 'localizador').map((m) => m.chave));
  return mudancas.map((m) => {
    if (m.tipo === 'localizador') {
      if (m.sentido !== 'sai') return m;
      const id = m.enviado?.nos[0] ?? '';
      const usam = de('sai').filter((x) => x.tipo !== 'localizador' && x.enviado?.nos.includes(id));
      // Seta que a proposta religou a outro localizador precisa ser religada antes.
      const religadas = de('muda').filter(
        (x) => x.tipo === 'transicao' && x.enviado?.nos.includes(id) && !x.proposta?.nos.includes(id),
      );
      return { ...m, depende: [...usam, ...religadas].map((x) => x.chave) };
    }
    if (m.sentido === 'sai') return m;
    return { ...m, depende: [...new Set(m.proposta?.nos.map(chaveNo) ?? [])].filter((c) => novos.has(c)) };
  });
}

function foraDaLista(base: Plano, proposta: Plano): ForaDaLista[] {
  const difere = (f: (p: Plano) => unknown) => !mesmoValor(f(base), f(proposta));
  const out: ForaDaLista[] = [];
  if (difere((p) => p.planoNome)) out.push('nome do plano');
  if (difere((p) => (p.notas ?? []).map((n) => n.texto))) out.push('notas');
  if (difere((p) => (p.grupos ?? []).map((g) => g.rotulo))) out.push('molduras');
  if (difere((p) => (p.entradas ?? []).map((e) => e.rotulo))) out.push('entradas por evento');
  if (difere((p) => p.nodes.filter(ehAtalho).map((n) => ponta(p, n.id).ref))) out.push('atalhos');
  return out;
}

/**
 * O que a proposta muda. Sem `enviado`, compara com o plano de hoje, e nada
 * diverge: não há como saber quem mudou o quê.
 */
export function compararPlanos(lados: { enviado?: Plano | undefined; hoje: Plano; proposta: Plano }): Comparacao {
  const base = lados.enviado ?? lados.hoje;
  const alinhada = alinharProposta(base, lados.proposta);
  const antes = pecasDoPlano(base);
  const agora = pecasDoPlano(lados.hoje);
  const depois = pecasDoPlano(alinhada);
  const mudancas: Mudanca[] = [];

  for (const [chave, p] of depois) {
    const enviado = antes.get(chave);
    const hoje = agora.get(chave);
    const lado = { chave, tipo: p.tipo, proposta: p, depende: [], ...(hoje ? { hoje } : {}) };
    if (!enviado) {
      // Já está aqui: a proposta foi trazida antes.
      if (hoje && camposDiferentes(hoje, p).length === 0) continue;
      // Também diverge o que se apoia num localizador retirado daqui depois do envio.
      const semApoio = p.nos.some((id) => antes.has(chaveNo(id)) && !agora.has(chaveNo(id)));
      mudancas.push({ ...lado, sentido: 'entra', campos: [], divergente: hoje !== undefined || semApoio });
      continue;
    }
    const campos = camposDiferentes(enviado, p)
      .filter((c) => !hoje || !mesmoValor(hoje.valores[c], p.valores[c]))
      .map((campo) => ({ campo, divergente: !!hoje && !mesmoValor(hoje.valores[campo], enviado.valores[campo]) }));
    if (campos.length === 0) continue;
    // Sem `hoje`, a peça foi retirada daqui depois do envio.
    mudancas.push({ ...lado, enviado, sentido: 'muda', campos, divergente: !hoje || campos.some((c) => c.divergente) });
  }
  for (const [chave, enviado] of antes) {
    const hoje = agora.get(chave);
    if (depois.has(chave) || !hoje) continue;
    const leva = pecasLevadas(hoje, agora).filter((p) => {
      const era = antes.get(p.chave);
      return !era || (enviado.tipo === 'localizador' && !era.nos.includes(enviado.nos[0] ?? ''));
    });
    const divergente = leva.length > 0 || camposDiferentes(enviado, hoje).length > 0;
    mudancas.push({
      chave,
      tipo: enviado.tipo,
      sentido: 'sai',
      enviado,
      hoje,
      campos: [],
      divergente,
      depende: [],
      ...(leva.length ? { leva } : {}),
    });
  }
  return { mudancas: ligarDependencias(semSetaRepetida(mudancas)), fora: foraDaLista(base, alinhada) };
}

/* ---------- achar o que comparar ---------- */

/** De 0 a 1: quanto dois planos têm em comum, pelos ids das peças. */
export function parentesco(a: Plano, b: Plano): number {
  const ids = (p: Plano) => new Set([...p.nodes.map((n) => n.id), ...p.edges.map((e) => e.id)]);
  const x = ids(a);
  const y = ids(b);
  const comuns = [...x].filter((id) => y.has(id)).length;
  return comuns / Math.max(1, Math.min(x.size, y.size));
}

export interface PlanoEnviado {
  id: string;
  planoId: string;
  /** ISO 8601. */
  em: string;
  plano: Plano;
}

/**
 * De qual cópia a proposta partiu: a que menos difere dela. Quem propõe mexe em
 * poucas coisas; uma cópia mais nova somaria a elas o que mudou aqui no
 * intervalo. No empate, a mais recente.
 */
export function envioDeOrigem(envios: readonly PlanoEnviado[], proposta: Plano): PlanoEnviado | undefined {
  return envios
    .map((e) => ({ e, n: compararPlanos({ hoje: e.plano, proposta }).mudancas.length }))
    .sort((a, b) => a.n - b.n || b.e.em.localeCompare(a.e.em))[0]?.e;
}
