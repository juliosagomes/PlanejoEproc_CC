/**
 * Primeiro import das páginas do espelho: instala o `chrome` falso e, na
 * primeira visita (ou com `?zerar=1`), grava o plano de demonstração.
 *
 * A semente usa as **próprias funções de `infra/storage`** — `importarPlano`,
 * `saveSetores`, `savePainel` —, rodando contra um armazenamento em memória no
 * escopo do modo local, e depois copia as chaves para o `chrome.storage.local`
 * falso. Assim as chaves e os formatos são exatamente os que a extensão grava,
 * sem nada escrito à mão aqui.
 *
 * Parâmetros de endereço (todos opcionais):
 *   ?zerar=1        apaga tudo e volta ao plano de demonstração
 *   ?vazio=1        com zerar, começa sem plano nenhum (como uma instalação nova)
 *   ?tema=claro     ou escuro; grava a preferência, como o botão do app
 *   ?tutorial=1     o tutorial de 8 telas abre de novo ao entrar no modo local
 */
import demoPlano from '../loja/exemplos/demo-vara-civel.json';
import demoUnidade from '../loja/exemplos/demo-unidade.json';
import { setStorageBackend, type StorageLike } from '@/infra/plataforma/storageLike';
import {
  importarPlano,
  PlanoSchema,
  savePainel,
  saveSetores,
  setEscopo,
  SetoresUnidadeSchema,
} from '@/infra/storage';
import { PainelUnidadeSchema } from '@/infra/storage/schema';
import { saveTema } from '@/infra/storage/tema';
import { limparTutorialVisto, marcarTutorialVisto } from '@/infra/storage/tutorial';
import { areas, instalarChromeFalso } from './chromeFalso';

const MARCA_SEMENTE = 'planejoeproc-espelho:semeado';

function memoria(inicial: Record<string, unknown>): StorageLike & { mapa: Map<string, string> } {
  const mapa = new Map<string, string>();
  for (const [k, v] of Object.entries(inicial)) if (typeof v === 'string') mapa.set(k, v);
  return {
    mapa,
    getItem: (k) => mapa.get(k) ?? null,
    setItem: (k, v) => void mapa.set(k, v),
    removeItem: (k) => void mapa.delete(k),
  };
}

/** Roda `fn` com as funções de `infra/storage` gravando em memória; devolve o resultado. */
function gravarComInfra(base: Record<string, unknown>, fn: () => void): Record<string, unknown> {
  const mem = memoria(base);
  setStorageBackend(mem);
  setEscopo({ tipo: 'local' });
  try {
    fn();
  } finally {
    setEscopo(null);
    setStorageBackend(null);
  }
  return { ...base, ...Object.fromEntries(mem.mapa) };
}

function semear(vazio: boolean): Record<string, unknown> {
  return gravarComInfra({ [MARCA_SEMENTE]: new Date().toISOString() }, () => {
    marcarTutorialVisto();
    saveTema('claro');
    if (vazio) return;
    saveSetores(SetoresUnidadeSchema.parse(demoUnidade.setores));
    savePainel(PainelUnidadeSchema.parse(demoUnidade.painel));
    importarPlano(PlanoSchema.parse(demoPlano));
  });
}

const params = new URLSearchParams(window.location.search);
instalarChromeFalso();

let local = areas.local.instantaneo();
if (params.get('zerar') === '1' || !(MARCA_SEMENTE in local)) {
  areas.sync.substituirSemAviso({});
  local = semear(params.get('vazio') === '1');
}

const tema = params.get('tema');
if (tema === 'claro' || tema === 'escuro' || params.get('tutorial') === '1') {
  local = gravarComInfra(local, () => {
    if (tema === 'claro' || tema === 'escuro') saveTema(tema);
    if (params.get('tutorial') === '1') limparTutorialVisto();
  });
}
areas.local.substituirSemAviso(local);
