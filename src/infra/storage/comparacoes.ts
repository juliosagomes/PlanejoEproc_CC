import type { ComparacaoGuardada } from '@/domain';
import { getStorage } from '@/infra/plataforma/storageLike';
import { prefixo } from './escopo';
import { ComparacoesSchema } from './schema';

/** Comparações em andamento, uma por plano (decisoes.md#D-61). Uma chave por silo. */
function comparacoesKey(): string | null {
  const p = prefixo();
  return p === null ? null : `${p}comparacoes`;
}

function ler(): ComparacaoGuardada[] {
  const key = comparacoesKey();
  const raw = key === null ? null : (getStorage()?.getItem(key) ?? null);
  if (raw === null) return [];
  try {
    const r = ComparacoesSchema.safeParse(JSON.parse(raw));
    if (r.success) return r.data.itens;
  } catch {
    // cai no aviso
  }
  // Sem backup: as propostas continuam nos arquivos recebidos.
  console.warn('[storage] Comparações guardadas irreconhecíveis; ignorando.');
  return [];
}

function gravar(itens: ComparacaoGuardada[]): boolean {
  const key = comparacoesKey();
  const storage = getStorage();
  if (key === null || !storage) return false;
  try {
    if (itens.length === 0) storage.removeItem(key);
    else storage.setItem(key, JSON.stringify({ version: 1, itens }));
    return true;
  } catch (err) {
    console.warn('[storage] Falha ao guardar a comparação.', err);
    return false;
  }
}

export const lerComparacao = (planoId: string): ComparacaoGuardada | undefined =>
  ler().find((c) => c.planoId === planoId);

/** `false` se não coube: a tela segue, mas avisa que nada fica guardado. */
export const guardarComparacao = (c: ComparacaoGuardada): boolean =>
  gravar([...ler().filter((x) => x.planoId !== c.planoId), c]);

export function esquecerComparacao(planoId: string): void {
  const todas = ler();
  const ficam = todas.filter((c) => c.planoId !== planoId);
  if (ficam.length !== todas.length) gravar(ficam);
}

export function esquecerTodasComparacoes(): void {
  gravar([]);
}

/** O plano voltou ao que era antes da última aplicação: o que ela levou volta a ser decidido. */
export function reabrirAplicadas(planoId: string): void {
  const c = lerComparacao(planoId);
  if (!c) return;
  const ultima = c.aplicadas.reduce((m, a) => (a.em > m ? a.em : m), '');
  guardarComparacao({ ...c, aplicadas: c.aplicadas.filter((a) => a.em !== ultima) });
}
