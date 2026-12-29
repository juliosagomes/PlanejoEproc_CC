/**
 * Editor do espelho: o mesmo `src/main.tsx` da extensão, depois do `chrome`
 * falso. A ordem dos imports é a ordem de execução — não reordenar.
 *
 * `?entrar=local` pula a tela de entrada e abre o modo local, como o clique em
 * "Abrir modo local" (útil para capturas; para vídeo, clique de verdade).
 */
import './instalar';
import '@/main';
import { getStorage } from '@/infra/plataforma/storageLike';
import { chromeMirror } from '@/infra/plataforma/chromeMirror';
import { useSessaoStore } from '@/features/sessao/store';

if (new URLSearchParams(window.location.search).get('entrar') === 'local') {
  // `main.tsx` hidrata o espelho do chrome.storage antes do primeiro render;
  // entrar antes disso leria o armazenamento vazio.
  const tentar = () => {
    if (getStorage() === chromeMirror && document.getElementById('root')?.childElementCount) {
      useSessaoStore.getState().entrarLocal();
    } else {
      setTimeout(tentar, 20);
    }
  };
  tentar();
}

/**
 * Alça para roteiros de captura (espelho/gravar.mjs): os mesmos stores que os
 * cliques usam. Selecionar por aqui é o que o clique numa seta faz.
 */
import { useCanvasStore } from '@/features/canvas/store';

declare global {
  interface Window {
    __espelho?: { canvas: typeof useCanvasStore; sessao: typeof useSessaoStore };
  }
}
window.__espelho = { canvas: useCanvasStore, sessao: useSessaoStore };

/**
 * `?gerarMapa=1` (capturas da loja): depois de entrar, abre o diálogo "Gerar
 * mapa descritivo" com todos os localizadores do plano, como a barra de seleção
 * em lote faz quando vários estão selecionados.
 */
import { useMapasStore } from '@/features/mapas/store';

if (new URLSearchParams(window.location.search).get('gerarMapa') === '1') {
  const pedir = () => {
    const nos = useCanvasStore.getState().nodes.filter((n) => n.type === 'localizador');
    if (nos.length) useMapasStore.getState().pedirGeracao(nos.map((n) => n.id));
    else setTimeout(pedir, 50);
  };
  setTimeout(pedir, 300);
}
