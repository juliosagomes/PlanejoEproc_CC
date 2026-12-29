import type { Plano, PlanoEnviado } from '@/domain';
import { getStorage } from '@/infra/plataforma/storageLike';
import { prefixo } from './escopo';
import { EnviosSchema } from './schema';

/**
 * Versões guardadas de cada plano, uma chave por silo, fora dos arquivos
 * exportados. Duas gavetas com o mesmo formato:
 *
 *  - `envios` (decisoes.md#D-57): as últimas cópias salvas. Quando uma volta com
 *    propostas, é contra ela que se compara.
 *  - `aplicacoes` (D-59): como o plano estava antes de receber uma proposta, para
 *    desfazer.
 */
export const LIMITE_ENVIOS = 3;

function gaveta(sufixo: string, limite: number) {
  const chave = (): string | null => {
    const p = prefixo();
    return p === null ? null : `${p}${sufixo}`;
  };

  const ler = (): PlanoEnviado[] => {
    const key = chave();
    const raw = key === null ? null : (getStorage()?.getItem(key) ?? null);
    if (raw === null) return [];
    try {
      const r = EnviosSchema.safeParse(JSON.parse(raw));
      if (r.success) return r.data.itens;
    } catch {
      // cai no aviso
    }
    // Sem backup: são cópias, e o plano em uso não depende delas.
    console.warn(`[storage] Versões guardadas irreconhecíveis em "${sufixo}"; ignorando.`);
    return [];
  };

  const gravar = (itens: PlanoEnviado[]): boolean => {
    const key = chave();
    const storage = getStorage();
    if (key === null || !storage) return false;
    try {
      if (itens.length === 0) storage.removeItem(key);
      else storage.setItem(key, JSON.stringify({ version: 1, itens }));
      return true;
    } catch (err) {
      console.warn(`[storage] Falha ao guardar em "${sufixo}".`, err);
      return false;
    }
  };

  /** Da mais recente para a mais antiga. */
  const listar = (planoId: string): PlanoEnviado[] =>
    ler()
      .filter((e) => e.planoId === planoId)
      .sort((a, b) => b.em.localeCompare(a.em));

  return {
    listar,
    /** A mesma versão, guardada de novo, só muda de data. `false` se não coube. */
    registrar: (planoId: string, plano: Plano): boolean => {
      const { exportedAt: _, ...limpo } = plano;
      const texto = JSON.stringify(limpo);
      const daqui = listar(planoId).filter((e) => JSON.stringify(e.plano) !== texto);
      const novo = { id: crypto.randomUUID(), planoId, em: new Date().toISOString(), plano: limpo };
      return gravar([...ler().filter((e) => e.planoId !== planoId), novo, ...daqui.slice(0, limite - 1)]);
    },
    esquecer: (planoId: string): void => {
      const todos = ler();
      const ficam = todos.filter((e) => e.planoId !== planoId);
      if (ficam.length !== todos.length) gravar(ficam);
    },
    esquecerTodos: (): void => {
      gravar([]);
    },
  };
}

const envios = gaveta('envios', LIMITE_ENVIOS);
const aplicacoes = gaveta('aplicacoes', 1);

export const listEnvios = envios.listar;
/** Guarda a versão que está saindo num arquivo. */
export const registrarEnvio = envios.registrar;

export const antesDeAplicar = (planoId: string): PlanoEnviado | undefined => aplicacoes.listar(planoId)[0];
export const guardarAntesDeAplicar = aplicacoes.registrar;
export const esquecerAplicacao = aplicacoes.esquecer;

export function esquecerVersoes(planoId: string): void {
  envios.esquecer(planoId);
  aplicacoes.esquecer(planoId);
}

export function esquecerTodasVersoes(): void {
  envios.esquecerTodos();
  aplicacoes.esquecerTodos();
}
