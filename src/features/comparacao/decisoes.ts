import type { Mudanca } from '@/domain';

/* O que a pessoa decidiu sobre cada mudança (decisoes.md#D-58). Ausente do mapa
 * é "sem decisão". */

export type Decisao = 'aceita' | 'recusada' | 'discutir';
export type Decisoes = ReadonlyMap<string, Decisao>;

export const DECISAO_LABEL: Record<Decisao, string> = {
  aceita: 'Aceita',
  recusada: 'Recusada',
  discutir: 'Para discutir',
};

export interface Resultado {
  decisoes: Decisoes;
  /** Aceitas junto, porque as pedidas dependem delas. */
  juntas: string[];
  /** Voltaram a "sem decisão", porque dependiam do que deixou de ser aceito. */
  devolvidas: string[];
  /** Não aceitas: você também mexeu nelas, e a escolha é uma a uma. */
  pedemEscolha: string[];
}

function comDependencias(mudancas: readonly Mudanca[], chave: string): string[] {
  const vistas = new Set<string>();
  const visitar = (c: string) => {
    if (vistas.has(c)) return;
    vistas.add(c);
    mudancas.find((m) => m.chave === c)?.depende.forEach(visitar);
  };
  visitar(chave);
  return [...vistas];
}

/**
 * Aplica uma decisão. Em lote, o que diverge do que você mudou não é aceito
 * calado: fica para escolher. Aceitar uma só, vendo o painel dela, é a escolha.
 */
export function decidir(
  mudancas: readonly Mudanca[],
  atuais: Decisoes,
  chaves: readonly string[],
  decisao: Decisao | null,
): Resultado {
  const novas = new Map(atuais);
  const juntas: string[] = [];
  const pedemEscolha: string[] = [];
  const diverge = (c: string) => mudancas.some((m) => m.chave === c && m.divergente);

  if (decisao === 'aceita') {
    for (const chave of chaves) {
      const todas = comDependencias(mudancas, chave);
      if (chaves.length > 1 && todas.some((c) => diverge(c) && novas.get(c) !== 'aceita')) {
        pedemEscolha.push(chave);
        continue;
      }
      for (const c of todas) {
        if (!chaves.includes(c) && novas.get(c) !== 'aceita') juntas.push(c);
        novas.set(c, 'aceita');
      }
    }
    return { decisoes: novas, juntas, devolvidas: [], pedemEscolha };
  }

  for (const c of chaves) {
    if (decisao) novas.set(c, decisao);
    else novas.delete(c);
  }
  const devolvidas = [...novas]
    .filter(([c, d]) => d === 'aceita' && comDependencias(mudancas, c).some((x) => novas.get(x) !== 'aceita'))
    .map(([c]) => c);
  for (const c of devolvidas) novas.delete(c);
  return { decisoes: novas, juntas: [], devolvidas, pedemEscolha: [] };
}
