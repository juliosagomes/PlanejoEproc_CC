export {
  // Escopo (silo de armazenamento por sessão)
  getEscopo,
  setEscopo,
  prefixo,
  indexKey,
  activeKey,
  planKey,
  comEscopo,
  isEscopoLocal,
  getWorkspaceId,
  getUnidadeLocalId,
  type Escopo,
} from './escopo';
export {
  // Chaves
  LEGACY_KEY,
  BACKUP_KEY_PREFIX,
  // Helpers
  getActivePlanKey,
  planoVazio,
  // Leitura
  loadPlano,
  listPlanos,
  getAtivoId,
  mesmoConteudo,
  aoCriarPlanoNoSave,
  esquecerAtivoDaAba,
  // Planos que não puderam ser lidos
  listarDanificados,
  lerCopiaDanificada,
  dispensarDanificados,
  type PlanoDanificado,
  // Escrita
  savePlano,
  sobrescreverPlano,
  setAtivo,
  criarPlano,
  importarPlano,
  importarPlanos,
  duplicarPlano,
  renomearPlano,
  excluirPlano,
  excluirTodosPlanos,
  // Debounced
  criarSavePlanoDebounced,
  type DebouncedSaver,
  type PlanIndexEntry,
  type PlansIndex,
} from './storage';
export {
  SETORES_KEY_SUFIXO,
  setoresKey,
  loadSetores,
  saveSetores,
  clearSetores,
} from './setores';
export { consolidarSetores } from './consolidarSetores';
export { loadCamera, saveCamera, type Camera } from './cameras';
export { loadConjuntos, saveConjuntos } from './conjuntos';
export { loadDestinosDescarte, saveDestinosDescarte } from './descarte';
export { loadObservacoesRegras, saveObservacoesRegras } from './observacoesRegras';
export { PAINEL_KEY_SUFIXO, painelKey, loadPainel, savePainel } from './painel';
export {
  MAPAS_INDEX_SUFIXO,
  mapasIndexKey,
  mapaKey,
  listMapas,
  loadMapa,
  saveMapa,
  excluirMapa,
} from './mapas';
export {
  ORDENS_PLANOS,
  getOrdemPlanos,
  setOrdemPlanos,
  type OrdemPlanos,
} from './ordemPlanos';
export {
  CATALOGO_KEY,
  loadCatalogoOrgao,
  saveCatalogoOrgao,
  clearCatalogoOrgao,
} from './catalogo';
export {
  ANOTACOES_KEY,
  loadAnotacoesCatalogo,
  saveAnotacoesCatalogo,
  clearAnotacoesCatalogo,
} from './anotacoesCatalogo';
export {
  CATALOGO_UNIDADE_PREFIXO,
  catalogoUnidadeKey,
  getUnidadeAtiva,
  loadCatalogoUnidade,
  loadCatalogoUnidadeAtiva,
  saveCatalogoUnidade,
  clearCatalogoUnidade,
} from './catalogoUnidade';
export {
  UNIDADES_KEY,
  lerUnidades,
  existeUnidade,
  nomeDaUnidade,
  registrarUnidade,
  renomearUnidade,
  getUnidadeAberta,
  setUnidadeAberta,
  espiarUnidade,
  contarPlanosDaUnidade,
  unidadeLigadaAoEproc,
  excluirUnidade,
} from './unidadesLocais';
export {
  PlanoSchema,
  PlanoBundleSchema,
  PLANO_BUNDLE_VERSION,
  PlanIndexEntrySchema,
  PlansIndexSchema,
  CatalogoOrgaoSchema,
  CatalogoUnidadeSchema,
  AnotacoesCatalogoSchema,
  SetoresUnidadeSchema,
  type PlanoBundle,
} from './schema';
export { esquecerComparacao, guardarComparacao, lerComparacao, reabrirAplicadas } from './comparacoes';
export { antesDeAplicar, esquecerAplicacao, guardarAntesDeAplicar, listEnvios, registrarEnvio } from './envios';
