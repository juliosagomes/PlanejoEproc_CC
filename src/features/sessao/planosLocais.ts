import type { OrigemArquivo, Plano } from '@/domain';
import {
  PLANO_BUNDLE_VERSION,
  comEscopo,
  espiarUnidade,
  getUnidadeAtiva,
  getUnidadeLocalId,
  lerUnidades,
  listPlanos,
  loadPlano,
  type PlanoBundle,
} from '@/infra/storage';
import { downloadJson, hojeIso, safeFileName } from '@/utils/download';

/* ============================================================================
 * Planos do modo local, vistos de fora da sessão.
 *
 * A tela de login roda sem escopo (nenhum silo apontado), então precisa
 * espiar o silo local via `comEscopo` para saber se há algo lá. São esses os
 * planos "em cache" que o app oferece salvar antes de o usuário entrar numa
 * lotação: os de dentro de uma lotação já têm cópia no servidor; os do modo
 * local só existem neste navegador.
 * ========================================================================== */

const ESCOPO_LOCAL = { tipo: 'local' } as const;

export function contarPlanosLocais(): number {
  return comEscopo(ESCOPO_LOCAL, () => listPlanos().length);
}

export function lerPlanosLocais(): Plano[] {
  return comEscopo(ESCOPO_LOCAL, () => listPlanos().map((e) => loadPlano(e.id)));
}

/** Baixa os planos do modo local como bundle — mesmo formato de "Salvar todos". */
export function baixarPlanosLocais(): void {
  const plans = lerPlanosLocais();
  if (plans.length === 0) return;
  downloadJson(`planejoeproc-modo-local-${hojeIso()}.json`, {
    kind: 'planejoeproc-bundle' as const,
    version: PLANO_BUNDLE_VERSION,
    exportedAt: new Date().toISOString(),
    plans,
  });
}

/* Pacote da unidade aberta (decisoes.md#D-56). */

/** Nome que a pessoa deu à unidade aberta, se deu algum. */
function nomeEscolhido(): string | undefined {
  const registro = lerUnidades();
  const id = getUnidadeLocalId();
  return id === null ? registro.nomePrincipal : registro.itens.find((u) => u.id === id)?.nome;
}

/**
 * Todos os planos do silo aberto num pacote, com a origem. O login do Eproc,
 * que faz parte da chave do catálogo, fica de fora: o arquivo é para circular.
 */
export function montarPacote(): PlanoBundle {
  const entradas = listPlanos();
  const nome = nomeEscolhido();
  const sigla = getUnidadeAtiva()?.split('::').slice(2).join('::');
  const origem: OrigemArquivo = {
    ...(nome ? { nome } : {}),
    ...(sigla ? { sigla } : {}),
    planoIds: entradas.map((e) => e.id),
  };
  return {
    kind: 'planejoeproc-bundle',
    version: PLANO_BUNDLE_VERSION,
    exportedAt: new Date().toISOString(),
    origem,
    plans: entradas.map((e) => loadPlano(e.id)),
  };
}

export function baixarPacote(): void {
  const nome = nomeEscolhido();
  const meio = nome ? `${safeFileName(nome, 'unidade')}-` : '';
  downloadJson(`planejoeproc-bundle-${meio}${hojeIso()}.json`, montarPacote());
}

export function baixarPlanosDaUnidade(id: string | null): void {
  espiarUnidade(id, baixarPacote);
}
