import type { Position } from '@/domain';

/** Folga entre dois localizadores que o alinhamento precisou separar. */
const FOLGA = 24;

export interface RetanguloAlinhavel {
  id: string;
  x: number;
  y: number;
  largura: number;
  altura: number;
}

/**
 * Alinha em coluna (mesma esquerda) ou em linha (mesmo topo).
 *
 * Só igualar o eixo punha os cartões uns sobre os outros quando eles estavam
 * lado a lado, e parecia que tinham sumido. No outro eixo, cada um fica onde
 * está, a menos que fosse cobrir o anterior: aí desce (ou anda) o bastante.
 */
export function posicoesAlinhadas(
  itens: readonly RetanguloAlinhavel[],
  forma: 'coluna' | 'linha',
): Record<string, Position> {
  const coluna = forma === 'coluna';
  const inicio = (r: RetanguloAlinhavel) => (coluna ? r.y : r.x);
  const cruzado = (r: RetanguloAlinhavel) => (coluna ? r.x : r.y);
  const tamanho = (r: RetanguloAlinhavel) => (coluna ? r.altura : r.largura);

  const alvo = Math.min(...itens.map(cruzado));
  const emOrdem = [...itens].sort((a, b) => inicio(a) - inicio(b) || cruzado(a) - cruzado(b));
  const saida: Record<string, Position> = {};
  let livre = -Infinity;
  for (const r of emOrdem) {
    const em = Math.max(inicio(r), livre);
    saida[r.id] = coluna ? { x: alvo, y: em } : { x: em, y: alvo };
    livre = em + tamanho(r) + FOLGA;
  }
  return saida;
}
