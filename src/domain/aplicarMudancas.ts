import { ehAtalho } from './atalhos';
import { alinharProposta, type Mudanca } from './comparacao';
import type { Edge, Localizador, LocalizadorData, Plano, Position } from './plano';
import type { RegraSemMover } from './regrasSemMover';
import type { Subitem } from './subitems';

/* ============================================================================
 * LEVAR MUDANÇAS DE UMA PROPOSTA PARA O PLANO (decisoes.md#D-58)
 *
 * Puro: devolve outro plano. O mesmo cálculo desenha a comparação e o "Como
 * fica", para que a prévia não prometa uma coisa e o plano receba outra.
 * ========================================================================== */

/** Espaço que um localizador ocupa no quadro, com folga. */
const VAO = { x: 250, y: 110 } as const;

/** Desce até não cobrir ninguém: a posição da proposta foi escolhida noutro desenho. */
function posicaoLivre(nodes: readonly Localizador[], p: Position): Position {
  let y = p.y;
  while (nodes.some((n) => Math.abs(n.position.x - p.x) < VAO.x && Math.abs(n.position.y - y) < VAO.y)) y += VAO.y;
  return { x: p.x, y };
}

/** "Já criado" e o número são fatos do lugar de onde a proposta veio. */
function recursoNovo<T extends Subitem>(s: T): T {
  const { eprocAtp: _, alterar: _a, ...resto } = s;
  return { ...(resto as T), ja_criado: false };
}

function copiarCampo<T extends object>(alvo: T, fonte: T, campo: string): T {
  const saida = { ...alvo } as Record<string, unknown>;
  const v = (fonte as Record<string, unknown>)[campo];
  if (v === undefined) delete saida[campo];
  else saida[campo] = v;
  return saida as T;
}

const DO_RECURSO = new Set(['nome', 'descricao', 'efeito', 'destino', 'tira']);

/** Só os campos que a proposta mudou; o resto fica como está hoje. */
function mudarRecurso<T extends Subitem>(hoje: T, nova: T, campos: readonly string[]): T {
  if (campos.includes('categoria')) return { ...recursoNovo(nova), id: hoje.id };
  return campos.reduce<T>((r, campo) => {
    if (DO_RECURSO.has(campo)) return copiarCampo(r, nova, campo);
    if (r.categoria === 'Regra de ATP') {
      return { ...r, atp: copiarCampo(r.atp ?? { implantar: true }, nova.atp ?? { implantar: true }, campo) };
    }
    const nome = campo === 'tipoPref' ? 'tipo' : campo;
    return { ...r, pref: copiarCampo(r.pref ?? { implantar: true }, nova.pref ?? { implantar: true }, nome) };
  }, hoje);
}

/** Plano em montagem. Cada passo troca listas, nunca objetos do plano recebido. */
class Montagem {
  constructor(
    public plano: Plano,
    private readonly proposta: Plano,
  ) {}

  no(id: string) {
    return this.plano.nodes.find((n) => n.id === id);
  }

  seta(id: string) {
    return this.plano.edges.find((e) => e.id === id);
  }

  trocarNo(id: string, f: (d: LocalizadorData) => LocalizadorData) {
    this.plano = { ...this.plano, nodes: this.plano.nodes.map((n) => (n.id === id ? { ...n, data: f(n.data) } : n)) };
  }

  trocarSeta(id: string, f: (e: Edge) => Edge) {
    this.plano = { ...this.plano, edges: this.plano.edges.map((e) => (e.id === id ? f(e) : e)) };
  }

  /** Setores casam pelo nome; o que não existe aqui vem com a definição. */
  setores(ids: readonly string[]): string[] {
    return ids.flatMap((id) => {
      const def = this.proposta.flags.find((f) => f.id === id);
      if (!def) return [];
      const daqui = this.plano.flags.find((f) => f.label.trim() === def.label.trim());
      if (daqui) return [daqui.id];
      let novo = id;
      while (this.plano.flags.some((f) => f.id === novo)) novo = `${novo}-p`;
      this.plano = { ...this.plano, flags: [...this.plano.flags, { ...def, id: novo }] };
      return [novo];
    });
  }

  porLocalizador(id: string) {
    const novo = this.proposta.nodes.find((n) => n.id === id);
    if (!novo || this.no(id)) return;
    // As regras penduradas são mudanças à parte, aceitas uma a uma.
    const { regrasSemMover: _, alterar: _a, acoesPreferenciais: acoes, ...data } = novo.data;
    const no: Localizador = {
      id,
      position: posicaoLivre(this.plano.nodes, novo.position),
      data: {
        ...data,
        ja_criado: false,
        flags: this.setores(data.flags),
        ...(acoes ? { acoesPreferenciais: acoes.map((a) => ({ ...a, ja_criado: false })) } : {}),
      },
    };
    this.plano = { ...this.plano, nodes: [...this.plano.nodes, no] };
  }

  /** A ponta de uma seta pode ser localizador, atalho, entrada por evento ou moldura. */
  porPonta(id: string) {
    const { nodes, entradas = [], grupos = [] } = this.plano;
    if ([...nodes, ...entradas, ...grupos].some((x) => x.id === id)) return;
    const alvo = this.proposta.nodes.find((n) => n.id === id)?.data.atalhoPara;
    if (alvo) this.porLocalizador(alvo);
    this.porLocalizador(id);
    const entrada = this.proposta.entradas?.find((e) => e.id === id);
    if (entrada) this.plano = { ...this.plano, entradas: [...entradas, entrada] };
    const grupo = this.proposta.grupos?.find((g) => g.id === id);
    if (grupo) {
      const membros = grupo.membros.filter((m) => this.no(m));
      this.plano = { ...this.plano, grupos: [...grupos, { ...grupo, membros }] };
    }
  }

  porSeta(id: string, comRecursos: boolean) {
    const nova = this.proposta.edges.find((e) => e.id === id);
    if (!nova || this.seta(id)) return;
    this.porPonta(nova.source);
    this.porPonta(nova.target);
    const subitems = comRecursos ? nova.data.subitems.map(recursoNovo) : [];
    this.plano = { ...this.plano, edges: [...this.plano.edges, { ...nova, data: { ...nova.data, subitems } }] };
  }

  tirarSetas(sai: (e: Edge) => boolean) {
    this.plano = { ...this.plano, edges: this.plano.edges.filter((e) => !sai(e)) };
  }

  tirarLocalizador(id: string) {
    const atalhos = this.plano.nodes.filter((n) => n.data.atalhoPara === id).map((n) => n.id);
    const fora = new Set([id, ...atalhos]);
    this.tirarSetas((e) => fora.has(e.source) || fora.has(e.target));
    this.plano = { ...this.plano, nodes: this.plano.nodes.filter((n) => !fora.has(n.id)) };
    if (this.plano.grupos) {
      const grupos = this.plano.grupos.map((g) => ({ ...g, membros: g.membros.filter((m) => !fora.has(m)) }));
      this.plano = { ...this.plano, grupos };
    }
  }
}

function aplicarLocalizador(m: Montagem, mud: Mudanca, proposta: Plano) {
  const id = (mud.proposta ?? mud.enviado)?.nos[0] ?? '';
  if (mud.sentido === 'sai') return m.tirarLocalizador(id);
  const novo = proposta.nodes.find((n) => n.id === id);
  const hoje = m.no(id);
  if (!novo || ehAtalho(novo)) return;
  if (!hoje) return m.porLocalizador(id);
  const campos = mud.campos.length
    ? mud.campos.map((c) => c.campo)
    : ['nome', 'setores', 'descricao', 'observacao', 'acoesPreferenciais'];
  const flags = campos.includes('setores') ? m.setores(novo.data.flags) : hoje.data.flags;
  m.trocarNo(id, (d) =>
    campos.reduce<LocalizadorData>(
      (r, c) => {
        if (c === 'setores') return r;
        // Outro nome é outro localizador no Eproc: deixa de ser o padrão de lá.
        if (c === 'nome') return copiarCampo(copiarCampo(r, novo.data, 'nome'), novo.data, 'sistema');
        if (c === 'acoesPreferenciais') {
          // A que já estava aqui mantém o "já criado" daqui.
          const acoes = (novo.data.acoesPreferenciais ?? []).map(
            (a) => hoje.data.acoesPreferenciais?.find((x) => x.nome.trim() === a.nome.trim()) ?? { ...a, ja_criado: false },
          );
          const { acoesPreferenciais: _, ...resto } = r;
          return acoes.length ? { ...resto, acoesPreferenciais: acoes } : resto;
        }
        return copiarCampo(r, novo.data, c);
      },
      { ...d, flags },
    ),
  );
}

function aplicarTransicao(m: Montagem, mud: Mudanca, proposta: Plano) {
  const id = (mud.proposta ?? mud.enviado)?.aresta ?? '';
  if (mud.sentido === 'sai') return m.tirarSetas((e) => e.id === id);
  const nova = proposta.edges.find((e) => e.id === id);
  if (!nova) return;
  // Retirada daqui depois do envio: volta com as regras que tinha.
  if (!m.seta(id)) return m.porSeta(id, mud.sentido === 'muda');
  for (const { campo } of mud.campos) {
    if (campo === 'de' || campo === 'para') {
      const lado = campo === 'de' ? 'source' : 'target';
      m.porPonta(nova[lado]);
      m.trocarSeta(id, (e) => {
        const { dobra: _, ...data } = e.data;
        return { ...e, [lado]: nova[lado], [`${lado}Handle`]: nova[`${lado}Handle`] ?? null, data };
      });
    } else {
      m.trocarSeta(id, (e) => ({ ...e, data: copiarCampo(e.data, nova.data, campo) }));
    }
  }
}

function juntarRecurso<T extends Subitem>(lista: readonly T[], nova: T, mud: Mudanca): T[] {
  if (!lista.some((s) => s.id === nova.id)) return [...lista, recursoNovo(nova)];
  const campos = mud.campos.map((c) => c.campo);
  return lista.map((s) =>
    s.id !== nova.id ? s : campos.length ? mudarRecurso(s, nova, campos) : { ...recursoNovo(nova), ja_criado: s.ja_criado },
  );
}

function aplicarRecurso(m: Montagem, mud: Mudanca, proposta: Plano) {
  const peca = mud.proposta ?? mud.hoje ?? mud.enviado;
  const recurso = peca?.recurso;
  if (!peca || !recurso) return;
  const { aresta } = peca;
  if (aresta === undefined) {
    const id = peca.nos[0] ?? '';
    if (mud.sentido !== 'sai') m.porLocalizador(id);
    m.trocarNo(id, (d) => {
      const antes = d.regrasSemMover ?? [];
      const regras =
        mud.sentido === 'sai'
          ? antes.filter((r) => r.id !== recurso.id)
          : juntarRecurso(antes, recurso as RegraSemMover, mud);
      const { regrasSemMover: _, ...resto } = d;
      return regras.length ? { ...resto, regrasSemMover: regras } : resto;
    });
    return;
  }
  if (mud.sentido === 'sai') {
    m.trocarSeta(aresta, (e) => ({
      ...e,
      data: { ...e.data, subitems: e.data.subitems.filter((s) => s.id !== recurso.id) },
    }));
    // A proposta retirou a seta inteira: sem mais nada nela, ela sai também.
    if (!proposta.edges.some((e) => e.id === aresta)) {
      m.tirarSetas((e) => e.id === aresta && e.data.subitems.length === 0);
    }
    return;
  }
  m.porSeta(aresta, false);
  m.trocarSeta(aresta, (e) => ({ ...e, data: { ...e.data, subitems: juntarRecurso(e.data.subitems, recurso, mud) } }));
}

/** O plano de hoje com as mudanças dadas, e só elas. */
export function aplicarMudancas(
  lados: { enviado?: Plano | undefined; hoje: Plano; proposta: Plano },
  mudancas: readonly Mudanca[],
): Plano {
  const proposta = alinharProposta(lados.enviado ?? lados.hoje, lados.proposta);
  const m = new Montagem(lados.hoje, proposta);
  // Primeiro o que serve de apoio, por último as retiradas: o localizador sai
  // depois das setas dele.
  const ordem = (x: Mudanca) => {
    const tipo = x.tipo === 'localizador' ? 0 : x.tipo === 'transicao' ? 1 : 2;
    return x.sentido === 'sai' ? 5 - tipo : tipo;
  };
  for (const mud of [...mudancas].sort((a, b) => ordem(a) - ordem(b))) {
    if (mud.tipo === 'localizador') aplicarLocalizador(m, mud, proposta);
    else if (mud.tipo === 'transicao') aplicarTransicao(m, mud, proposta);
    else aplicarRecurso(m, mud, proposta);
  }
  return m.plano;
}
