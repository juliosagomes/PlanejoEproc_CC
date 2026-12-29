export type { Decisao } from '@/domain';
import {
  JUNTAR,
  MANTER,
  mesmoValor,
  versoesUsadas,
  type Aceite,
  type Decisao,
  type DecisaoGuardada,
  type Destino,
  type ItemComparado,
} from '@/domain';

/* O que a pessoa decidiu sobre cada mudança (decisoes.md#D-58, D-60). Ausente do
 * mapa é "sem decisão". */

export interface Registro {
  decisao: Decisao;
  aceite?: Aceite | undefined;
}
export type Decisoes = ReadonlyMap<string, Registro>;

export const DECISAO_LABEL: Record<Decisao, string> = {
  aceita: 'Aceita',
  recusada: 'Recusada',
  discutir: 'Para discutir',
};

/* ---------- guardar e retomar ---------- */

const assinaturaDe = (item: ItemComparado): string =>
  JSON.stringify([item.divergente, item.versoes.map((v) => [v.id, v.m.sentido, v.m.campos.map((c) => c.campo)])]);

/** Só as que ainda valem: chegou outra versão, ou o plano mudou, e a pessoa decide de novo. */
export function decisoesValidas(
  itens: readonly ItemComparado[],
  guardadas: Readonly<Record<string, DecisaoGuardada>>,
): Decisoes {
  return new Map(
    itens.flatMap((item) => {
      const g = guardadas[item.chave];
      return g && g.assinatura === assinaturaDe(item) ? [[item.chave, { decisao: g.decisao, aceite: g.aceite }] as const] : [];
    }),
  );
}

export function paraGuardar(itens: readonly ItemComparado[], decisoes: Decisoes): Record<string, DecisaoGuardada> {
  return Object.fromEntries(
    itens.flatMap((item) => {
      const r = decisoes.get(item.chave);
      return r ? [[item.chave, { ...r, assinatura: assinaturaDe(item) }] as const] : [];
    }),
  );
}

/** Mais de uma versão, ou você também mexeu: em lote não se aceita. */
export const pedeEscolha = (item: ItemComparado): boolean => item.versoes.length > 1 || item.divergente;

/* ---------- aceite ---------- */

/** Uma versão só não pede escolha. */
export const aceiteUnico = (item: ItemComparado): Aceite | undefined => {
  const v = item.versoes.length === 1 ? item.versoes[0] : undefined;
  return v && { versao: v.id };
};

/** Tudo escolhido, e pelo menos uma coisa muda. */
export function aceiteCompleto(item: ItemComparado, a: Aceite | undefined): a is Aceite {
  if (!a) return false;
  if ('versao' in a) return item.versoes.some((v) => v.id === a.versao);
  return (
    item.campos.every((c) => a.campos[c.campo] !== undefined) && Object.values(a.campos).some((de) => de !== MANTER)
  );
}

/** Todos os campos como esta versão propôs; onde ela não mexeu, fica como está. */
export function tudoDaVersao(item: ItemComparado, versaoId: string): Aceite {
  const v = item.versoes.find((x) => x.id === versaoId);
  if (!item.porCampo || !v) return { versao: versaoId };
  return {
    campos: Object.fromEntries(
      item.campos.map(({ campo }) => [campo, v.m.campos.some((c) => c.campo === campo) ? versaoId : MANTER]),
    ),
  };
}

/** O que o aceite fez com a proposta de cada pessoa. */
export function destinosDoAceite(item: ItemComparado, aceite: Aceite): Record<string, Destino> {
  const out: Record<string, Destino> = {};
  for (const v of item.versoes) {
    let destino: Destino = 'outra';
    if ('versao' in aceite) destino = aceite.versao === v.id ? 'aceita' : 'outra';
    else {
      const pegos = v.m.campos.filter(({ campo }) => {
        const de = aceite.campos[campo];
        if (de === v.id || de === JUNTAR) return true;
        // Escolheu-se o de outra pessoa, que é igual ao desta.
        const outra = item.versoes.find((x) => x.id === de)?.m.proposta;
        return !!outra && mesmoValor(outra.valores[campo], v.m.proposta?.valores[campo]);
      });
      if (pegos.length > 0) destino = pegos.length === v.m.campos.length ? 'aceita' : 'parte';
    }
    for (const p of v.propostas) out[p] = destino;
  }
  return out;
}

/* ---------- decidir ---------- */

export interface Resultado {
  decisoes: Decisoes;
  /** Aceitas junto, porque as pedidas dependem delas. */
  juntas: string[];
  /** Voltaram a "sem decisão", porque dependiam do que deixou de ser aceito ou o contradiziam. */
  devolvidas: string[];
  /** Não aceitas em lote: há versões diferentes, ou você também mexeu. */
  pedemEscolha: string[];
}

interface Necessidade {
  chave: string;
  /** Proposta de onde ela vem: é a versão dessa pessoa que serve. */
  proposta: string;
}

function precisa(item: ItemComparado, aceite: Aceite): Necessidade[] {
  return versoesUsadas(item, aceite).flatMap((v) => v.m.depende.map((chave) => ({ chave, proposta: v.id })));
}

const versaoDe = (item: ItemComparado | undefined, proposta: string) =>
  item?.versoes.find((v) => v.propostas.includes(proposta));

function atendida(item: ItemComparado | undefined, r: Registro | undefined, proposta: string): boolean {
  if (!item) return true;
  if (r?.decisao !== 'aceita' || !r.aceite) return false;
  const quer = versaoDe(item, proposta)?.m.sentido;
  return versoesUsadas(item, r.aceite).some((v) => v.m.sentido === quer);
}

/** Uma proposta retira o localizador ou a transição que a outra passa a usar. */
function seContradizem(a: ItemComparado, ra: Registro, b: ItemComparado, rb: Registro): boolean {
  if (!ra.aceite || !rb.aceite) return false;
  const sai = versoesUsadas(a, ra.aceite).find((v) => v.m.sentido === 'sai')?.m.enviado;
  if (!sai || b.tipo === 'localizador') return false;
  const usadas = versoesUsadas(b, rb.aceite).flatMap((v) => (v.m.sentido === 'sai' ? [] : (v.m.proposta ?? [])));
  if (a.tipo === 'localizador') return usadas.some((p) => p.nos.includes(sai.nos[0] ?? ''));
  return a.tipo === 'transicao' && b.chave !== a.chave && usadas.some((p) => p.aresta === sai.aresta);
}

/**
 * Aplica uma decisão. Em lote, o que tem mais de uma versão ou diverge do que você
 * mudou não é aceito calado: fica para escolher. Aceitar uma só, vendo o painel
 * dela, é a escolha.
 */
export function decidir(
  itens: readonly ItemComparado[],
  atuais: Decisoes,
  chaves: readonly string[],
  decisao: Decisao | null,
  aceite?: Aceite,
): Resultado {
  const item = (c: string) => itens.find((i) => i.chave === c);
  const novas = new Map(atuais);
  const juntas: string[] = [];
  const pedemEscolha: string[] = [];
  const emLote = chaves.length > 1;

  /** Aceita o item e o que ele precisa. `false`: falta escolher algo no caminho. */
  const aceitar = (mapa: Map<string, Registro>, i: ItemComparado, a: Aceite | undefined): boolean => {
    const jaAceita = atuais.get(i.chave)?.decisao === 'aceita';
    if (!a || (emLote && i.divergente && !jaAceita)) return false;
    mapa.set(i.chave, { decisao: 'aceita', aceite: a });
    return precisa(i, a).every(({ chave, proposta }) => {
      const d = item(chave);
      if (!d || atendida(d, mapa.get(chave), proposta)) return true;
      const v = versaoDe(d, proposta);
      return aceitar(mapa, d, v && tudoDaVersao(d, v.id));
    });
  };

  if (decisao === 'aceita') {
    for (const chave of chaves) {
      const i = item(chave);
      if (!i) continue;
      const atual = novas.get(chave);
      const a = aceite ?? (atual?.decisao === 'aceita' ? atual.aceite : aceiteUnico(i));
      const tentativa = new Map(novas);
      const r = tentativa.set(chave, { decisao: 'aceita', aceite: a });
      const contradiz = (k: string, x: Registro) => {
        const outro = item(k);
        const eu = r.get(chave);
        return !!outro && !!eu && k !== chave && (seContradizem(i, eu, outro, x) || seContradizem(outro, x, i, eu));
      };
      const brigam = [...novas].filter(([k, x]) => x.decisao === 'aceita' && contradiz(k, x)).map(([k]) => k);
      if ((emLote && brigam.length > 0) || !aceitar(tentativa, i, a)) {
        pedemEscolha.push(chave);
        continue;
      }
      for (const k of tentativa.keys()) {
        if (!chaves.includes(k) && atuais.get(k)?.decisao !== 'aceita' && !juntas.includes(k)) {
          if (tentativa.get(k)?.decisao === 'aceita') juntas.push(k);
        }
      }
      tentativa.forEach((v, k) => novas.set(k, v));
      brigam.forEach((k) => novas.delete(k));
    }
  } else {
    for (const c of chaves) {
      if (decisao) novas.set(c, { decisao });
      else novas.delete(c);
    }
  }

  // Aceita sem o que precisa não se sustenta; uma queda pode derrubar outra.
  for (let caiu = true; caiu; ) {
    caiu = false;
    for (const [c, r] of [...novas]) {
      const i = item(c);
      if (r.decisao !== 'aceita' || !r.aceite || !i) continue;
      if (precisa(i, r.aceite).every((n) => atendida(item(n.chave), novas.get(n.chave), n.proposta))) continue;
      novas.delete(c);
      caiu = true;
    }
  }
  const devolvidas = [...atuais].filter(([c, r]) => r.decisao === 'aceita' && !novas.has(c) && !(decisao === null && chaves.includes(c))).map(([c]) => c);
  return { decisoes: novas, juntas: juntas.filter((c) => novas.has(c)), devolvidas, pedemEscolha };
}
