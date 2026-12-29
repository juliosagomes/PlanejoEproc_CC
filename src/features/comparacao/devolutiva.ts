import type { ComparacaoGuardada, Destino, ItemComparado, Mudanca, MudancaAplicada } from '@/domain';
import { destinosDoAceite, type Decisoes } from './decisoes';
import { SENTIDO, TIPO_LABEL, nomeDaMudanca } from './textos';

/* O que responder a cada pessoa que propôs (decisoes.md#D-61). */

type Situacao = Destino | 'recusada' | 'discutir' | 'aberta';

const TITULO: Record<Situacao, string> = {
  aceita: 'Aceitas',
  parte: 'Aceitas em parte',
  outra: 'Adotada outra versão',
  recusada: 'Não aceitas',
  discutir: 'Para conversarmos',
  aberta: 'Ainda sem decisão',
};
const ORDEM = Object.keys(TITULO) as Situacao[];

interface Resumo extends Pick<MudancaAplicada, 'chave' | 'nome' | 'tipo'> {
  sentido: Mudanca['sentido'];
}

const resumir = (i: ItemComparado, propostaId: string): Resumo => ({
  chave: i.chave,
  nome: nomeDaMudanca(i),
  tipo: i.tipo,
  // O que esta pessoa propôs, e não o resumo de todas.
  sentido: i.versoes.find((v) => v.propostas.includes(propostaId))?.m.sentido ?? i.sentido,
});

export const mudancaAplicada = (item: ItemComparado, em: string, destinos: Record<string, Destino>): MudancaAplicada => ({
  em,
  chave: item.chave,
  nome: nomeDaMudanca(item),
  tipo: item.tipo,
  sentidos: Object.fromEntries(item.versoes.flatMap((v) => v.propostas.map((p) => [p, v.m.sentido]))),
  destinos,
});

export function devolutivaDe(
  propostaId: string,
  planoNome: string,
  c: Pick<ComparacaoGuardada, 'aplicadas' | 'comentarios'>,
  itens: readonly ItemComparado[],
  decisoes: Decisoes,
): string {
  const por = new Map<Situacao, Resumo[]>();
  const por1 = (s: Situacao, r: Resumo) => por.set(s, [...(por.get(s) ?? []), r]);
  for (const a of c.aplicadas) {
    const destino = a.destinos[propostaId];
    if (destino) por1(destino, { ...a, sentido: a.sentidos[propostaId] ?? 'muda' });
  }
  for (const item of itens) {
    if (!item.versoes.some((v) => v.propostas.includes(propostaId))) continue;
    const r = decisoes.get(item.chave);
    const situacao: Situacao = !r
      ? 'aberta'
      : r.decisao === 'aceita'
        ? ((r.aceite && destinosDoAceite(item, r.aceite)[propostaId]) ?? 'aberta')
        : r.decisao;
    por1(situacao, resumir(item, propostaId));
  }
  const linha = (r: Resumo) => {
    const comentario = c.comentarios[r.chave]?.trim();
    const texto = `- ${TIPO_LABEL[r.tipo]} "${r.nome}" (${SENTIDO[r.sentido].nome.toLowerCase()})`;
    return comentario ? `${texto}\n  ${comentario.replace(/\n/g, '\n  ')}` : texto;
  };
  const blocos = ORDEM.flatMap((s) => {
    const l = por.get(s);
    return l ? [`${TITULO[s]}:\n${l.map(linha).join('\n')}`] : [];
  });
  return [`Suas propostas para o plano "${planoNome || 'sem título'}"`, ...blocos].join('\n\n');
}
