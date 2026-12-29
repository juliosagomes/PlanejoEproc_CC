import type { Plano, PlanoEnviado } from '@/domain';
import { getStorage } from '@/infra/plataforma/storageLike';
import { prefixo } from './escopo';
import { EnviosSchema } from './schema';

/**
 * As últimas cópias salvas de cada plano (decisoes.md#D-57). Quando uma delas
 * volta com propostas, é contra ela que se compara. Uma chave por silo; fica
 * fora dos arquivos exportados.
 */
export const LIMITE_ENVIOS = 3;

function enviosKey(): string | null {
  const p = prefixo();
  return p === null ? null : `${p}envios`;
}

function ler(): PlanoEnviado[] {
  const key = enviosKey();
  const raw = key === null ? null : (getStorage()?.getItem(key) ?? null);
  if (raw === null) return [];
  try {
    const r = EnviosSchema.safeParse(JSON.parse(raw));
    if (r.success) return r.data.itens;
  } catch {
    // cai no aviso
  }
  // Sem backup: são cópias de arquivos que a pessoa já tem.
  console.warn('[storage] Cópias enviadas irreconhecíveis; a comparação usará só o plano de hoje.');
  return [];
}

function gravar(itens: PlanoEnviado[]): void {
  const key = enviosKey();
  const storage = getStorage();
  if (key === null || !storage) return;
  try {
    if (itens.length === 0) storage.removeItem(key);
    else storage.setItem(key, JSON.stringify({ version: 1, itens }));
  } catch (err) {
    console.warn('[storage] Falha ao guardar a cópia enviada.', err);
  }
}

/** Da mais recente para a mais antiga. */
export function listEnvios(planoId: string): PlanoEnviado[] {
  return ler()
    .filter((e) => e.planoId === planoId)
    .sort((a, b) => b.em.localeCompare(a.em));
}

/** Guarda a versão que está saindo num arquivo. A mesma versão, salva de novo, só muda de data. */
export function registrarEnvio(planoId: string, plano: Plano): void {
  const { exportedAt: _, ...limpo } = plano;
  const texto = JSON.stringify(limpo);
  const daqui = listEnvios(planoId).filter((e) => JSON.stringify(e.plano) !== texto);
  const novo = { id: crypto.randomUUID(), planoId, em: new Date().toISOString(), plano: limpo };
  gravar([...ler().filter((e) => e.planoId !== planoId), novo, ...daqui.slice(0, LIMITE_ENVIOS - 1)]);
}

export function esquecerEnvios(planoId: string): void {
  const todos = ler();
  const ficam = todos.filter((e) => e.planoId !== planoId);
  if (ficam.length !== todos.length) gravar(ficam);
}

export function esquecerTodosEnvios(): void {
  gravar([]);
}
