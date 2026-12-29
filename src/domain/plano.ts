import type { RefOutroPlano } from './atalhos';
import type { DefinicaoFlag } from './flags';
import type { EdgeData } from './edges';
import type { GrupoLocalizadores } from './grupos';
import type { EntradaEvento, NotaQuadro } from './quadro';
import type { RegraSemMover } from './regrasSemMover';
import type { Retirada } from './retiradas';

/**
 * Versão do schema do plano. Toda persistência (localStorage, JSON exportado)
 * carrega esse número.
 *
 * v2 trouxe as flags customizáveis (decisoes.md#D-22); v3 tirou a regra de
 * ATP/Preferência de dentro da aresta e a transformou em recurso dela
 * (decisoes.md#D-24); v4 refez a regra de ATP à imagem da tela de cadastro do
 * Eproc (decisoes.md#D-27). As migrações moram em `infra/storage/migracoes.ts` e
 * são aplicadas dentro do próprio `PlanoSchema`, para que todo call site as
 * herde — inclusive o `loadPlano`, que manda para a quarentena tudo que não
 * valida.
 */
export const SCHEMA_VERSION = 4 as const;

export type SchemaVersion = typeof SCHEMA_VERSION;

export interface Position {
  x: number;
  y: number;
}

/**
 * Uma **ação preferencial planejada**: o usuário diz que a preferência `nome`
 * deve atuar neste localizador. É plano, não fato — o fato é o que a
 * sincronização traz da unidade (`AcaoPreferencialUnidade`), e o painel mostra
 * os dois lado a lado (decisoes.md#D-28).
 *
 * Mora no **nó**, e não na aresta, porque o vínculo do Eproc é entre a
 * preferência e o localizador onde ela aparece. A preferência que *move* o
 * processo para outro localizador continua sendo recurso da aresta (D-24).
 */
export interface AcaoPreferencialPlanejada {
  id: string;
  /** Nome da preferência, como no Eproc. */
  nome: string;
  /** Marcado quando o vínculo já foi feito no Eproc. */
  ja_criado: boolean;
}

export interface LocalizadorData {
  nome: string;
  descricao?: string;
  observacao?: string;
  /** Marcado quando o localizador já existe no Eproc. */
  ja_criado: boolean;
  /** Existe no Eproc com outro nome ou descrição: o que alterar lá (ver `Subitem.alterar`). */
  alterar?: string;
  /**
   * `true` quando o nome veio do catálogo e é um localizador **padrão do
   * Eproc**. Diferente de `ja_criado`, não é escolha do usuário: é fato sobre o
   * catálogo, e some quando o nome é editado à mão (decisoes.md#D-23).
   *
   * Opcional, e por isso aditivo — planos v2 sem o campo seguem validando, sem
   * migração.
   */
  sistema?: boolean;
  /**
   * Ids das flags do plano que valem neste localizador. Id sem definição
   * correspondente é ignorado na renderização, não é erro: outra aba pode ter
   * apagado a definição entre um render e outro.
   */
  flags: string[];
  /**
   * Ações preferenciais planejadas para este localizador (decisoes.md#D-28).
   * Opcional, e por isso aditivo — planos sem o campo seguem validando, sem
   * migração, como o `sistema` do D-23.
   */
  acoesPreferenciais?: AcaoPreferencialPlanejada[];
  /**
   * Presente quando o nó é um **atalho** para outro localizador do plano — o id
   * do alvo (decisoes.md#D-30). Atalho não tem nome próprio nem entra no
   * checklist; opcional, sem migração.
   */
  atalhoPara?: string;
  /**
   * Presente quando o nó é um **atalho para outro plano** — a mudança de fluxo
   * (decisoes.md#D-40). Como o `atalhoPara`, sem nome próprio e fora do
   * checklist; a seta que chega nele entra com o plano de destino no nome.
   * Opcional, sem migração.
   */
  atalhoOutroPlano?: RefOutroPlano;
  /**
   * Regras de ATP que não movem o processo, penduradas aqui em vez de virarem
   * seta para um destino de descarte (decisoes.md#D-38). Opcional, sem migração.
   */
  regrasSemMover?: RegraSemMover[];
}

export interface Localizador {
  id: string;
  position: Position;
  data: LocalizadorData;
}

/**
 * Aresta entre dois localizadores. Os campos `sourceHandle`/`targetHandle`
 * existem porque ReactFlow os usa para determinar de qual alça (handle) a
 * conexão sai/entra; o domain os preserva como strings opacas, sem importar
 * tipos de ReactFlow.
 */
export interface Edge {
  id: string;
  source: string;
  target: string;
  sourceHandle?: string | null;
  targetHandle?: string | null;
  data: EdgeData;
}

/** Modo visual do canvas: `organic` = curvas Bézier; `sharp` = step ortogonal. */
export type FlowMode = 'organic' | 'sharp';

/**
 * Como o canvas desenha as setas, para todo plano. O modo orgânico saiu da tela
 * por simplicidade visual (out/2026); o `flowMode` gravado em cada plano
 * continua existindo e validando, só não é mais lido para desenhar nem pode ser
 * trocado. Voltar com a escolha é ler o campo de novo e devolver o alternador ao
 * cabeçalho.
 */
export const FLOW_MODE_DESENHO: FlowMode = 'sharp';

/**
 * Plano completo — unidade de persistência. É o que vai pro localStorage e
 * pro JSON exportado.
 *
 * `exportedAt` é metadado opcional preenchido só na exportação para arquivo.
 */
export interface Plano {
  version: SchemaVersion;
  planoNome: string;
  flowMode: FlowMode;
  /**
   * Definições das flags deste plano. Moram aqui, e não numa chave global do
   * navegador, porque o plano é a unidade de compartilhamento: exportado ou
   * sincronizado por lotação, ele chega no colega com os mesmos chips
   * (decisoes.md#D-22).
   */
  flags: DefinicaoFlag[];
  nodes: Localizador[];
  edges: Edge[];
  /**
   * Molduras que organizam o desenho (decisoes.md#D-31). Opcional e ausente
   * quando não há nenhuma, para que plano sem grupo não mude de forma.
   */
  grupos?: GrupoLocalizadores[];
  /** Notas do quadro (decisoes.md#D-38). Ausente quando não há nenhuma. */
  notas?: NotaQuadro[];
  /**
   * Entradas por evento — origem das regras de origem "Nenhum" (D-38). As
   * setas que saem delas são arestas comuns, com `source` no id da entrada.
   */
  entradas?: EntradaEvento[];
  /** O que saiu do plano e falta desativar no Eproc (decisoes.md#D-59). Ausente quando não há. */
  retiradas?: Retirada[];
  exportedAt?: string;
}
