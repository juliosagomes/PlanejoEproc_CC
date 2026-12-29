/**
 * `chrome.*` de mentira para o espelho (espelho/LEIA-ME.md).
 *
 * O espelho roda as mesmas páginas da extensão (editor e popup) numa página
 * comum. Para que o app tome o caminho da extensão — e não o fallback do
 * `npm run dev` —, `ehExtensao()` precisa achar `chrome.storage.local`. Este
 * arquivo instala um `chrome` com só o que o app e o service worker chamam:
 *
 *   storage.local/sync  → em memória, gravado no localStorage da página quando
 *                         ele existe, para que editor e popup vejam o mesmo
 *                         dado e um F5 não perca o que foi feito
 *   storage.onChanged   → dispara para mudanças vindas da OUTRA página (evento
 *                         `storage` do navegador), como no Chrome
 *   runtime.sendMessage → entregue aos ouvintes de `runtime.onMessage`, ou
 *                         seja, ao próprio `background.ts` carregado na página
 *   tabs/scripting      → sem aba do Eproc: a sincronização responde com o
 *                         mesmo erro que o usuário vê quando o Eproc está fechado
 *   alarms/notifications→ aceitam e não fazem nada
 *
 * Nada aqui vai para a extensão: `vite.config.ts` não conhece esta pasta.
 */

type Ouvinte = (...args: never[]) => unknown;

interface EventoFalso {
  addListener(fn: Ouvinte): void;
  removeListener(fn: Ouvinte): void;
  hasListener(fn: Ouvinte): boolean;
  hasListeners(): boolean;
  emitir(...args: unknown[]): unknown[];
}

function evento(): EventoFalso {
  const ouvintes = new Set<Ouvinte>();
  return {
    addListener: (fn) => void ouvintes.add(fn),
    removeListener: (fn) => void ouvintes.delete(fn),
    hasListener: (fn) => ouvintes.has(fn),
    hasListeners: () => ouvintes.size > 0,
    emitir: (...args) => [...ouvintes].map((fn) => (fn as (...a: unknown[]) => unknown)(...args)),
  };
}

const PREFIXO_PERSISTENCIA = 'planejoeproc-espelho:';
type NomeArea = 'local' | 'sync';
type Dados = Record<string, unknown>;

function localStorageSeguro(): Storage | null {
  try {
    const s = window.localStorage;
    s.setItem(`${PREFIXO_PERSISTENCIA}sonda`, '1');
    s.removeItem(`${PREFIXO_PERSISTENCIA}sonda`);
    return s;
  } catch {
    // Iframe com sandbox ou cookies bloqueados: fica só em memória.
    return null;
  }
}

const persistencia = typeof window === 'undefined' ? null : localStorageSeguro();
const onChanged = evento();

function lerPersistido(area: NomeArea): Dados {
  const bruto = persistencia?.getItem(PREFIXO_PERSISTENCIA + area);
  if (!bruto) return {};
  try {
    const v: unknown = JSON.parse(bruto);
    return v && typeof v === 'object' ? (v as Dados) : {};
  } catch {
    return {};
  }
}

function areaFalsa(nome: NomeArea) {
  let dados: Dados = lerPersistido(nome);
  const persistir = () => persistencia?.setItem(PREFIXO_PERSISTENCIA + nome, JSON.stringify(dados));
  const copia = <T>(v: T): T => (v === undefined ? v : (JSON.parse(JSON.stringify(v)) as T));

  const aplicar = (novos: Dados) => {
    const mudancas: Record<string, { oldValue?: unknown; newValue?: unknown }> = {};
    const chaves = new Set([...Object.keys(dados), ...Object.keys(novos)]);
    for (const k of chaves) {
      const antes = JSON.stringify(dados[k]);
      const depois = JSON.stringify(novos[k]);
      if (antes !== depois) mudancas[k] = { oldValue: dados[k], newValue: novos[k] };
    }
    dados = novos;
    return mudancas;
  };

  const mudar = (novos: Dados) => {
    const mudancas = aplicar(novos);
    persistir();
    // Assíncrono, como no Chrome.
    if (Object.keys(mudancas).length > 0) queueMicrotask(() => onChanged.emitir(mudancas, nome));
  };

  return {
    nome,
    get(chaves?: string | string[] | Dados | null): Promise<Dados> {
      if (chaves === null || chaves === undefined) return Promise.resolve(copia({ ...dados }));
      const lista = typeof chaves === 'string' ? [chaves] : Array.isArray(chaves) ? chaves : Object.keys(chaves);
      const padroes = !Array.isArray(chaves) && typeof chaves === 'object' ? chaves : {};
      const r: Dados = {};
      for (const k of lista) {
        if (k in dados) r[k] = copia(dados[k]);
        else if (k in padroes) r[k] = padroes[k];
      }
      return Promise.resolve(r);
    },
    set(itens: Dados): Promise<void> {
      mudar({ ...dados, ...copia(itens) });
      return Promise.resolve();
    },
    remove(chaves: string | string[]): Promise<void> {
      const novos = { ...dados };
      for (const k of typeof chaves === 'string' ? [chaves] : chaves) delete novos[k];
      mudar(novos);
      return Promise.resolve();
    },
    clear(): Promise<void> {
      mudar({});
      return Promise.resolve();
    },
    getBytesInUse(): Promise<number> {
      return Promise.resolve(JSON.stringify(dados).length);
    },
    /** Chamado quando a outra página do espelho gravou (evento `storage`). */
    recarregarDeFora(): void {
      const mudancas = aplicar(lerPersistido(nome));
      if (Object.keys(mudancas).length > 0) onChanged.emitir(mudancas, nome);
    },
    /** Só para a semente: grava sem disparar onChanged. */
    substituirSemAviso(novos: Dados): void {
      dados = copia(novos);
      persistir();
    },
    instantaneo(): Dados {
      return copia({ ...dados });
    },
  };
}

export const areas = { local: areaFalsa('local'), sync: areaFalsa('sync') };

/** A página que faz o papel da aba do editor (o `index.html` da extensão). */
const PAGINAS: Record<string, string> = {
  'index.html': 'editor.html',
  'popup.html': 'popup.html',
};

function getURL(caminho: string): string {
  const limpo = caminho.replace(/^\//, '');
  return new URL(PAGINAS[limpo] ?? limpo, window.location.href).href;
}

const onMessage = evento();

function sendMessage(msg: unknown): Promise<unknown> {
  return new Promise((resolve) => {
    let respondeu = false;
    const responder = (r: unknown) => {
      if (respondeu) return;
      respondeu = true;
      resolve(r);
    };
    const remetente = { id: 'espelho', url: window.location.href };
    const retornos = onMessage.emitir(msg, remetente, responder);
    // Nenhum ouvinte disse "vou responder depois" (return true): no Chrome a
    // promessa resolveria com undefined.
    if (!retornos.some((r) => r === true)) queueMicrotask(() => responder(undefined));
  });
}

export function instalarChromeFalso(): void {
  const g = globalThis as unknown as { chrome?: unknown };
  const promessa = <T>(v: T) => () => Promise.resolve(v);

  g.chrome = {
    storage: { local: areas.local, sync: areas.sync, onChanged },
    runtime: {
      id: 'espelho',
      getURL,
      sendMessage,
      onMessage,
      onInstalled: evento(),
      onStartup: evento(),
      getManifest: () => ({ name: 'PlanejoEproc', version: __VERSAO_ESPELHO__ }),
      getContexts: promessa([]),
      ContextType: { TAB: 'TAB', POPUP: 'POPUP', BACKGROUND: 'BACKGROUND' },
      lastError: undefined,
    },
    tabs: {
      query: promessa([]),
      create: ({ url }: { url?: string }) => {
        if (url) window.location.href = url;
        return Promise.resolve({ id: 1, url });
      },
      update: promessa({}),
    },
    windows: { update: promessa({}) },
    scripting: { executeScript: () => Promise.reject(new Error('Sem aba do Eproc no espelho.')) },
    alarms: {
      create: promessa(undefined),
      clear: promessa(true),
      get: promessa(undefined),
      getAll: promessa([]),
      onAlarm: evento(),
    },
    notifications: {
      create: promessa('espelho'),
      clear: promessa(true),
      onClicked: evento(),
    },
  };

  window.addEventListener('storage', (e) => {
    if (e.key === PREFIXO_PERSISTENCIA + 'local') areas.local.recarregarDeFora();
    if (e.key === PREFIXO_PERSISTENCIA + 'sync') areas.sync.recarregarDeFora();
  });
}
