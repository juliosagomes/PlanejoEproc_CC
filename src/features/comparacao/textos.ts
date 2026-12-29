import type { Mudanca, Peca, TipoPeca } from '@/domain';
import { COMPORTAMENTOS_ORIGEM, EFEITO_SEM_MOVER_LABEL, KIND_LABELS, OPCOES_MULTIPLOS_LOCALIZADORES } from '@/domain';
import { POLOS_PETICAO, buscarLabel } from '@/data';
import { rotuloItem } from '@/features/conjuntos/catalogos';
import { detalhesAtp, detalhesFiltros } from '@/features/checklist/detalhesAtp';
import { fraseAtp, frasePref, fraseTexto, quando } from '@/features/checklist/fraseAtp';

/* Como a comparação (decisoes.md#D-57) escreve cada peça e cada campo. */

export const TIPO_LABEL: Record<TipoPeca, string> = {
  localizador: 'Localizador',
  transicao: 'Transição',
  atp: 'Regra de ATP',
  preferencia: 'Preferência',
  recurso: 'Recurso',
};

const CAMPO_LABEL: Record<string, string> = {
  nome: 'Nome',
  setores: 'Setores',
  descricao: 'Descrição',
  observacao: 'Observação',
  observacoes: 'Observações',
  acoesPreferenciais: 'Ações preferenciais',
  kind: 'Tipo',
  de: 'Sai de',
  para: 'Vai para',
  resumo: 'Rótulo',
  categoria: 'Categoria',
  trigger: 'Quando',
  filtros: 'Só vale para',
  acoes: 'Depois, executa',
  comportamentoOrigem: 'Localizador de origem',
  outrasOrigens: 'Outras origens',
  opcaoMultiplosLocalizadores: 'Várias origens',
  outrosDestinos: 'Outros destinos',
  efeito: 'Efeito',
  destino: 'Destino',
  tira: 'Tira o localizador',
  tipoPref: 'Tipo',
  acao: 'Ação',
  minutaModo: 'Minuta com',
  minutaConteudo: 'Conteúdo da minuta',
};

export const rotuloCampo = (campo: string): string => CAMPO_LABEL[campo] ?? campo;

function linhasGatilho(p: Peca): string[] {
  const t = p.recurso?.atp?.trigger;
  if (!t) return [];
  // A frase resume listas longas ("e outros 3"), e o que mudou sumiria nela.
  if (t.tipo !== 'E' && t.tipo !== 'P' && t.tipo !== 'A') return [fraseTexto(quando(t))];
  const eventos = t.tipo === 'P' ? [] : (t.eventoIds ?? []);
  const peticoes = t.tipo === 'E' ? [] : (t.peticaoTipoIds ?? []);
  const documentos = t.tipo === 'A' ? (t.documentos ?? []) : [];
  const parte = t.tipo === 'E' ? undefined : t.restringirA;
  return [
    ...eventos.map((id) => `Evento: ${rotuloItem('eventos', id)}`),
    ...peticoes.map((id) => `Petição: ${rotuloItem('tiposPeticao', id)}`),
    ...documentos.map((id) => `Documento: ${rotuloItem('documentos', id)}`),
    ...(parte && parte !== 'Q' ? [`Só de: ${buscarLabel(POLOS_PETICAO, parte) ?? parte}`] : []),
    ...(t.tipo !== 'E' && t.entidade?.trim() ? [`Entidade: ${t.entidade.trim()}`] : []),
  ];
}

/** O valor de um campo, um item por linha. */
export function linhasDoCampo(p: Peca, campo: string): string[] {
  const v = p.valores[campo];
  const atp = p.recurso?.atp;
  const rotulo = (l: readonly { value: string; label: string }[]) => l.find((o) => o.value === v)?.label ?? String(v);
  switch (campo) {
    case 'de':
      return p.origem ? [p.origem] : [];
    case 'para':
      return p.destino ? [p.destino] : [];
    case 'kind':
      return [KIND_LABELS[v as keyof typeof KIND_LABELS] ?? String(v)];
    case 'trigger':
      return linhasGatilho(p);
    case 'filtros':
      return atp ? detalhesFiltros(atp).map((d) => `${d.label}: ${d.valor.replace(/\n/g, '; ')}`) : [];
    case 'acoes':
      return atp?.acoes ? detalhesAtp({ implantar: false, acoes: atp.acoes }).map((d) => d.valor.replace(/\n/g, '; ')) : [];
    case 'comportamentoOrigem':
      return v ? [rotulo(COMPORTAMENTOS_ORIGEM)] : [];
    case 'opcaoMultiplosLocalizadores':
      return v ? [rotulo(OPCOES_MULTIPLOS_LOCALIZADORES)] : [];
    case 'efeito':
      return v ? [EFEITO_SEM_MOVER_LABEL[v as keyof typeof EFEITO_SEM_MOVER_LABEL] ?? String(v)] : [];
    case 'minutaModo':
      return v ? [v === 'modelo' ? 'Modelo' : 'Texto padrão'] : [];
    default: {
      const itens = Array.isArray(v) ? v : [v];
      return itens.flatMap((x) => (typeof x === 'string' && x.trim() ? [x.trim()] : []));
    }
  }
}

export interface LinhaDiff {
  texto: string;
  sinal: '+' | '-' | '=';
}

/** Itens iguais que ainda aparecem um a um; acima disso, só a contagem. */
const LIMITE_IGUAIS = 5;

/** `depois` marcado contra `antes`: o que entrou, o que saiu e o que ficou. */
export function diffLinhas(antes: readonly string[], depois: readonly string[]): LinhaDiff[] {
  const iguais = depois.filter((x) => antes.includes(x));
  const visiveis = iguais.length > LIMITE_IGUAIS ? [`${iguais.length} itens iguais`] : iguais;
  return [
    ...visiveis.map((texto) => ({ texto, sinal: '=' as const })),
    ...depois.filter((x) => !antes.includes(x)).map((texto) => ({ texto, sinal: '+' as const })),
    ...antes.filter((x) => !depois.includes(x)).map((texto) => ({ texto, sinal: '-' as const })),
  ];
}

/** A peça em uma frase, para ler sem ir campo a campo. */
export function descreverPeca(p: Peca): string {
  const seta = `De ${p.origem || 'sem nome'} para ${p.destino || 'sem nome'}`;
  if (p.tipo === 'localizador') {
    const setores = linhasDoCampo(p, 'setores');
    const nome = p.nome.trim() || 'Sem nome';
    return [`${nome}, ${setores.length ? `setor ${setores.join(', ')}` : 'sem setor'}.`, ...linhasDoCampo(p, 'descricao')].join(' ');
  }
  if (p.tipo === 'atp') {
    const r = p.recurso;
    if (!r?.atp) return p.destino ? `${seta}. Regra ainda sem detalhe.` : `Em ${p.origem}. Regra ainda sem detalhe.`;
    const pend = 'efeito' in r ? { efeito: r.efeito, ...(r.tira ? { tira: r.tira } : {}) } : undefined;
    const destino = 'efeito' in r ? (r.destino ?? '') : p.destino;
    return fraseTexto(fraseAtp(r.atp, { origem: p.origem, destino, ...(pend ? { pendurada: pend } : {}) }));
  }
  if (p.tipo === 'preferencia') return `${seta}. ${fraseTexto(frasePref(p.recurso?.pref))}`.trim();
  if (p.tipo === 'recurso') return `${p.recurso?.categoria ?? 'Recurso'}. ${seta}.`;
  return `${seta}, ${linhasDoCampo(p, 'kind')[0] ?? ''}.`;
}

export const pecaDe = (m: Mudanca): Peca | undefined => m.hoje ?? m.enviado ?? m.proposta;

export function nomeDaPeca(p: Peca): string {
  const n = p.recurso?.eprocAtp;
  const nome = p.nome.trim() || (p.tipo === 'transicao' ? `${p.origem || 'sem nome'} → ${p.destino || 'sem nome'}` : 'Sem nome');
  return n === undefined ? nome : `Regra ${n} · ${nome}`;
}

export function nomeDaMudanca(m: Mudanca): string {
  const p = pecaDe(m);
  return p ? nomeDaPeca(p) : '';
}

export const SENTIDO = {
  entra: { sinal: '+', nome: 'Entra' },
  muda: { sinal: '±', nome: 'Muda' },
  sai: { sinal: '−', nome: 'Sai' },
} as const;
