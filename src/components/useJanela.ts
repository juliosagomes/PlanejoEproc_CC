import { useEffect, useRef, type RefObject } from 'react';

/* ============================================================================
 * O TECLADO DENTRO DE UMA JANELA (decisoes.md#D-52)
 *
 * As janelas do app são `div`s com `aria-modal`, e o navegador não faz nada com
 * isso: o foco continuava no botão que as abriu, o Tab andava pela tela de trás
 * e o que se digitava caía num campo escondido. Este hook dá a cada janela o
 * que um `<dialog>` daria:
 *
 *  - ao abrir, o foco entra nela;
 *  - Tab e Shift+Tab dão a volta lá dentro;
 *  - Esc fecha, a não ser que haja uma lista aberta, que o consome antes;
 *  - ao fechar, o foco volta para quem abriu.
 * ========================================================================== */

const FOCAVEIS = [
  'a[href]',
  'button:not(:disabled)',
  'input:not(:disabled):not([type="hidden"])',
  'select:not(:disabled)',
  'textarea:not(:disabled)',
  '[contenteditable="true"]',
  '[tabindex]:not([tabindex="-1"])',
].join(',');

/** Janelas abertas, da mais antiga para a mais nova. Só a última ouve o teclado. */
const pilha: HTMLElement[] = [];

function focaveisDe(janela: HTMLElement): HTMLElement[] {
  return Array.from(janela.querySelectorAll<HTMLElement>(FOCAVEIS)).filter(
    (el) => el.tabIndex >= 0 && !el.closest('[hidden], [aria-hidden="true"]') && !el.closest('fieldset:disabled'),
  );
}

/**
 * `onFechar` ausente é janela que o Esc não fecha (uma sincronização em curso).
 * Devolve a `ref` do elemento com `role="dialog"`.
 */
export function useJanela(
  aberta: boolean,
  onFechar: (() => void) | undefined,
): RefObject<HTMLDivElement> {
  const ref = useRef<HTMLDivElement>(null);
  const fecharRef = useRef(onFechar);
  fecharRef.current = onFechar;

  useEffect(() => {
    const janela = ref.current;
    if (!aberta || !janela) return;

    const veioDe = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    pilha.push(janela);
    // Quem tem `autoFocus` já entrou; senão, a própria janela recebe o foco, e o
    // primeiro Tab cai no primeiro controle.
    if (!janela.contains(document.activeElement)) {
      janela.tabIndex = -1;
      janela.focus({ preventScroll: true });
    }

    const noTopo = () => pilha[pilha.length - 1] === janela;
    // A lista aberta (combobox, menu) fecha antes de o evento chegar ao
    // `document`; por isso o estado dela é anotado na descida.
    let listaAberta = false;
    const naDescida = (e: KeyboardEvent) => {
      const alvo = e.target instanceof Element ? e.target : null;
      listaAberta = e.key === 'Escape' && !!alvo?.closest('[role="combobox"][aria-expanded="true"], [role="menu"]');
    };
    const naSubida = (e: KeyboardEvent) => {
      if (!noTopo()) return;
      if (e.key === 'Escape') {
        const alvo = e.target instanceof Element ? e.target : null;
        // O react-select chama `preventDefault` em todo Esc, mesmo com a lista
        // fechada; nos outros, evento tratado é evento de alguém.
        const tratado = e.defaultPrevented && alvo?.getAttribute('role') !== 'combobox';
        if (listaAberta || tratado || !fecharRef.current) return;
        e.preventDefault();
        fecharRef.current();
        return;
      }
      if (e.key !== 'Tab') return;
      const itens = focaveisDe(janela);
      const primeiro = itens[0];
      const ultimo = itens[itens.length - 1];
      if (!primeiro || !ultimo) {
        e.preventDefault();
        return;
      }
      const atual = document.activeElement;
      const fora = !janela.contains(atual);
      if (e.shiftKey && (fora || atual === primeiro || atual === janela)) {
        e.preventDefault();
        ultimo.focus();
      } else if (!e.shiftKey && (fora || atual === ultimo)) {
        e.preventDefault();
        primeiro.focus();
      }
    };
    document.addEventListener('keydown', naDescida, true);
    document.addEventListener('keydown', naSubida);

    return () => {
      document.removeEventListener('keydown', naDescida, true);
      document.removeEventListener('keydown', naSubida);
      const i = pilha.lastIndexOf(janela);
      if (i !== -1) pilha.splice(i, 1);
      // Só devolve se o foco ficou sem dono: quem fechou pode tê-lo levado a
      // outro lugar de propósito.
      const semDono = document.activeElement === null || document.activeElement === document.body || janela.contains(document.activeElement);
      if (semDono && veioDe?.isConnected) veioDe.focus({ preventScroll: true });
    };
  }, [aberta]);

  return ref;
}
