import { ehLocalizadorACriar, type CatalogoUnidade, type RefOutroPlano } from '@/domain';
import { tamanhoNoEproc } from '@/infra/eproc/codificacaoEproc';
import { semDecoracao } from '@/infra/eproc/nomeLocalizador';
import { LIMITE_TEXTO_LOCALIZADOR, type ItemACriar } from '@/infra/eproc/tiposCriacao';

/**
 * Do plano à lista do que "criar na unidade" vai propor (decisoes.md#D-49).
 *
 * Função pura: lê os nós do plano e o catálogo da última sincronização e diz, de
 * cada localizador, se **vai criar**, se **já existe** na unidade, se o usuário
 * **já o marcou como criado** sem o catálogo confirmar, ou se está **bloqueado**
 * (e por quê). É a prévia: nada é enviado por aqui.
 *
 * O catálogo pode estar velho, e é só uma primeira opinião: a aba confere de novo,
 * ao vivo, antes de gravar qualquer coisa (`coletor/criarLocalizadores.ts`).
 */

export type EstadoPrevia = 'criar' | 'jaExiste' | 'jaMarcado' | 'bloqueado';

export interface ItemPlanejado {
  item: ItemACriar;
  estado: EstadoPrevia;
  /** Por que está bloqueado, ou o aviso de "marcado como criado, mas a unidade não tem". */
  motivo?: string;
  /** Todos os nós do plano que são este localizador (cópias, D-30). */
  nodeIds: string[];
}

export interface PlanoDeCriacao {
  itens: ItemPlanejado[];
  /** Sem catálogo da unidade não há o que comparar: tudo fica bloqueado. */
  semCatalogo: boolean;
}

interface NoPlano {
  id: string;
  data: {
    nome: string;
    descricao?: string;
    ja_criado: boolean;
    alterar?: string;
    sistema?: boolean;
    atalhoPara?: string;
    atalhoOutroPlano?: RefOutroPlano;
  };
}

const pareceIgual = (a: string, b: string): boolean => a.trim() === b.trim();

export function planejarCriacao(
  nodes: readonly NoPlano[],
  catalogo: CatalogoUnidade | null,
): PlanoDeCriacao {
  const naUnidade = new Set((catalogo?.localizadores ?? []).map((l) => semDecoracao(l.sigla)));
  const semCatalogo = catalogo === null;

  // Cópias do mesmo localizador (a régua do catálogo, D-25) viram um item só.
  const grupos = new Map<string, NoPlano[]>();
  const semNome: NoPlano[] = [];
  for (const n of nodes) {
    if (!ehLocalizadorACriar(n)) continue;
    const chave = semDecoracao(n.data.nome);
    if (!chave) {
      semNome.push(n);
      continue;
    }
    grupos.set(chave, [...(grupos.get(chave) ?? []), n]);
  }

  const itens: ItemPlanejado[] = [];

  for (const n of semNome) {
    itens.push({
      item: { tipo: 'localizador', chave: `sem-nome:${n.id}`, sigla: '', nome: '' },
      estado: 'bloqueado',
      motivo: 'Localizador sem nome.',
      nodeIds: [n.id],
    });
  }

  for (const [chave, nos] of grupos) {
    const primeiro = nos[0] as NoPlano;
    const nome = primeiro.data.nome.trim();
    const descricao = nos.map((n) => n.data.descricao?.trim()).find((d) => !!d);
    const item: ItemACriar = {
      tipo: 'localizador',
      chave,
      sigla: nome,
      nome,
      ...(descricao ? { descricao } : {}),
    };
    const nodeIds = nos.map((n) => n.id);

    const diferente = nos.find((n) => !pareceIgual(n.data.nome, nome));
    let bloqueio: string | undefined;
    if (semCatalogo) {
      bloqueio = 'Sincronize com a unidade antes: sem a lista do Eproc não dá para saber o que já existe.';
    } else if (diferente) {
      bloqueio = `O plano tem nomes parecidos para o mesmo localizador (“${nome}” e “${diferente.data.nome.trim()}”). Deixe um só.`;
    } else if (nome.includes("'")) {
      bloqueio = 'O Eproc não aceita apóstrofo no nome nem na sigla.';
    } else if (tamanhoNoEproc(nome) > LIMITE_TEXTO_LOCALIZADOR) {
      bloqueio = `Passa de ${LIMITE_TEXTO_LOCALIZADOR} caracteres no Eproc (emoji conta mais de um).`;
    }

    if (bloqueio) {
      itens.push({ item, estado: 'bloqueado', motivo: bloqueio, nodeIds });
    } else if (nos.some((n) => n.data.alterar !== undefined && !n.data.ja_criado) && !naUnidade.has(chave)) {
      // Criar daria dois na unidade: o de nome antigo e este (decisoes.md#D-59).
      itens.push({
        item,
        estado: 'bloqueado',
        motivo: 'Já existe no Eproc com outro nome ou descrição. Altere lá, como está no checklist.',
        nodeIds,
      });
    } else if (naUnidade.has(chave)) {
      itens.push({ item, estado: 'jaExiste', nodeIds });
    } else if (nos.some((n) => n.data.ja_criado)) {
      itens.push({
        item,
        estado: 'jaMarcado',
        motivo: 'Está marcado como já criado, mas a unidade sincronizada não o tem. Sincronize de novo, ou desmarque.',
        nodeIds,
      });
    } else {
      itens.push({ item, estado: 'criar', nodeIds });
    }
  }

  return { itens, semCatalogo };
}

/** Os que seguem para a aba: só o que está marcado para criar. */
export function itensParaCriar(plano: PlanoDeCriacao, escolhidos: ReadonlySet<string>): ItemACriar[] {
  return plano.itens
    .filter((p) => p.estado === 'criar' && escolhidos.has(p.item.chave))
    .map((p) => p.item);
}
