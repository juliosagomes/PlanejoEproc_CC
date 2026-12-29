import { aplicarAceites, type Aceite, type Edge, type ItemComparado, type Mudanca, type Plano, type VariasComparadas } from '@/domain';

/* O que o quadro da comparação desenha (decisoes.md#D-58). */

/** Onde a etiqueta da mudança aparece: num localizador ou numa seta. */
export interface Lugar {
  em: 'no' | 'seta';
  id: string;
}

export function lugarDaMudanca(m: Mudanca): Lugar {
  const p = m.proposta ?? m.enviado;
  return p?.aresta !== undefined ? { em: 'seta', id: p.aresta } : { em: 'no', id: p?.nos[0] ?? '' };
}

type Comparadas = Pick<VariasComparadas, 'itens' | 'propostas'>;

/** Com várias versões, desenha-se uma; qual delas entra, a pessoa decide no painel. */
const versaoDesenhada = (item: ItemComparado): Aceite => ({
  versao: (item.versoes.find((v) => v.m.sentido === item.sentido) ?? item.versoes[0])?.id ?? '',
});

const aplicarTudo = (hoje: Plano, c: Comparadas, itens: readonly ItemComparado[]): Plano =>
  aplicarAceites(hoje, c, new Map(itens.map((i) => [i.chave, versaoDesenhada(i)])));

/** Hoje mais o que entra: o que muda e o que sai continua desenhado, com a etiqueta. */
export function planoMarcado(hoje: Plano, c: Comparadas): Plano {
  return aplicarTudo(hoje, c, c.itens.filter((m) => m.sentido === 'entra' || !m.hoje));
}

export type Traco = 'entra' | 'muda' | 'sai';

/**
 * O traço é da peça inteira, e não da etiqueta: uma regra nova numa seta que já
 * existe não faz a seta parecer nova.
 */
export function tracosDoQuadro(hoje: Plano, c: Comparadas, marcado: Plano): Map<string, Traco> {
  const daqui = new Set([...hoje.nodes, ...hoje.edges].map((x) => x.id));
  const final = aplicarTudo(hoje, c, c.itens);
  const ficam = new Set([...final.nodes, ...final.edges].map((x) => x.id));
  const mexidos = new Set(c.itens.map((m) => lugarDaMudanca(m).id));
  const out = new Map<string, Traco>();
  for (const { id } of [...marcado.nodes, ...marcado.edges]) {
    if (!daqui.has(id)) out.set(id, 'entra');
    else if (!ficam.has(id)) out.set(id, 'sai');
    else if (mexidos.has(id)) out.set(id, 'muda');
  }
  return out;
}

const LARGURA_NO = 200;
const MEIO_NO = 35;

/** Ponto do quadro a mostrar quando se vai até uma mudança. */
export function centroDoLugar(plano: Plano, lugar: Lugar): { x: number; y: number } | null {
  const pos = new Map(
    [...plano.nodes, ...(plano.entradas ?? []), ...(plano.grupos ?? [])].map((n) => [n.id, n.position]),
  );
  if (lugar.em === 'no') {
    const p = pos.get(lugar.id);
    return p ? { x: p.x + LARGURA_NO / 2, y: p.y + MEIO_NO } : null;
  }
  const seta: Edge | undefined = plano.edges.find((e) => e.id === lugar.id);
  const a = seta && pos.get(seta.source);
  const b = seta && pos.get(seta.target);
  return a && b ? { x: (a.x + LARGURA_NO + b.x) / 2, y: (a.y + b.y) / 2 + MEIO_NO } : null;
}
