import { type CatalogoOrgao } from '@/domain';
import { getStorage, type StorageLike } from '@/infra/plataforma/storageLike';
import { CatalogoOrgaoSchema } from './schema';
import { chaveCatalogo } from './escopo';
import { BACKUP_KEY_PREFIX } from './storage';

/**
 * Persistência do catálogo de localizadores do órgão (decisoes.md#D-7).
 *
 * Mora numa chave própria, fora do índice de planos. É da unidade aberta
 * (decisoes.md#D-56): importou uma vez, todos os planos dela sugerem. Não entra no JSON
 * exportado de plano — viaja independente.
 */

/** A chave da unidade principal; as outras têm a sua (decisoes.md#D-56). */
export const CATALOGO_KEY = 'planejoeproc:catalogo:orgao';
const SUFIXO = 'catalogo:orgao';

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function moveToBackup(storage: StorageLike, key: string, raw: string): void {
  const backupKey = `${BACKUP_KEY_PREFIX}orgao:${todayIso()}`;
  try {
    storage.setItem(backupKey, raw);
  } catch {
    console.warn('[storage] Não foi possível salvar backup do catálogo em', backupKey);
  }
  try {
    storage.removeItem(key);
  } catch {
    // ignore
  }
}

/**
 * Lê o catálogo do storage. Retorna `null` quando não há catálogo
 * importado (estado normal antes do primeiro import). Em caso de corrupção,
 * move para chave de backup e também retorna `null` — o usuário re-importa.
 */
export function loadCatalogoOrgao(): CatalogoOrgao | null {
  const storage = getStorage();
  if (!storage) return null;

  const { chave, reserva } = chaveCatalogo(SUFIXO);
  const key = reserva !== null && storage.getItem(chave) === null ? reserva : chave;
  const raw = storage.getItem(key);
  if (raw === null) return null;

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch (err) {
    console.warn('[storage] JSON do catálogo corrompido; movendo para backup.', err);
    moveToBackup(storage, key, raw);
    return null;
  }

  const result = CatalogoOrgaoSchema.safeParse(parsed);
  if (!result.success) {
    console.warn(
      '[storage] Shape do catálogo irreconhecível; movendo para backup.',
      result.error.issues,
    );
    moveToBackup(storage, key, raw);
    return null;
  }
  return result.data;
}

/**
 * Sobrescreve o catálogo. Falhas (quota, storage indisponível) são logadas
 * mas não propagadas — o usuário re-importa se necessário.
 */
export function saveCatalogoOrgao(catalogo: CatalogoOrgao): void {
  const storage = getStorage();
  if (!storage) return;
  try {
    storage.setItem(chaveCatalogo(SUFIXO).chave, JSON.stringify(catalogo));
  } catch (err) {
    console.warn('[storage] Falha ao salvar catálogo (quota?).', err);
  }
}

/** Remove o catálogo. No-op se não havia nada salvo. */
export function clearCatalogoOrgao(): void {
  const storage = getStorage();
  if (!storage) return;
  try {
    const { chave, reserva } = chaveCatalogo(SUFIXO);
    storage.removeItem(chave);
    if (reserva !== null) storage.removeItem(reserva);
  } catch (err) {
    console.warn('[storage] Falha ao limpar catálogo.', err);
  }
}
