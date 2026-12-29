import type { Aceite } from './compararVarias';
import type { Mudanca, TipoPeca } from './comparacao';
import type { Plano } from './plano';

/* Uma comparação em andamento, para continuar depois (decisoes.md#D-61). */

export type Decisao = 'aceita' | 'recusada' | 'discutir';

export interface DecisaoGuardada {
  decisao: Decisao;
  aceite?: Aceite | undefined;
  /** O que estava na tela ao decidir. Mudou, a decisão não vale mais. */
  assinatura: string;
}

export interface PropostaGuardada {
  id: string;
  autor: string;
  plano: Plano;
  /** Cópia de que partiu, guardada aqui porque o app só mantém as últimas. */
  enviado?: { em: string; plano: Plano } | undefined;
}

/** Como a proposta de cada pessoa ficou num item já aplicado. */
export type Destino = 'aceita' | 'parte' | 'outra';

export interface MudancaAplicada {
  /** Igual em tudo o que foi aplicado de uma vez: é o que o desfazer usa. */
  em: string;
  chave: string;
  nome: string;
  tipo: TipoPeca;
  /** O que cada pessoa propôs: uma pode querer mudar e outra, retirar. */
  sentidos: Record<string, Mudanca['sentido']>;
  destinos: Record<string, Destino>;
}

export interface ComparacaoGuardada {
  planoId: string;
  propostas: PropostaGuardada[];
  /** `auto`: cada proposta contra a cópia de que partiu; `hoje`; ou o id de uma cópia. */
  base: string;
  decisoes: Record<string, DecisaoGuardada>;
  /** Por item, para quem propôs. */
  comentarios: Record<string, string>;
  aplicadas: MudancaAplicada[];
}

export const BASE_AUTO = 'auto';
export const BASE_HOJE = 'hoje';

export const comparacaoVazia = (planoId: string): ComparacaoGuardada => ({
  planoId,
  propostas: [],
  base: BASE_AUTO,
  decisoes: {},
  comentarios: {},
  aplicadas: [],
});
