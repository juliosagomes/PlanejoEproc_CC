// Gera o plano de demonstração usado nas capturas da loja e na divulgação.
// Uso: node loja/exemplos/gerar-demo.mjs  →  loja/exemplos/demo-vara-civel.json e demo-unidade.json
//
// Unidade fictícia ("Vara Cível"), desenhada em faixas alinhadas: cada grupo é
// um trecho curto do fluxo, como o usuário organiza os planos dele.
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const aqui = dirname(fileURLToPath(import.meta.url));

const EV = { cumprido: '20050', negativo: '82100180', decorrido: '40400449' };
const PET = { contestacao: '35', replica: '65', peticao: '52' };

const SETORES = [
  { id: 'setor-prazos', code: 'P', label: 'Prazos', cor: 3 },
  { id: 'setor-secretaria', code: 'S', label: 'Secretaria', cor: 1 },
  { id: 'setor-gabinete', code: 'G', label: 'Gabinete', cor: 6 },
  { id: 'flag-espera', code: 'E', label: 'Espera', cor: 2 },
  { id: 'flag-fixo', code: 'F', label: 'Fixo de fluxo', cor: 4 },
];

const nos = [];
const no = (id, nome, x, y, setor, criado = true, descricao) =>
  nos.push({
    id,
    position: { x, y },
    data: { nome, ja_criado: criado, flags: [setor], ...(descricao ? { descricao } : {}) },
  });

const arestas = [];
let seq = 0;
const regra = (nome, numero, criado, trigger, extra = {}) => ({
  id: `si-${++seq}`,
  categoria: 'Regra de ATP',
  nome,
  ja_criado: criado,
  ...(numero ? { eprocAtp: numero } : {}),
  atp: { implantar: true, comportamentoOrigem: '0', trigger, ...extra },
});
const modelo = (nome, criado) => ({ id: `si-${++seq}`, categoria: 'Modelo', nome, ja_criado: criado });
/* Filtro "Prazo": o "Decorrido prazo" também sai quando vence o prazo de
 * outra parte; a regra só deve agir no prazo que o evento fechou, do réu. */
const PRAZO_FECHADO_POLO_PASSIVO = { selPrazoMultiplo: { selPrazoMultiplo: ['15'] } };
/* Nas provas as duas partes são intimadas: a regra espera não haver prazo
 * aberto em nenhum dos polos (conector "E" entre as opções). */
const SEM_PRAZO_ABERTO_DOS_DOIS_POLOS = { selPrazoMultiplo: { selPrazoMultiplo: ['12', '11'] } };
const pref = (nome, tipo, criado, acao) => ({
  id: `si-${++seq}`,
  categoria: 'Preferência',
  nome,
  ja_criado: criado,
  pref: { implantar: true, tipo, ...(acao ? { acao } : {}) },
});
const seta = (id, source, target, kind, resumo, subitems = [], dobra) =>
  arestas.push({
    id,
    source,
    target,
    data: { kind, resumo, observacao: '', subitems, ...(dobra ? { dobra } : {}) },
  });
// Atalho (D-30): representa outro localizador do mesmo plano, sem nome próprio.
const atalho = (id, para, x, y) =>
  nos.push({ id, position: { x, y }, data: { nome: '', ja_criado: false, flags: [], atalhoPara: para } });

/* ---- Faixa 1: citação e contestação ---- */
no('a1', '[CIT] Ag. Cumprimento do Mandado', 40, 92, 'setor-prazos');
no('a2', 'Ag. Contestação', 400, 42, 'setor-prazos');
no('a3', '[CIT] Mandado Negativo', 400, 152, 'setor-secretaria', true, 'Intimar o autor para indicar novo endereço');
seta('e-a1a2', 'a1', 'a2', 'atp', 'Mandado cumprido', [
  regra('Mandado cumprido', 12, true, { tipo: 'E', eventoIds: [EV.cumprido] }),
]);
seta('e-a1a3', 'a1', 'a3', 'atp', 'Mandado negativo', [
  regra('Mandado negativo', 13, true, { tipo: 'E', eventoIds: [EV.negativo] }),
]);

no('b1', 'Ag. Contestação', 800, 92, 'setor-prazos');
no('b2', 'Analisar Contestação', 1160, 42, 'setor-secretaria');
no('b3', 'Decorrido Prazo de Contestação', 1160, 152, 'setor-secretaria', false, 'Certificar revelia');
seta('e-b1b2', 'b1', 'b2', 'atp', 'Contestação juntada', [
  regra('Contestação juntada', 21, true, { tipo: 'P', peticaoTipoIds: [PET.contestacao] }),
]);
seta('e-b1b3', 'b1', 'b3', 'atp', 'Prazo decorrido', [
  regra('Prazo de contestação decorrido', undefined, false, { tipo: 'E', eventoIds: [EV.decorrido] }, {
    filtros: PRAZO_FECHADO_POLO_PASSIVO,
  }),
]);

/* ---- Faixa 2: réplica e gabinete ---- */
no('c1', 'Analisar Contestação', 40, 362, 'setor-secretaria');
no('c2', 'Ag. Réplica', 400, 362, 'setor-prazos');
no('c3', 'Analisar Réplica', 720, 362, 'setor-secretaria');
seta('e-c1c2', 'c1', 'c2', 'pref', 'Intimar para réplica', [
  pref('Intimar para réplica', 'Intimação', true),
  modelo('Intimação para réplica', true),
]);
seta('e-c2c3', 'c2', 'c3', 'atp', 'Réplica juntada', [
  regra('Réplica juntada', 34, true, { tipo: 'P', peticaoTipoIds: [PET.replica] }),
]);

no('d1', 'Conclusos para Decisão', 1170, 322, 'setor-gabinete');
no('d2', 'Conclusos para Sentença', 1170, 412, 'setor-gabinete');
seta('e-c3d1', 'c3', 'd1', 'pref', 'Saneamento', [
  pref('Conclusos para decisão', 'Movimentação', true),
]);
seta('e-c3d2', 'c3', 'd2', 'manual', 'Julgamento antecipado');

/* ---- Faixa 3: provas ---- */
no('e1', 'Ag. Especificação de Provas', 40, 632, 'setor-prazos');
no('e2', 'Analisar Provas', 400, 582, 'setor-secretaria');
no('e3', 'Decorrido Prazo de Provas', 400, 692, 'setor-secretaria', false);
seta('e-e1e2', 'e1', 'e2', 'atp', 'Petição juntada', [
  regra('Especificação de provas juntada', 41, true, { tipo: 'P', peticaoTipoIds: [PET.peticao] }),
]);
seta('e-e1e3', 'e1', 'e3', 'atp', 'Prazo decorrido', [
  regra('Prazo de provas decorrido', undefined, false, { tipo: 'E', eventoIds: [EV.decorrido] }, {
    filtros: SEM_PRAZO_ABERTO_DOS_DOIS_POLOS,
  }),
]);

/* ---- Volta do gabinete para as provas, por atalho ---- */
atalho('atalho-e1', 'e1', 1180, 620);
seta('e-d1-atalho-e1', 'd1', 'atalho-e1', 'manual', 'Saneamento: especificar provas', [], { desvioY: 38 });

const grupo = (id, rotulo, cor, x, y, largura, altura, membros) => ({
  id,
  rotulo,
  cor,
  position: { x, y },
  largura,
  altura,
  membros,
});

const plano = {
  version: 4,
  planoNome: 'Vara Cível · Conhecimento',
  flowMode: 'organic',
  flags: SETORES,
  nodes: nos,
  edges: arestas,
  grupos: [
    grupo('g1', 'Citação', 1, 0, 0, 672, 260, ['a1', 'a2', 'a3']),
    grupo('g2', 'Contestação', 3, 760, 0, 665, 247, ['b1', 'b2', 'b3']),
    grupo('g3', 'Réplica', 5, 0, 290, 900, 170, ['c1', 'c2', 'c3']),
    grupo('g4', 'Gabinete', 6, 1120, 290, 320, 200, ['d1', 'd2']),
    grupo('g5', 'Provas', 2, 0, 550, 680, 230, ['e1', 'e2', 'e3']),
  ],
  notas: [
    {
      id: 'nota-1',
      position: { x: 760, y: 590 },
      texto: 'Regras 21 e 34: conferir no Eproc se o filtro de classe inclui o procedimento comum.',
    },
  ],
};

const unidade = {
  setores: { version: 1, itens: SETORES },
  painel: {
    version: 1,
    grupos: [
      { id: 'gp1', nome: 'Secretaria Cível' },
      { id: 'gp2', nome: 'Gabinete' },
    ],
    filas: [
      { id: 'f1', nome: 'Contestações e réplicas a analisar', origem: 'processosPorLocalizador', setorId: 'setor-secretaria', grupoId: 'gp1', localizadores: ['Analisar Contestação', 'Analisar Réplica'], ja_criado: true },
      { id: 'f2', nome: 'Prazos decorridos', origem: 'relatorioGeral', setorId: 'setor-secretaria', grupoId: 'gp1', localizadores: ['Decorrido Prazo de Contestação', 'Decorrido Prazo de Provas'], ja_criado: false },
      { id: 'f3', nome: 'Mandados negativos', origem: 'relatorioGeral', setorId: 'setor-secretaria', grupoId: 'gp1', localizadores: ['[CIT] Mandado Negativo'], ja_criado: true },
      { id: 'f4', nome: 'Minutas de decisão e sentença', origem: 'areaMinutas', setorId: 'setor-gabinete', grupoId: 'gp2', localizadores: ['Conclusos para Decisão', 'Conclusos para Sentença'], ja_criado: true },
      { id: 'f5', nome: 'Prazos em curso', origem: 'relatorioGeral', setorId: 'setor-prazos', grupoId: 'gp1', localizadores: ['[CIT] Ag. Cumprimento do Mandado', 'Ag. Contestação', 'Ag. Réplica'], ja_criado: true },
    ],
    foraDasFilas: [],
  },
};

writeFileSync(join(aqui, 'demo-vara-civel.json'), JSON.stringify(plano, null, 2));
writeFileSync(join(aqui, 'demo-unidade.json'), JSON.stringify(unidade, null, 2));
console.log(`${nos.length} localizadores, ${arestas.length} transições`);
