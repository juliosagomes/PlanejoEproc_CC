import {
  NOME_PRINCIPAL,
  UNIDADES_LOCAIS_VERSION,
  type RegistroUnidades,
  type UnidadeLocal,
} from '@/domain';
import { getStorage } from '@/infra/plataforma/storageLike';
import { getUnidadeAtiva, catalogoUnidadeKey } from './catalogoUnidade';
import { comEscopo, prefixo } from './escopo';
import { excluirMapa, listMapas } from './mapas';
import { RegistroUnidadesSchema } from './schema';
import { BACKUP_KEY_PREFIX, excluirTodosPlanos, listPlanos } from './storage';

/* ============================================================================
 * Registro das unidades do modo local (decisoes.md#D-56)
 *
 * Só nomes e ids: o conteúdo de cada unidade mora no silo dela (`escopo.ts`).
 * Sem a chave, existe só a principal — o estado de quem nunca criou outra.
 * ========================================================================== */

export const UNIDADES_KEY = 'planejoeproc:unidades';
const ABERTA_KEY = 'planejoeproc:unidades:aberta';

/**
 * Tudo o que uma unidade guarda, fora os planos e os mapas, que têm índice.
 * Chave nova por silo entra aqui; o teste de exclusão acusa a que faltar.
 */
const SUFIXOS_DA_UNIDADE = [
  'setores',
  'painel',
  'descarte',
  'observacoesAtp',
  'conjuntosEvento',
  'conjuntosPeticao',
  'conjuntosDocumento',
  'cameras',
  'envios',
  'aplicacoes',
  'comparacoes',
  'mapas:index',
  'catalogo:orgao',
  'catalogo:anotacoes',
  'catalogo:unidade:ativa',
] as const;

const vazio = (): RegistroUnidades => ({ version: UNIDADES_LOCAIS_VERSION, itens: [] });

export function lerUnidades(): RegistroUnidades {
  const storage = getStorage();
  const raw = storage?.getItem(UNIDADES_KEY) ?? null;
  if (!storage || raw === null) return vazio();
  try {
    const r = RegistroUnidadesSchema.safeParse(JSON.parse(raw));
    if (r.success) return r.data;
  } catch {
    // cai no backup
  }
  // Os planos das unidades continuam no storage; a cópia do registro é o que
  // permite reencontrá-los.
  console.warn('[storage] Registro de unidades irreconhecível; guardando cópia.');
  try {
    storage.setItem(`${BACKUP_KEY_PREFIX}unidades:${Date.now()}`, raw);
    storage.removeItem(UNIDADES_KEY);
  } catch {
    // ignore
  }
  return vazio();
}

function gravar(registro: RegistroUnidades): boolean {
  const storage = getStorage();
  if (!storage) return false;
  try {
    storage.setItem(UNIDADES_KEY, JSON.stringify(registro));
    return true;
  } catch (err) {
    console.warn('[storage] Falha ao gravar as unidades (quota?).', err);
    return false;
  }
}

/** `null` é a principal, que existe sempre. */
export function existeUnidade(id: string | null): boolean {
  return id === null || lerUnidades().itens.some((u) => u.id === id);
}

/** Nome para mostrar. A principal sem nome tem um só para quando há outras. */
export function nomeDaUnidade(id: string | null, registro = lerUnidades()): string {
  if (id === null) return registro.nomePrincipal ?? NOME_PRINCIPAL;
  return registro.itens.find((u) => u.id === id)?.nome ?? NOME_PRINCIPAL;
}

/** Registra uma unidade vazia. `null` quando não deu para gravar. */
export function registrarUnidade(nome: string): UnidadeLocal | null {
  const registro = lerUnidades();
  const unidade = { id: crypto.randomUUID(), nome: nome.trim() };
  return gravar({ ...registro, itens: [...registro.itens, unidade] }) ? unidade : null;
}

export function renomearUnidade(id: string | null, nome: string): void {
  const limpo = nome.trim();
  if (!limpo) return;
  const registro = lerUnidades();
  gravar(
    id === null
      ? { ...registro, nomePrincipal: limpo }
      : { ...registro, itens: registro.itens.map((u) => (u.id === id ? { ...u, nome: limpo } : u)) },
  );
}

/** Última unidade aberta; só decide na próxima entrada (como no D-53). */
export function getUnidadeAberta(): string | null {
  const id = getStorage()?.getItem(ABERTA_KEY) ?? null;
  return id !== null && existeUnidade(id) ? id : null;
}

export function setUnidadeAberta(id: string | null): void {
  try {
    if (id === null) getStorage()?.removeItem(ABERTA_KEY);
    else getStorage()?.setItem(ABERTA_KEY, id);
  } catch {
    // ignore
  }
}

export function espiarUnidade<T>(id: string | null, fn: () => T): T {
  return comEscopo({ tipo: 'local', ...(id === null ? {} : { unidadeId: id }) }, fn);
}

export function contarPlanosDaUnidade(id: string | null): number {
  return espiarUnidade(id, () => listPlanos().length);
}

/** Unidade ligada a esta unidade do Eproc, por host e sigla (o login pode mudar). */
export function unidadeLigadaAoEproc(host: string, sigla: string): string | null | undefined {
  const ids = [null, ...lerUnidades().itens.map((u) => u.id)];
  return ids.find((id) => {
    const chave = espiarUnidade(id, getUnidadeAtiva);
    if (chave === null) return false;
    const partes = chave.split('::');
    return partes[0] === host && partes.slice(2).join('::') === sigla;
  });
}

/**
 * Apaga uma unidade e tudo o que é dela. A principal não sai: as chaves dela
 * são começo das chaves de todas as outras.
 *
 * Vai por lista, nunca varrendo por prefixo, pelo mesmo motivo de
 * `excluirTodosPlanos`. O registro sai por último: se algo falhar no meio, a
 * unidade continua na lista e dá para tentar de novo.
 */
export function excluirUnidade(id: string): void {
  const storage = getStorage();
  if (!storage || !existeUnidade(id)) return;
  const chaveEproc = espiarUnidade(id, getUnidadeAtiva);
  espiarUnidade(id, () => {
    excluirTodosPlanos();
    for (const m of listMapas()) excluirMapa(m.id);
    const p = prefixo();
    for (const sufixo of SUFIXOS_DA_UNIDADE) storage.removeItem(`${p}${sufixo}`);
  });
  const registro = lerUnidades();
  gravar({ ...registro, itens: registro.itens.filter((u) => u.id !== id) });
  if (getStorage()?.getItem(ABERTA_KEY) === id) setUnidadeAberta(null);

  // O catálogo do Eproc é gravado por unidade do Eproc, e duas unidades daqui
  // podem usar o mesmo. Só sai se ninguém mais o usa.
  if (chaveEproc !== null) {
    const emUso = [null, ...lerUnidades().itens.map((u) => u.id)].some(
      (outro) => espiarUnidade(outro, getUnidadeAtiva) === chaveEproc,
    );
    if (!emUso) storage.removeItem(catalogoUnidadeKey(chaveEproc));
  }
}
