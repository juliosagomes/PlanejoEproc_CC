import { z } from 'zod';
import type { EscopoBruto } from './escopoUnidade';

/**
 * Contrato de **criar na unidade** (decisoes.md#D-49): o que o app pede à aba
 * do Eproc e o que a aba devolve.
 *
 * O coletor escritor roda injetado na página e não pode importar valor nenhum
 * (CLAUDE.md, regras do coletor), então este arquivo só tem **tipos** do lado
 * dele; o Zod serve ao lado do app, que trata o que volta da aba como borda.
 */

/**
 * `maxlength` de "Nome do Localizador" e "Sigla do Localizador" no formulário
 * Novo Localizador do Órgão (medido em 06/12/2026). O navegador conta
 * caracteres, mas o Eproc grava em windows-1252: um emoji vira `&#128221;`
 * (9 caracteres), então o limite vale para o texto **depois** de codificado.
 */
export const LIMITE_TEXTO_LOCALIZADOR = 120;

/** Um localizador a criar. `tipo` abre espaço para a regra de ATP e o classificador. */
export interface ItemACriar {
  tipo: 'localizador';
  /** `semDecoracao(sigla)`: a mesma régua do catálogo, do plano e da aba. */
  chave: string;
  sigla: string;
  /** Nome por extenso. No plano o localizador só tem um nome, e vale para os dois campos. */
  nome: string;
  descricao?: string;
}

export interface LimitesCriacao {
  /** Teto de itens por lote: um lote enorme é um lote que ninguém conferiu. */
  maxItens: number;
  /** Para depois de N falhas seguidas, em vez de repetir o mesmo erro cinquenta vezes. */
  paradaAposFalhasSeguidas: number;
}

export const LIMITES_PADRAO: LimitesCriacao = { maxItens: 50, paradaAposFalhasSeguidas: 3 };

/**
 * - `ensaio`: percorre tudo menos o envio. Confere tela, unidade e formulário,
 *   diz o que já existe e devolve o escopo cru da aba.
 * - `gravar`: envia. Exige o `escopoEsperado` que o ensaio devolveu.
 */
export interface ArgsCriacao {
  modo: 'ensaio' | 'gravar';
  hostEsperado: string;
  /** Texto cru lido pelo ensaio; a aba compara por igualdade antes de cada item. */
  escopoEsperado: EscopoBruto | null;
  itens: ItemACriar[];
  limites: LimitesCriacao;
}

/**
 * - `criado`: o Eproc aceitou e a releitura achou o item.
 * - `jaExistia`: já estava na unidade, nada foi enviado.
 * - `falhou`: o Eproc recusou este item (com o motivo, quando ele disse).
 * - `naoConfirmado`: foi enviado, mas a releitura não o achou. Nunca se repete
 *   sozinho: quem decide é a pessoa, depois de olhar a unidade.
 * - `naoTentado`: o lote parou antes de chegar nele.
 */
export type StatusExecucao = 'criado' | 'jaExistia' | 'falhou' | 'naoConfirmado' | 'naoTentado';

export interface ResultadoItem {
  chave: string;
  status: StatusExecucao;
  motivo?: string;
}

export interface ProgressoCriacao {
  feitos: number;
  total: number;
  /** Sigla do item em andamento. */
  atual?: string;
}

export interface RetornoCriacao {
  /** Escopo cru da aba, lido da listagem (é o que o ensaio devolve ao app). */
  escopo: EscopoBruto | null;
  /** O formulário de cadastro tem os campos esperados. Só medido quando há algo a criar. */
  formularioOk?: boolean;
  resultados: ResultadoItem[];
  /** O lote começou e parou no meio (sessão, permissão, unidade trocada, falhas seguidas). */
  interrompido?: string;
  /** Nada começou: tela errada, unidade diferente, host não permitido. */
  erro?: string;
}

const EscopoBrutoSchema = z.object({
  perfilTexto: z.string().nullable(),
  unidadeTexto: z.string().nullable(),
  unidadeTitle: z.string().nullable(),
});

const ResultadoItemSchema = z.object({
  chave: z.string(),
  status: z.enum(['criado', 'jaExistia', 'falhou', 'naoConfirmado', 'naoTentado']),
  motivo: z.string().optional(),
});

export const RetornoCriacaoSchema = z.object({
  escopo: EscopoBrutoSchema.nullable(),
  formularioOk: z.boolean().optional(),
  resultados: z.array(ResultadoItemSchema),
  interrompido: z.string().optional(),
  erro: z.string().optional(),
});

export const ProgressoCriacaoSchema = z.object({
  feitos: z.number(),
  total: z.number(),
  atual: z.string().optional(),
});

/** Valida o que a aba devolveu. `null` quando a forma não é a esperada. */
export function lerRetornoCriacao(bruto: unknown): RetornoCriacao | null {
  const r = RetornoCriacaoSchema.safeParse(bruto);
  return r.success ? r.data : null;
}

export function lerProgressoCriacao(bruto: unknown): ProgressoCriacao | null {
  const r = ProgressoCriacaoSchema.safeParse(bruto);
  return r.success ? r.data : null;
}
