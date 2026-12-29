import type { Plano } from './plano';

/* ============================================================================
 * Unidades do modo local (decisoes.md#D-56)
 *
 * Quem trabalha em mais de uma vara, ou recebe planos de colegas, separa cada
 * conjunto numa unidade. A **principal** é o modo local de sempre: não tem id e
 * pode não ter nome, porque quem só usa ela não precisa saber que ela existe.
 * ========================================================================== */

export const UNIDADES_LOCAIS_VERSION = 1 as const;

export interface UnidadeLocal {
  id: string;
  nome: string;
}

export interface RegistroUnidades {
  version: typeof UNIDADES_LOCAIS_VERSION;
  /** Nome da principal, se a pessoa quis dar um. */
  nomePrincipal?: string;
  /** As outras, na ordem em que foram criadas. */
  itens: UnidadeLocal[];
}

/** Como a principal aparece quando divide a lista com outras e não tem nome. */
export const NOME_PRINCIPAL = 'Meus planos';

export function mesmoNomeDeUnidade(a: string, b: string): boolean {
  return a.trim().localeCompare(b.trim(), 'pt-BR', { sensitivity: 'base' }) === 0;
}

/** De onde vieram os planos de um arquivo. Sem login do Eproc, de propósito. */
export interface OrigemArquivo {
  /** Nome da unidade de quem salvou. */
  nome?: string;
  /** Sigla da unidade no Eproc, se ela já foi sincronizada. */
  sigla?: string;
  /** Ids dos planos na origem, na ordem de `plans`. */
  planoIds: string[];
}

/** Nome sugerido para a unidade que vai receber um arquivo. */
export function nomeSugerido(origem: OrigemArquivo | undefined, nomeArquivo: string): string {
  const daOrigem = origem?.nome?.trim() || origem?.sigla?.trim();
  if (daOrigem) return daOrigem;
  const base = nomeArquivo
    .replace(/\.json$/i, '')
    .replace(/^planejoeproc-(bundle-)?/i, '')
    .replace(/-?\d{4}-\d{2}-\d{2}(\s*\(\d+\))?$/, '')
    .replace(/[-_]+/g, ' ')
    .trim();
  return base ? base.charAt(0).toUpperCase() + base.slice(1) : 'Planos recebidos';
}

/**
 * Prepara planos para entrar numa unidade que já tem outros: nome repetido
 * ganha a origem entre parênteses. O atalho entre planos (decisoes.md#D-40) acha
 * o destino pelo nome quando o id é de outro lugar, então as referências entre os
 * que chegam mudam junto; senão, "Conhecimento" cairia no plano daqui.
 */
export function semRepetirNomes(
  chegando: readonly Plano[],
  existentes: readonly string[],
  origem: string,
): Plano[] {
  const usados = new Set(existentes.map((n) => n.trim()));
  const trocas = new Map<string, string>();
  const renomeados = chegando.map((plano) => {
    const nome = plano.planoNome.trim() || 'Plano importado';
    let novo = nome;
    for (let i = 1; usados.has(novo); i++) novo = `${nome} (${origem}${i > 1 ? ` ${i}` : ''})`;
    usados.add(novo);
    // Dois planos com o mesmo nome no arquivo: vale o primeiro, como no D-40.
    if (!trocas.has(nome)) trocas.set(nome, novo);
    return { ...plano, planoNome: novo };
  });
  return renomeados.map((plano) => ({
    ...plano,
    nodes: plano.nodes.map((n) => {
      const ref = n.data.atalhoOutroPlano;
      const novo = ref ? trocas.get(ref.planoNome.trim()) : undefined;
      if (!ref || !novo || novo === ref.planoNome) return n;
      return { ...n, data: { ...n.data, atalhoOutroPlano: { ...ref, planoNome: novo } } };
    }),
  }));
}
