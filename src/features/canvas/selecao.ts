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
 * O atalho Delete do quadro só vale com o foco no quadro (ou em lugar nenhum)
 * e sem janela aberta. Com o foco numa lista, num botão do painel, ou com o
 * Detalhar ATP, o Checklist ou o Tutorial abertos, ele apagaria, sem
 * perguntar, a seta ou o localizador que está por trás, com as regras.
 */
export function deleteValeNoQuadro(alvo: EventTarget | null, doc: Document = document): boolean {
  const t = alvo as HTMLElement | null;
  if (!t || typeof t.tagName !== 'string') return false;
  const tag = t.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || t.isContentEditable) return false;
  if (t !== doc.body && !t.closest('.react-flow')) return false;
  if (doc.querySelector('[role="dialog"], .modal')) return false;
  return true;
}
