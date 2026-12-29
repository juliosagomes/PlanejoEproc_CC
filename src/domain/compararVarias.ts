import { aplicarMudancas } from './aplicarMudancas';
import {
  alinharProposta,
  camposDiferentes,
  compararPlanos,
  idDaRegra,
  mesmoValor,
  type ForaDaLista,
  type Mudanca,
} from './comparacao';
import type { Edge, Localizador, Plano } from './plano';

/* ============================================================================
 * VÁRIAS PROPOSTAS PARA O MESMO PLANO (decisoes.md#D-60)
 *
 * Cada proposta se compara sozinha, contra a cópia de que partiu. Aqui as
 * mudanças se juntam por peça: quem propôs o mesmo vira uma versão só, e o que
 * sobra diferente é o que alguém precisa escolher.
 * ========================================================================== */

export interface PropostaRecebida {
  id: string;
  plano: Plano;
  /** Cópia de que ela partiu; sem ela, compara-se com o plano de hoje. */
  enviado?: Plano | undefined;
}

export interface Versao {
  /** O da primeira proposta que a trouxe. */
  id: string;
  propostas: string[];
  m: Mudanca;
}

export interface ItemComparado extends Mudanca {
  versoes: Versao[];
  /** Todas as versões mudam a peça que existe hoje: dá para escolher campo a campo. */
  porCampo: boolean;
}

/** Em `Aceite.campos`: o campo fica como está, ou recebe a soma das versões. */
export const MANTER = 'manter';
export const JUNTAR = 'juntar';

/** O que se aceitou de um item: uma versão inteira, ou a origem de cada campo. */
export type Aceite = { versao: string } | { campos: Record<string, string> };

export interface VariasComparadas {
  itens: ItemComparado[];
  /** As mesmas propostas, com os ids que os itens usam. */
  propostas: PropostaRecebida[];
  fora: ForaDaLista[];
}

/* ---------- a mesma peça nova em duas propostas ---------- */

/**
 * Duas pessoas criam "Verificar Paralisados", cada uma com o seu id. Sem isto,
 * aceitar as duas poria dois localizadores iguais no plano. Só o que é novo se
 * reconhece: o que já existia tem dono.
 */
function reconhecerNovas(recebidas: readonly PropostaRecebida[], hoje: Plano): PropostaRecebida[] {
  const novosNos: Localizador[] = [];
  const novasSetas = new Map<string, Edge>();
  return recebidas.map((r) => {
    const base = r.enviado ?? hoje;
    const daBase = alinharProposta(base, r.plano);
    const idsBase = new Set([
      ...base.nodes.map((n) => n.id),
      ...base.edges.map((e) => e.id),
      ...base.edges.flatMap((e) => e.data.subitems.map((s) => idDaRegra(e.id, s.id))),
    ]);
    const acumulado: Plano = { ...daBase, nodes: novosNos, edges: [...novasSetas.values()] };
    const plano = alinharProposta(acumulado, daBase, idsBase);

    for (const n of plano.nodes) {
      if (!idsBase.has(n.id) && !novosNos.some((x) => x.id === n.id)) novosNos.push(n);
    }
    for (const e of plano.edges) {
      const regras = e.data.subitems.filter((s) => !idsBase.has(idDaRegra(e.id, s.id)));
      if (idsBase.has(e.id) && regras.length === 0) continue;
      const antes = novasSetas.get(e.id)?.data.subitems ?? [];
      const juntas = [...antes, ...regras.filter((s) => !antes.some((x) => x.id === s.id))];
      novasSetas.set(e.id, { ...e, data: { ...e.data, subitems: juntas } });
    }
    return { ...r, plano };
  });
}

/* ---------- juntar por peça ---------- */

function mesmaVersao(a: Mudanca, b: Mudanca): boolean {
  if (a.sentido !== b.sentido) return false;
  if (!a.proposta || !b.proposta) return a.proposta === b.proposta;
  if (a.sentido === 'entra') return camposDiferentes(a.proposta, b.proposta).length === 0;
  const campos = new Set([...a.campos, ...b.campos].map((c) => c.campo));
  if (campos.size !== a.campos.length || campos.size !== b.campos.length) return false;
  const [x, y] = [a.proposta, b.proposta];
  return [...campos].every((c) => mesmoValor(x.valores[c], y.valores[c]));
}

function montarItem(versoes: Versao[]): ItemComparado | null {
  const primeira = versoes[0]?.m;
  if (!primeira) return null;
  if (versoes.length === 1) return { ...primeira, versoes, porCampo: false };
  const ms = versoes.map((v) => v.m);
  const iguais = ms.every((m) => m.sentido === primeira.sentido);
  const porCampo = ms.every((m) => m.sentido === 'muda' && m.hoje !== undefined);
  const nomes = porCampo ? [...new Set(ms.flatMap((m) => m.campos.map((c) => c.campo)))] : camposDasInteiras(ms);
  return {
    ...primeira,
    sentido: iguais ? primeira.sentido : 'muda',
    campos: nomes.map((campo) => ({
      campo,
      divergente: ms.some((m) => m.campos.some((c) => c.campo === campo && c.divergente)),
    })),
    divergente: ms.some((m) => m.divergente),
    depende: [...new Set(ms.flatMap((m) => m.depende))],
    versoes,
    porCampo,
  };
}

/** Nas versões inteiras, o que as distingue: é o que se precisa ver para escolher. */
function camposDasInteiras(ms: readonly Mudanca[]): string[] {
  const pecas = ms.flatMap((m) => m.proposta ?? []);
  const base = ms[0]?.hoje;
  const contra = base ? [base, ...pecas] : pecas;
  return [...new Set(contra.flatMap((a) => pecas.flatMap((b) => camposDiferentes(a, b))))];
}

/**
 * `resolvida` tira o que já foi aplicado: a versão preterida continua diferente do
 * plano e voltaria à lista como novidade.
 */
export function compararVarias(
  hoje: Plano,
  recebidas: readonly PropostaRecebida[],
  resolvida: (chave: string, propostaId: string) => boolean = () => false,
): VariasComparadas {
  const propostas = reconhecerNovas(recebidas, hoje);
  const porChave = new Map<string, Versao[]>();
  const fora = new Set<ForaDaLista>();
  for (const p of propostas) {
    const c = compararPlanos({ enviado: p.enviado, hoje, proposta: p.plano });
    c.fora.forEach((f) => fora.add(f));
    for (const m of c.mudancas) {
      if (resolvida(m.chave, p.id)) continue;
      const versoes = porChave.get(m.chave) ?? [];
      const igual = versoes.find((v) => mesmaVersao(v.m, m));
      if (igual) igual.propostas.push(p.id);
      else versoes.push({ id: p.id, propostas: [p.id], m });
      porChave.set(m.chave, versoes);
    }
  }
  return { itens: [...porChave.values()].flatMap((v) => montarItem(v) ?? []), propostas, fora: [...fora] };
}

/* ---------- somar o que as versões acrescentam ---------- */

const FALHA = Symbol('não dá para juntar');

function somar(base: unknown, valores: readonly unknown[]): unknown {
  const mudaram = valores.filter((v) => !mesmoValor(v, base));
  const distintos = mudaram.filter((v, i) => mudaram.findIndex((x) => mesmoValor(x, v)) === i);
  if (distintos.length === 0) return base;
  if (distintos.length === 1) return distintos[0];
  const lista = (v: unknown): v is unknown[] => Array.isArray(v);
  const objeto = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !lista(v);
  if (distintos.every(lista) && (base === undefined || lista(base))) {
    const antes = base ?? [];
    const tem = (l: readonly unknown[], x: unknown) => l.some((y) => mesmoValor(x, y));
    // Alguém tirou um item: somar o traria de volta calado.
    if (distintos.some((l) => antes.some((x) => !tem(l, x)))) return FALHA;
    return distintos.flat().reduce<unknown[]>((l, x) => (tem(l, x) ? l : [...l, x]), [...antes]);
  }
  if (distintos.every(objeto) && (base === undefined || objeto(base))) {
    const chaves = new Set(distintos.flatMap((o) => Object.keys(o)));
    const pares = [...chaves].map((k) => [k, somar(base?.[k], distintos.map((o) => o[k]))] as const);
    return pares.some(([, v]) => v === FALHA) ? FALHA : Object.fromEntries(pares.filter(([, v]) => v !== undefined));
  }
  return FALHA;
}

const CAMPOS_QUE_SOMAM = new Set(['trigger', 'filtros', 'acoes', 'outrasOrigens', 'outrosDestinos']);

/** O campo com o que todas as versões acrescentaram, ou `undefined` quando elas se contradizem. */
export function valorSomado(item: ItemComparado, campo: string): unknown {
  if (!item.porCampo || item.tipo !== 'atp' || !CAMPOS_QUE_SOMAM.has(campo)) return undefined;
  const valores = item.versoes.flatMap((v) =>
    v.m.campos.some((c) => c.campo === campo) ? [v.m.proposta?.valores[campo]] : [],
  );
  if (valores.length < 2) return undefined;
  const r = somar(item.hoje?.valores[campo], valores);
  return r === FALHA || valores.some((v) => mesmoValor(v, r)) ? undefined : r;
}

function comValor(m: Mudanca, campo: string, valor: unknown): Mudanca {
  const recurso = m.proposta?.recurso;
  if (!m.proposta || !recurso) return m;
  const atp = { implantar: true, ...recurso.atp, [campo]: valor };
  return { ...m, campos: [{ campo, divergente: false }], proposta: { ...m.proposta, recurso: { ...recurso, atp } } };
}

/* ---------- aplicar o que foi aceito ---------- */

/** As versões de que um aceite tira alguma coisa. */
export function versoesUsadas(item: ItemComparado, aceite: Aceite): Versao[] {
  if ('versao' in aceite) return item.versoes.filter((v) => v.id === aceite.versao);
  return item.versoes.filter((v) =>
    Object.entries(aceite.campos).some(
      ([campo, de]) => de === v.id || (de === JUNTAR && v.m.campos.some((c) => c.campo === campo)),
    ),
  );
}

/** A parte da mudança que vem desta proposta. `null` quando nada vem dela. */
function parteDaProposta(item: ItemComparado, aceite: Aceite, propostaId: string): Mudanca | null {
  const v = item.versoes.find((x) => x.id === propostaId);
  if (!v) return null;
  if ('versao' in aceite) return aceite.versao === v.id ? v.m : null;
  const campos = v.m.campos.filter((c) => aceite.campos[c.campo] === v.id);
  return campos.length ? { ...v.m, campos } : null;
}

export function aplicarAceites(
  hoje: Plano,
  { itens, propostas }: Pick<VariasComparadas, 'itens' | 'propostas'>,
  aceites: ReadonlyMap<string, Aceite>,
): Plano {
  let plano = hoje;
  const aceitos = itens.flatMap((item) => {
    const aceite = aceites.get(item.chave);
    return aceite ? [{ item, aceite }] : [];
  });
  // As retiradas por último, de todas as propostas: uma não pode levar o que
  // outra ainda vai mudar.
  for (const saem of [false, true]) {
    for (const p of propostas) {
      const partes = aceitos.flatMap(({ item, aceite }) => {
        const m = parteDaProposta(item, aceite, p.id);
        return m && (m.sentido === 'sai') === saem ? [m] : [];
      });
      if (partes.length) plano = aplicarMudancas({ enviado: p.enviado, hoje: plano, proposta: p.plano }, partes);
    }
    if (saem) break;
    for (const { item, aceite } of aceitos) {
      if (!('campos' in aceite)) continue;
      for (const [campo, de] of Object.entries(aceite.campos)) {
        const v = de === JUNTAR ? item.versoes[0] : undefined;
        const p = propostas.find((x) => x.id === v?.id);
        const valor = v && valorSomado(item, campo);
        if (!p || !v || valor === undefined) continue;
        plano = aplicarMudancas({ enviado: p.enviado, hoje: plano, proposta: p.plano }, [comValor(v.m, campo, valor)]);
      }
    }
  }
  return plano;
}
