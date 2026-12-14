/**
 * Fumaça do espelho: o `chrome` falso faz o app tomar o caminho da extensão, a
 * semente grava o plano de demonstração com as funções reais de
 * `infra/storage`, o service worker responde ao popup e o editor abre o plano
 * no modo local.
 */
import { act } from 'react';
import { createRoot } from 'react-dom/client';

/** Espera até `fn` dar verdadeiro (o app hidrata e renderiza em tempos diferentes). */
async function esperar(fn: () => boolean, ms = 5000): Promise<void> {
  const ate = Date.now() + ms;
  while (!fn()) {
    if (Date.now() > ate) throw new Error('tempo esgotado');
    await act(() => new Promise((r) => setTimeout(r, 50)));
  }
}

window.history.replaceState(null, '', '/editor.html?zerar=1');

describe('espelho', () => {
  beforeAll(async () => {
    // jsdom não tem ResizeObserver, que o ReactFlow usa.
    globalThis.ResizeObserver ??= class {
      observe() {}
      unobserve() {}
      disconnect() {}
    } as unknown as typeof ResizeObserver;
    await import('./instalar');
  });

  it('instala o chrome falso e semeia o plano da Vara Cível', async () => {
    const { ehExtensao, inicializarPlataforma } = await import('@/infra/plataforma');
    expect(ehExtensao()).toBe(true);
    await inicializarPlataforma();
    const { loadPlano, getActivePlanKey } = await import('@/infra/storage');
    const { setEscopo } = await import('@/infra/storage');
    setEscopo({ tipo: 'local' });
    expect(getActivePlanKey()).toBeTruthy();
    const plano = loadPlano();
    expect(plano.planoNome).toContain('Vara Cível');
    expect(plano.nodes).toHaveLength(14);
    expect(plano.edges).toHaveLength(10);
    setEscopo(null);
  });

  it('o service worker real responde ao popup pela mensagem "estado"', async () => {
    await import('@/extension/background');
    const r = (await chrome.runtime.sendMessage({ tipo: 'estado' })) as { ok: boolean };
    expect(r.ok).toBe(true);
  });

  it('o editor real abre o plano no modo local', async () => {
    const { default: App } = await import('@/App');
    const { useSessaoStore } = await import('@/features/sessao/store');
    const div = document.createElement('div');
    document.body.appendChild(div);
    await act(() => createRoot(div).render(<App />));
    await esperar(() => div.textContent?.includes('Abrir modo local') ?? false);
    act(() => useSessaoStore.getState().entrarLocal());
    await esperar(() => div.textContent?.includes('Vara Cível') ?? false);
    expect(div.textContent).toContain('Vara Cível');
  });
});
