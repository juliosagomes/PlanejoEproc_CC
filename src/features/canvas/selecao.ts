import { useEffect, useRef } from 'react';

/**
 * Pergunta antes de apagar uma seleção múltipla. Apagar um localizador leva as
 * transições dele junto, e com a caixa de seleção é fácil apanhar um nó a mais
 * sem perceber — por isso a contagem aparece na pergunta.
 */
export function confirmarApagarSelecao(
  nos: number,
  arestas: number,
  pecas = 0,
  molduras = 0,
): boolean {
  const partes = [
    nos > 0 && `${nos} localizador${nos > 1 ? 'es' : ''}`,
    arestas > 0 && `${arestas} transiç${arestas > 1 ? 'ões' : 'ão'}`,
    pecas > 0 && `${pecas} nota${pecas > 1 ? 's' : ''} ou entrada${pecas > 1 ? 's' : ''} por evento`,
    molduras > 0 && `${molduras} moldura${molduras > 1 ? 's' : ''}`,
  ].filter(Boolean);
  const extra = nos > 0 ? '\n\nAs transições ligadas a esses localizadores também saem.' : '';
  return window.confirm(`Apagar ${partes.join(' e ')}?${extra}`);
}

/**
 * Desfazer um grupo deixa os localizadores onde estão, mas leva as setas presas
 * à própria moldura, com as regras delas. Só pergunta quando há alguma.
 */
export function confirmarDesfazerGrupo(
  grupoId: string,
  edges: readonly { source: string; target: string }[],
): boolean {
  const presas = edges.filter((e) => e.source === grupoId || e.target === grupoId).length;
  if (presas === 0) return true;
  return window.confirm(
    presas === 1
      ? 'Desfazer o grupo?\n\nA transição ligada à moldura também sai, com as regras dela. Os localizadores ficam.'
      : `Desfazer o grupo?\n\nAs ${presas} transições ligadas à moldura também saem, com as regras delas. Os localizadores ficam.`,
  );
}

/**
 * Onde foi o último clique: no quadro ou fora dele. Ao fechar uma janela o foco
 * volta para o `body`, e daí não dá para saber se a pessoa está no quadro.
 */
export function useUltimoGesto(): { readonly current: boolean } {
  const noQuadro = useRef(false);
  useEffect(() => {
    const anotar = (e: PointerEvent) => {
      const alvo = e.target instanceof Element ? e.target : null;
      // O quadro da comparação (D-58) mora numa janela e não conta como o do plano.
      noQuadro.current = !!alvo?.closest('.react-flow') && !alvo.closest('[role="dialog"]');
    };
    document.addEventListener('pointerdown', anotar, true);
    return () => document.removeEventListener('pointerdown', anotar, true);
  }, []);
  return noQuadro;
}

/**
 * O atalho Delete do quadro só vale com o foco no quadro (ou em lugar nenhum,
 * se o último clique foi no quadro) e sem janela aberta. Com o foco numa lista, num botão do painel, ou com o
 * Detalhar ATP, o Checklist ou o Tutorial abertos, ele apagaria, sem
 * perguntar, a seta ou o localizador que está por trás, com as regras.
 */
export function deleteValeNoQuadro(
  alvo: EventTarget | null,
  ultimoGestoNoQuadro: boolean,
  doc: Document = document,
): boolean {
  const t = alvo as HTMLElement | null;
  if (!t || typeof t.tagName !== 'string') return false;
  const tag = t.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || t.isContentEditable) return false;
  if (t === doc.body ? !ultimoGestoNoQuadro : !t.closest('.react-flow')) return false;
  if (doc.querySelector('[role="dialog"], .modal')) return false;
  return true;
}
