import {
  camposDiferentes,
  existeNoEproc,
  pecasDoPlano,
  type LocalizadorData,
  type Peca,
  type Plano,
  type Retirada,
  type Subitem,
} from '@/domain';
import { diffLinhas, linhasDoCampo, rotuloCampo } from './textos';

/* ============================================================================
 * O QUE FAZER NO EPROC DEPOIS DE APLICAR (decisoes.md#D-59)
 *
 * Compara o plano de antes com o de depois, sem olhar as decisões: o que já
 * existe no Eproc e mudou é para alterar; o que existe lá e saiu daqui, para
 * desativar. O que entrou já nasce por criar.
 * ========================================================================== */

/** Anotações do plano, que o Eproc não tem. */
const SO_DO_PLANO = new Set(['setores', 'observacao', 'observacoes', 'acoesPreferenciais', 'categoria']);

const importaNoEproc = (p: Peca, campo: string) =>
  !SO_DO_PLANO.has(campo) && (p.tipo === 'localizador' || campo !== 'descricao');

/** Um só valor de cada lado se lê melhor como troca. */
const DE_VALOR_UNICO = new Set(['nome', 'descricao']);

function linhaDoCampo(antes: Peca, depois: Peca, campo: string): string {
  const a = linhasDoCampo(antes, campo);
  const b = linhasDoCampo(depois, campo);
  if (DE_VALOR_UNICO.has(campo)) return `${rotuloCampo(campo)}: de "${a[0] ?? ''}" para "${b[0] ?? ''}"`;
  const dif = diffLinhas(a, b);
  const partes = [
    ...dif.filter((l) => l.sinal === '-').map((l) => `tirar "${l.texto}"`),
    ...dif.filter((l) => l.sinal === '+').map((l) => `pôr "${l.texto}"`),
  ];
  return `${rotuloCampo(campo)}: ${partes.join('; ') || 'conferir com o plano'}`;
}

interface Estado {
  existe: boolean;
  /** Alteração anterior ainda por fazer: a nova se soma a ela. */
  pendente?: string | undefined;
}

function estadoDe(x: { ja_criado: boolean; alterar?: string } | undefined): Estado {
  if (!x) return { existe: false };
  return { existe: existeNoEproc(x), pendente: x.ja_criado ? undefined : x.alterar };
}

export function comPendencias(antes: Plano, depois: Plano): Plano {
  const a = pecasDoPlano(antes);
  const b = pecasDoPlano(depois);
  const dadosDe = (p: Peca): Subitem | LocalizadorData | undefined =>
    p.recurso ?? antes.nodes.find((n) => n.id === p.nos[0])?.data;

  const alterar = new Map<string, string>();
  for (const [chave, novo] of b) {
    const velho = a.get(chave);
    if (!velho || novo.tipo === 'transicao') continue;
    const { existe, pendente } = estadoDe(dadosDe(velho));
    if (!existe) continue;
    const linhas = camposDiferentes(velho, novo)
      .filter((c) => importaNoEproc(novo, c))
      .map((c) => linhaDoCampo(velho, novo, c));
    // A seta foi religada: a regra não mudou de texto, mas muda de lugar.
    const [de, para] = [a.get(`seta:${velho.aresta}`), b.get(`seta:${novo.aresta}`)];
    if (novo.recurso && de && para) {
      const pontas = camposDiferentes(de, para).filter((c) => c === 'de' || c === 'para');
      linhas.push(...pontas.map((c) => linhaDoCampo(de, para, c)));
    }
    if (linhas.length) alterar.set(chave, [pendente, ...linhas].filter(Boolean).join('\n'));
  }

  const marcar = <T extends { ja_criado: boolean; alterar?: string }>(x: T, chave: string): T => {
    const texto = alterar.get(chave);
    return texto === undefined ? x : { ...x, ja_criado: false, alterar: texto };
  };
  const nodes = depois.nodes.map((n) => {
    const data = n.data.sistema ? n.data : marcar(n.data, `loc:${n.id}`);
    const regras = data.regrasSemMover?.map((r) => marcar(r, `pend:${n.id}:${r.id}`));
    return { ...n, data: regras ? { ...data, regrasSemMover: regras } : data };
  });
  const edges = depois.edges.map((e) => ({
    ...e,
    data: { ...e.data, subitems: e.data.subitems.map((s) => marcar(s, `rec:${e.id}:${s.id}`)) },
  }));

  const { retiradas: anteriores = [], ...resto } = depois;
  const novas = retiradasEntre(antes, depois, a, b);
  const retiradas = [
    // As feitas já cumpriram o papel; a peça que voltou ao plano não sai mais.
    ...anteriores.filter((r) => !r.feito && !b.has(r.id) && !novas.some((n) => n.id === r.id)),
    ...novas,
  ];
  return { ...resto, nodes, edges, ...(retiradas.length ? { retiradas } : {}) };
}

function retiradasEntre(
  antes: Plano,
  depois: Plano,
  a: ReadonlyMap<string, Peca>,
  b: ReadonlyMap<string, Peca>,
): Retirada[] {
  const nomes = new Set(depois.nodes.map((n) => n.data.nome.trim()));
  const out: Retirada[] = [];
  for (const [chave, p] of a) {
    if (b.has(chave) || p.tipo === 'transicao') continue;
    if (p.tipo === 'localizador') {
      const data = antes.nodes.find((n) => n.id === p.nos[0])?.data;
      // Outra cópia do mesmo localizador continua no plano.
      if (!data || data.sistema || !existeNoEproc(data) || nomes.has(p.nome.trim())) continue;
      out.push({ id: chave, tipo: 'localizador', nome: p.nome, contexto: 'confira se outro plano usa', feito: false });
    } else if (p.recurso && existeNoEproc(p.recurso)) {
      const n = p.recurso.eprocAtp;
      out.push({
        id: chave,
        tipo: p.tipo,
        nome: p.nome,
        contexto: p.destino ? `${p.origem} → ${p.destino}` : p.origem,
        ...(n === undefined ? {} : { eprocAtp: n }),
        feito: false,
      });
    }
  }
  for (const n of antes.nodes) {
    const agora = depois.nodes.find((x) => x.id === n.id)?.data.acoesPreferenciais ?? [];
    for (const acao of n.data.acoesPreferenciais ?? []) {
      if (!acao.ja_criado || agora.some((x) => x.nome.trim() === acao.nome.trim())) continue;
      out.push({ id: `acao:${n.id}:${acao.id}`, tipo: 'acao', nome: acao.nome, contexto: n.data.nome, feito: false });
    }
  }
  return out;
}
