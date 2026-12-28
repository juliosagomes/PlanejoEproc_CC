import { useEffect, type RefObject } from 'react';
import { useReactFlow } from 'reactflow';

/** Espaço livre em volta do item focado; em cima cabe a barra de busca. */
const MARGEM = { topo: 72, lado: 24 };

/** Quanto deslocar para que `[inicio, fim]` caiba em `[min, max]`. Zero se já cabe. */
export function deslocamentoParaCaber(inicio: number, fim: number, min: number, max: number): number {
  // Maior do que a área: mostra o começo.
  if (inicio < min || fim - inicio > max - min) return min - inicio;
  if (fim > max) return max - fim;
  return 0;
}

/**
 * O teclado andando pelos itens do quadro.
 *
 * Ao focar um localizador fora da área visível, o navegador **rola** as caixas
 * do ReactFlow, que têm `overflow: hidden` e nunca deveriam rolar: os botões de
 * zoom saíam da tela, o minimapa ia parar no meio do quadro e o ponto onde os
 * nós nascem ficava errado. Aqui a rolagem é desfeita, e quem anda até o item é
 * a câmera, que é o jeito de mover do quadro.
 */
export function useFocoNoQuadro(wrapperRef: RefObject<HTMLElement>): void {
  const { getViewport, setViewport } = useReactFlow();

  useEffect(() => {
    const wrapper = wrapperRef.current;
    if (!wrapper) return;

    const desfazerRolagem = () => {
      for (const el of [wrapper, ...wrapper.querySelectorAll('.react-flow, .react-flow__container')]) {
        if (el.scrollLeft !== 0) el.scrollLeft = 0;
        if (el.scrollTop !== 0) el.scrollTop = 0;
      }
    };
    const aoRolar = (e: Event) => {
      const el = e.target;
      if (el === wrapper || (el instanceof Element && el.matches('.react-flow, .react-flow__container'))) {
        desfazerRolagem();
      }
    };

    let quadro = 0;
    const aoFocar = (e: FocusEvent) => {
      const el = e.target instanceof Element ? e.target : null;
      // Só o foco do teclado: num clique, a pessoa já está vendo o item.
      if (!el?.matches('.react-flow__node:focus-visible, .react-flow__edge:focus-visible')) return;
      cancelAnimationFrame(quadro);
      quadro = requestAnimationFrame(() => {
        desfazerRolagem();
        const area = wrapper.getBoundingClientRect();
        const item = el.getBoundingClientRect();
        const dx = deslocamentoParaCaber(item.left, item.right, area.left + MARGEM.lado, area.right - MARGEM.lado);
        const dy = deslocamentoParaCaber(item.top, item.bottom, area.top + MARGEM.topo, area.bottom - MARGEM.lado);
        if (dx === 0 && dy === 0) return;
        const v = getViewport();
        setViewport({ x: v.x + dx, y: v.y + dy, zoom: v.zoom }, { duration: 200 });
      });
    };

    // `scroll` não borbulha: só a captura vê o das caixas de dentro.
    wrapper.addEventListener('scroll', aoRolar, true);
    wrapper.addEventListener('focusin', aoFocar);
    return () => {
      cancelAnimationFrame(quadro);
      wrapper.removeEventListener('scroll', aoRolar, true);
      wrapper.removeEventListener('focusin', aoFocar);
    };
  }, [wrapperRef, getViewport, setViewport]);
}
