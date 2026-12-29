import { anotacoesVazias, type AnotacoesCatalogo } from '@/domain';
import { getStorage, type StorageLike } from '@/infra/plataforma/storageLike';
import { AnotacoesCatalogoSchema } from './schema';
import { chaveCatalogo } from './escopo';
import { BACKUP_KEY_PREFIX } from './storage';

/**
 * Persistência das anotações do catálogo (decisoes.md#D-25).
 *
 * Chave própria, global por navegador, na mesma forma de `catalogo.ts`. Separar
 * é o ponto: reimportar o XLS ou ressincronizar a unidade troca o catálogo
 * inteiro, e a anotação precisa atravessar isso.
 */

/** A chave da unidade principal; as outras têm a sua (decisoes.md#D-56). */
export const ANOTACOES_KEY = 'planejoeproc:catalogo:anotacoes';
const SUFIXO = 'catalogo:anotacoes';

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function moveToBackup(storage: StorageLike, key: string, raw: string): void {
  const backupKey = `${BACKUP_KEY_PREFIX}anotacoes:${todayIso()}`;
  try {
    storage.setItem(backupKey, raw);
  } catch {
    console.warn('[storage] Não foi possível salvar backup das anotações em', backupKey);
  }
  try {
    storage.removeItem(key);
  } catch {
    // ignore
  }
}

/**
 * Lê as anotações. Devolve o objeto vazio — nunca `null` — porque "nada
 * anotado" é o estado normal, e o chamador não deveria ter que distinguir isso
 * de "storage indisponível". Em caso de corrupção, move para backup e devolve
 * vazio: o usuário reescreve o que perdeu, e o texto antigo continua no backup.
 */
export function loadAnotacoesCatalogo(): AnotacoesCatalogo {
  const storage = getStorage();
  if (!storage) return anotacoesVazias();

  const { chave, reserva } = chaveCatalogo(SUFIXO);
  const key = reserva !== null && storage.getItem(chave) === null ? reserva : chave;
  const raw = storage.getItem(key);
  if (raw === null) return anotacoesVazias();

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch (err) {
    console.warn('[storage] JSON das anotações corrompido; movendo para backup.', err);
    moveToBackup(storage, key, raw);
    return anotacoesVazias();
  }

  const result = AnotacoesCatalogoSchema.safeParse(parsed);
  if (!result.success) {
    console.warn(
      '[storage] Shape das anotações irreconhecível; movendo para backup.',
      result.error.issues,
    );
    moveToBackup(storage, key, raw);
    return anotacoesVazias();
  }
  return result.data;
}

/** Sobrescreve as anotações. Falhas (quota, storage indisponível) são logadas. */
export function saveAnotacoesCatalogo(anotacoes: AnotacoesCatalogo): void {
  const storage = getStorage();
  if (!storage) return;
  try {
    storage.setItem(chaveCatalogo(SUFIXO).chave, JSON.stringify(anotacoes));
  } catch (err) {
    console.warn('[storage] Falha ao salvar anotações (quota?).', err);
  }
}

/** Remove todas as anotações. No-op se não havia nada salvo. */
export function clearAnotacoesCatalogo(): void {
  const storage = getStorage();
  if (!storage) return;
  try {
    const { chave, reserva } = chaveCatalogo(SUFIXO);
    storage.removeItem(chave);
    if (reserva !== null) storage.removeItem(reserva);
  } catch (err) {
    console.warn('[storage] Falha ao limpar anotações.', err);
  }
}
