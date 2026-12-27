import type {
  AcaoPreferencialUnidade,
  CatalogoUnidade,
  ConsultaSalvaUnidade,
  FonteId,
  FonteResultado,
  ItemCatalogoUnidade,
  LocalizadorUnidade,
} from '@/domain';
import { montarUnidade } from './escopoUnidade';
import { anexarIds, deduplicar, montarCatalogoUnidade } from './montarCatalogo';
import { montarRegrasAtp } from './aplicarRegrasAtp';
import { chaveExata } from './nomeLocalizador';
import { parseAcaoPreferencial } from './parseAcaoPreferencial';
import { parseModeloPadrao, parseTextoPadrao } from './parseListasSimples';
import { parseLocalizadorOrgao } from './parseLocalizadorOrgao';
import { montarConsultasSalvas } from './parseConsultasSalvas';
import { montarPreferencias, parsePreferencias } from './parsePreferencias';
import { parseSelectLocalizadores } from './parseSelectLocalizadores';
import type { ColetaUnidade, FonteBruta } from './tipos';

/**
 * Transforma o bruto que veio da aba do Eproc no catálogo do domínio.
 *
 * Roda no lado da página, não no coletor — é aqui que os parsers testados
 * existem. Princípio que governa o tratamento de erro: **resultado parcial é
 * sucesso**. Uma tela que o perfil do usuário não alcança vira um status de
 * fonte, não uma exceção; só a falta da listagem do órgão (a fonte principal) ou
 * a impossibilidade de identificar a unidade impedem gravar.
 */
export interface ResumoColeta {
  /** Localizadores gravados, incluindo os de sistema. */
  localizadores: number;
  /** Quantos deles são localizadores de sistema (decisoes.md#D-23). */
  sistema: number;
  /** Quantos casaram com um id do Eproc vindo do `<select>`. */
  comId: number;
  duplicados: number;
  modelos: number;
  textosPadrao: number;
  preferencias: number;
  /** Localizadores que já têm ao menos uma ação preferencial no Eproc. */
  acoesPreferenciais: number;
  /** Consultas salvas nas telas de relatório (decisoes.md#D-32). */
  consultasSalvas: number;
  /** Regras de ATP da unidade (decisoes.md#D-46). */
  regrasAtp: number;
  /** Quantas delas tiveram o detalhe lido nesta coleta. */
  regrasAtpDetalhadas: number;
}

export type ResultadoColeta =
  | { ok: true; catalogo: CatalogoUnidade; resumo: ResumoColeta }
  | { ok: false; erro: string };

function resultadoDeFonte(bruta: FonteBruta | undefined, itens: number): FonteResultado {
  if (!bruta) return { status: 'falhou', motivo: 'Fonte não coletada.' };
  return {
    status: bruta.status,
    itens,
    ...(bruta.motivo ? { motivo: bruta.motivo } : {}),
  };
}

/**
 * `anterior` é o catálogo gravado antes desta coleta. Toda lista acessória que
 * não vem `ok` fica com a dele, da mesma unidade: o catálogo é regravado
 * inteiro, e sem isso cada falha apagaria a lista (decisoes.md#D-35, D-46).
 */
export function aplicarColeta(
  coleta: ColetaUnidade,
  agora?: string,
  anterior?: CatalogoUnidade | null,
): ResultadoColeta {
  if (coleta.erro) return { ok: false, erro: coleta.erro };

  if (!coleta.escopo) {
    return {
      ok: false,
      erro:
        'Não consegui identificar em qual unidade você está. Abra uma tela normal ' +
        'do Eproc (o painel, por exemplo) e tente de novo.',
    };
  }

  const unidade = montarUnidade(coleta.host, coleta.escopo);
  if (!unidade) {
    return {
      ok: false,
      erro:
        'Não consegui ler seu login e a sigla da unidade na tela do Eproc. ' +
        'Sem os dois, gravar o catálogo misturaria unidades diferentes.',
    };
  }

  const fontes: Partial<Record<FonteId, FonteResultado>> = {};

  /* --- listagem do órgão: a fonte principal ------------------------------- */

  const brutaOrgao = coleta.fontes.localizadoresOrgao;
  let daListagem: LocalizadorUnidade[] = [];

  if (brutaOrgao?.status === 'ok') {
    try {
      for (const fragmento of brutaOrgao.fragmentos) {
        daListagem = daListagem.concat(parseLocalizadorOrgao(fragmento).itens);
      }
    } catch (err) {
      return {
        ok: false,
        erro:
          'A tela de Localizadores do Órgão veio num formato que não reconheço. ' +
          (err instanceof Error ? err.message : String(err)),
      };
    }
  } else {
    return {
      ok: false,
      erro:
        brutaOrgao?.motivo ??
        'Não consegui abrir a tela "Localizadores do Órgão" com este perfil.',
    };
  }

  /* --- <select>: só para anexar os ids ------------------------------------ */

  const brutaSelect = coleta.fontes.catalogoSelect;
  const doSelect =
    brutaSelect?.status === 'ok'
      ? brutaSelect.fragmentos.flatMap((f) => parseSelectLocalizadores(f))
      : [];

  // Lista pela metade com um catálogo completo desta unidade já gravado: não
  // troca o completo pelo pedaço. Sem catálogo anterior, o pedaço entra e o
  // resumo mostra o motivo.
  if (brutaOrgao.incompleta && anterior?.unidade.chave === unidade.chave) {
    return {
      ok: false,
      erro:
        `A leitura dos Localizadores do Órgão parou no meio (${brutaOrgao.motivo ?? 'sem motivo'}). ` +
        'Mantive o catálogo que já estava. Confira se a sessão do Eproc continua aberta e sincronize de novo.',
    };
  }

  const semDuplicados = deduplicar(daListagem);
  const { itens, casados } = anexarIds(semDuplicados.itens, doSelect);

  fontes.localizadoresOrgao = resultadoDeFonte(brutaOrgao, itens.length);
  fontes.catalogoSelect = resultadoDeFonte(brutaSelect, doSelect.length);

  /* --- listas acessórias: falham sem derrubar a coleta -------------------- */

  // Só o catálogo da mesma unidade serve de reserva: o de outra vara traria
  // listas que não são desta.
  const daUnidade = anterior?.unidade.chave === unidade.chave ? anterior : null;

  const modelos = comReserva(
    'modelos',
    parseAcessoria(coleta, 'modelos', parseModeloPadrao, fontes),
    daUnidade?.modelos,
    fontes,
  );
  const textosPadrao = comReserva(
    'textosPadrao',
    parseAcessoria(coleta, 'textosPadrao', parseTextoPadrao, fontes),
    daUnidade?.textosPadrao,
    fontes,
  );
  const acoesPreferenciais = comReserva(
    'acoesPreferenciais',
    aplicarAcoesPreferenciais(coleta, fontes),
    daUnidade?.acoesPreferenciais,
    fontes,
  );
  const preferencias = aplicarPreferencias(coleta, fontes, {
    anteriores: daUnidade?.preferencias ?? [],
    acoesPreferenciais,
  });
  const consultasSalvas = comReserva(
    'consultasSalvas',
    aplicarConsultasSalvas(coleta, fontes),
    daUnidade?.consultasSalvas,
    fontes,
  );
  const atp = montarRegrasAtp(
    coleta.fontes.regrasAtp,
    coleta.detalhesAtp,
    coleta.falhasAtp,
    daUnidade?.regrasAtp,
    agora ?? new Date().toISOString(),
  );
  if (atp.resultado) fontes.regrasAtp = atp.resultado;
  const regrasAtp = comReserva('regrasAtp', atp.regras, daUnidade?.regrasAtp, fontes);

  return {
    ok: true,
    catalogo: montarCatalogoUnidade({
      unidade,
      localizadores: itens,
      fontes,
      ...(modelos.length > 0 ? { modelos } : {}),
      ...(textosPadrao.length > 0 ? { textosPadrao } : {}),
      ...(preferencias.length > 0 ? { preferencias } : {}),
      ...(acoesPreferenciais.length > 0 ? { acoesPreferenciais } : {}),
      ...(consultasSalvas.length > 0 ? { consultasSalvas } : {}),
      ...(regrasAtp.length > 0 ? { regrasAtp } : {}),
      ...(agora ? { agora } : {}),
    }),
    resumo: {
      localizadores: itens.length,
      // Contado do resultado final, não somado dos parsers: só assim o número
      // corresponde ao que foi de fato gravado, depois da dedupe.
      sistema: itens.filter((i) => i.sistema).length,
      comId: casados,
      duplicados: semDuplicados.duplicados,
      modelos: modelos.length,
      textosPadrao: textosPadrao.length,
      preferencias: preferencias.length,
      acoesPreferenciais: acoesPreferenciais.length,
      consultasSalvas: consultasSalvas.length,
      regrasAtp: regrasAtp.length,
      regrasAtpDetalhadas: atp.detalhadas,
    },
  };
}

/**
 * Fonte que não veio `ok`, ou que veio num formato que o parser recusou, fica
 * com a lista da última sincronização da mesma unidade, e o modal diz quantos
 * itens foram mantidos. Sem lista anterior, vale o que a coleta trouxe.
 *
 * As preferências têm reserva própria, porque somam os nomes vindos das ações
 * preferenciais (D-35).
 */
function comReserva<T>(
  fonte: FonteId,
  itens: T[],
  anteriores: T[] | undefined,
  fontes: Partial<Record<FonteId, FonteResultado>>,
): T[] {
  const resultado = fontes[fonte];
  if (resultado?.status === 'ok' || !anteriores?.length) return itens;
  const motivo = [
    resultado?.motivo ?? 'Fonte não coletada.',
    `${anteriores.length} mantidos da última sincronização.`,
  ].join(' ');
  fontes[fonte] = { status: resultado?.status ?? 'falhou', itens: anteriores.length, motivo };
  return anteriores;
}

/**
 * Preferências têm caminho próprio porque o **tipo** de cada fragmento não está
 * na resposta — vem em `rotulos`, paralelo a `fragmentos`. Sem esse
 * pareamento, as 150 preferências viriam sem distinguir Minuta de Intimação.
 *
 * Quando a fonte não vem `ok`, o catálogo não perde a lista: ficam as da última
 * sincronização, somadas aos nomes que as ações preferenciais desta coleta
 * citam — esses sem tipo, porque o vínculo não o traz (decisoes.md#D-35).
 */
function aplicarPreferencias(
  coleta: ColetaUnidade,
  fontes: Partial<Record<FonteId, FonteResultado>>,
  reserva: { anteriores: ItemCatalogoUnidade[]; acoesPreferenciais: AcaoPreferencialUnidade[] },
): ItemCatalogoUnidade[] {
  const bruta = coleta.fontes.preferencias;
  if (!bruta || bruta.status !== 'ok') {
    const { itens, mantidas, dosVinculos } = preferenciasDeReserva(reserva);
    if (bruta) {
      const motivo = [bruta.motivo, descreverReserva(mantidas, dosVinculos)]
        .filter(Boolean)
        .join(' ');
      fontes.preferencias = {
        status: bruta.status,
        itens: itens.length,
        ...(motivo ? { motivo } : {}),
      };
    }
    return itens;
  }

  try {
    const porTipo = bruta.fragmentos.map((frag, i) =>
      parsePreferencias(frag, bruta.rotulos?.[i] ?? 'Preferência'),
    );
    const itens = montarPreferencias(porTipo);
    fontes.preferencias = resultadoDeFonte(bruta, itens.length);
    return itens;
  } catch (err) {
    fontes.preferencias = {
      status: 'falhou',
      itens: 0,
      motivo: err instanceof Error ? err.message : String(err),
    };
    return [];
  }
}

function preferenciasDeReserva(reserva: {
  anteriores: ItemCatalogoUnidade[];
  acoesPreferenciais: AcaoPreferencialUnidade[];
}): { itens: ItemCatalogoUnidade[]; mantidas: number; dosVinculos: number } {
  const mantidas = montarPreferencias([reserva.anteriores]);
  const citadas = reserva.acoesPreferenciais.flatMap((v) =>
    v.preferencias.map((nome) => ({ nome: nome.trim() })).filter((p) => p.nome),
  );
  const itens = montarPreferencias([mantidas, citadas]);
  return { itens, mantidas: mantidas.length, dosVinculos: itens.length - mantidas.length };
}

function descreverReserva(mantidas: number, dosVinculos: number): string {
  if (mantidas === 0 && dosVinculos === 0) return '';
  const partes: string[] = [];
  if (mantidas > 0) partes.push(`${mantidas} mantidas da última sincronização`);
  if (dosVinculos > 0) partes.push(`${dosVinculos} vindas das ações preferenciais (sem o tipo)`);
  const frase = partes.join(' e ');
  return `${frase.charAt(0).toUpperCase()}${frase.slice(1)}.`;
}

/** Consultas salvas: a tela de cada fragmento vem em `rotulos`, como nas preferências. */
function aplicarConsultasSalvas(
  coleta: ColetaUnidade,
  fontes: Partial<Record<FonteId, FonteResultado>>,
): ConsultaSalvaUnidade[] {
  const bruta = coleta.fontes.consultasSalvas;
  if (!bruta || bruta.status !== 'ok') {
    if (bruta) fontes.consultasSalvas = resultadoDeFonte(bruta, 0);
    return [];
  }
  try {
    const itens = montarConsultasSalvas(bruta.fragmentos, bruta.rotulos ?? []);
    fontes.consultasSalvas = resultadoDeFonte(bruta, itens.length);
    return itens;
  } catch (err) {
    fontes.consultasSalvas = {
      status: 'falhou',
      itens: 0,
      motivo: err instanceof Error ? err.message : String(err),
    };
    return [];
  }
}

/**
 * Vínculos localizador↔preferência. Caminho próprio porque o formato não é
 * `ItemCatalogoUnidade` — é uma relação, não um item de catálogo.
 */
function aplicarAcoesPreferenciais(
  coleta: ColetaUnidade,
  fontes: Partial<Record<FonteId, FonteResultado>>,
): AcaoPreferencialUnidade[] {
  const bruta = coleta.fontes.acoesPreferenciais;
  if (!bruta || bruta.status !== 'ok') {
    if (bruta) fontes.acoesPreferenciais = resultadoDeFonte(bruta, 0);
    return [];
  }

  try {
    const vistos = new Set<string>();
    const itens: AcaoPreferencialUnidade[] = [];
    for (const fragmento of bruta.fragmentos) {
      for (const vinculo of parseAcaoPreferencial(fragmento)) {
        const chave = chaveExata(vinculo.localizador);
        if (!chave || vistos.has(chave)) continue;
        vistos.add(chave);
        itens.push(vinculo);
      }
    }
    fontes.acoesPreferenciais = resultadoDeFonte(bruta, itens.length);
    return itens;
  } catch (err) {
    fontes.acoesPreferenciais = {
      status: 'falhou',
      itens: 0,
      motivo: err instanceof Error ? err.message : String(err),
    };
    return [];
  }
}

/**
 * Lista acessória: um formato inesperado vira status de fonte, não exceção.
 *
 * A assimetria com a listagem do órgão é deliberada. Sem localizadores o
 * catálogo não tem razão de existir, então ali a falha é fatal; sem modelos ele
 * continua útil, e derrubar a coleta inteira porque um tribunal mudou uma coluna
 * da tela de modelos seria desproporcional.
 */
function parseAcessoria(
  coleta: ColetaUnidade,
  fonte: 'modelos' | 'textosPadrao',
  parser: (fragmento: string) => ItemCatalogoUnidade[],
  fontes: Partial<Record<FonteId, FonteResultado>>,
): ItemCatalogoUnidade[] {
  const bruta = coleta.fontes[fonte];
  if (!bruta || bruta.status !== 'ok') {
    if (bruta) fontes[fonte] = resultadoDeFonte(bruta, 0);
    return [];
  }

  try {
    const vistos = new Set<string>();
    const itens: ItemCatalogoUnidade[] = [];
    for (const fragmento of bruta.fragmentos) {
      for (const item of parser(fragmento)) {
        // Preferências não têm código do Eproc; o nome normalizado é a
        // identidade possível. Modelos e textos usam o código, que é estável.
        const chave = item.eprocId ?? item.nome.replace(/\s+/g, ' ').trim().toUpperCase();
        if (vistos.has(chave)) continue;
        vistos.add(chave);
        itens.push(item);
      }
    }
    fontes[fonte] = resultadoDeFonte(bruta, itens.length);
    return itens;
  } catch (err) {
    fontes[fonte] = {
      status: 'falhou',
      itens: 0,
      motivo: err instanceof Error ? err.message : String(err),
    };
    return [];
  }
}
