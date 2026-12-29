import {
  CATALOGO_UNIDADE_VERSION,
  type AcaoPreferencialUnidade,
  type ConsultaSalvaUnidade,
  type CatalogoUnidade,
  type FonteId,
  type FonteResultado,
  type ItemCatalogoUnidade,
  type LocalizadorUnidade,
  type RegraAtpUnidade,
  type UnidadeEproc,
} from '@/domain';
import { chaveExata, semDecoracao } from './nomeLocalizador';
import type { OpcaoLocalizador } from './parseSelectLocalizadores';

/**
 * Junta as duas fontes de localizador num catálogo só.
 *
 * A listagem do órgão manda: ela é o conjunto da unidade, e é a única que traz a
 * flag de sistema, a descrição e o total de processos. O `<select>` entra só
 * para anexar o **id do Eproc** — ele lista bem mais coisa (431 opções contra
 * 179 localizadores do órgão numa unidade real), e o excedente é ignorado de
 * propósito.
 *
 * O casamento é por sigla canonizada. Casar por nome não serviria: em 67 dos 431
 * localizadores reais a sigla difere do nome, e é a sigla que aparece nas duas
 * telas na mesma coluna conceitual.
 */
export function anexarIds(
  daListagem: LocalizadorUnidade[],
  doSelect: OpcaoLocalizador[],
): { itens: LocalizadorUnidade[]; casados: number } {
  // Primeiro a sigla exata; a canonizada só quando ela aponta para um id só.
  // Sem a exata primeiro, "URGENTE" e "🚨 URGENTE 🚨" pegavam o mesmo id.
  const exata = new Map<string, string>();
  const canon = new Map<string, string | null>();
  for (const opcao of doSelect) {
    const k = chaveExata(opcao.sigla);
    if (k && !exata.has(k)) exata.set(k, opcao.eprocId);
    const c = semDecoracao(opcao.sigla);
    if (!c) continue;
    const ja = canon.get(c);
    if (ja === undefined) canon.set(c, opcao.eprocId);
    else if (ja !== opcao.eprocId) canon.set(c, null);
  }

  let casados = 0;
  const itens = daListagem.map((item) => {
    const eprocId =
      exata.get(chaveExata(item.sigla)) ?? canon.get(semDecoracao(item.sigla)) ?? undefined;
    if (!eprocId) return item;
    casados += 1;
    return { ...item, eprocId };
  });

  return { itens, casados };
}

/**
 * Deduplica por sigla exata (a menos de espaços), preservando a ordem de
 * chegada. A repetição que existe de fato é a mesma linha vinda de duas
 * páginas; siglas que só diferem por emoji ou pontuação são localizadores
 * distintos na unidade.
 */
export function deduplicar(itens: LocalizadorUnidade[]): {
  itens: LocalizadorUnidade[];
  duplicados: number;
} {
  const vistos = new Set<string>();
  const saida: LocalizadorUnidade[] = [];
  let duplicados = 0;

  for (const item of itens) {
    const chave = chaveExata(item.sigla);
    if (chave && vistos.has(chave)) {
      duplicados += 1;
      continue;
    }
    if (chave) vistos.add(chave);
    saida.push(item);
  }

  return { itens: saida, duplicados };
}

export interface MontagemCatalogo {
  unidade: UnidadeEproc;
  localizadores: LocalizadorUnidade[];
  fontes: Partial<Record<FonteId, FonteResultado>>;
  modelos?: ItemCatalogoUnidade[];
  textosPadrao?: ItemCatalogoUnidade[];
  preferencias?: ItemCatalogoUnidade[];
  acoesPreferenciais?: AcaoPreferencialUnidade[];
  consultasSalvas?: ConsultaSalvaUnidade[];
  regrasAtp?: RegraAtpUnidade[];
  /** Injetável para teste; padrão é agora. */
  agora?: string;
}

export function montarCatalogoUnidade(m: MontagemCatalogo): CatalogoUnidade {
  return {
    version: CATALOGO_UNIDADE_VERSION,
    unidade: m.unidade,
    coletadoEm: m.agora ?? new Date().toISOString(),
    localizadores: m.localizadores,
    ...(m.modelos ? { modelos: m.modelos } : {}),
    ...(m.textosPadrao ? { textosPadrao: m.textosPadrao } : {}),
    ...(m.preferencias ? { preferencias: m.preferencias } : {}),
    ...(m.acoesPreferenciais ? { acoesPreferenciais: m.acoesPreferenciais } : {}),
    ...(m.consultasSalvas ? { consultasSalvas: m.consultasSalvas } : {}),
    ...(m.regrasAtp ? { regrasAtp: m.regrasAtp } : {}),
    fontes: m.fontes,
  };
}
