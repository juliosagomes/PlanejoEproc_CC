import { aplicarMudancas, type Edge, type Mudanca, type Plano } from '@/domain';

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

export type Lados = { enviado?: Plano | undefined; hoje: Plano; proposta: Plano };

/** Hoje mais o que entra: o que muda e o que sai continua desenhado, com a etiqueta. */
export function planoMarcado(lados: Lados, mudancas: readonly Mudanca[]): Plano {
  return aplicarMudancas(
    lados,
    mudancas.filter((m) => m.sentido === 'entra' || !m.hoje),
  );
}

export type Traco = 'entra' | 'muda' | 'sai';

/**
 * O traço é da peça inteira, e não da etiqueta: uma regra nova numa seta que já
 * existe não faz a seta parecer nova.
 */
export function tracosDoQuadro(lados: Lados, mudancas: readonly Mudanca[], marcado: Plano): Map<string, Traco> {
  const daqui = new Set([...lados.hoje.nodes, ...lados.hoje.edges].map((x) => x.id));
  const final = aplicarMudancas(lados, mudancas);
  const ficam = new Set([...final.nodes, ...final.edges].map((x) => x.id));
  const mexidos = new Set(mudancas.map((m) => lugarDaMudanca(m).id));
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
