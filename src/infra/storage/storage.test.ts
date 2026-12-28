import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SCHEMA_VERSION, type Plano } from '@/domain';
import { setEscopo } from './escopo';
import {
  BACKUP_KEY_PREFIX,
  LEGACY_KEY,
  aoCriarPlanoNoSave,
  criarPlano,
  criarSavePlanoDebounced,
  dispensarDanificados,
  duplicarPlano,
  esquecerAtivoDaAba,
  excluirPlano,
  excluirTodosPlanos,
  getActivePlanKey,
  getAtivoId,
  importarPlano,
  importarPlanos,
  lerCopiaDanificada,
  listarDanificados,
  listPlanos,
  loadPlano,
  planoVazio,
  renomearPlano,
  savePlano,
  setAtivo,
  sobrescreverPlano,
} from './storage';

/**
 * Chaves do modo local, escritas à mão de propósito: são as mesmas de antes
 * do conceito de escopo existir. Se alguém mudar o prefixo, estes testes
 * quebram — que é exatamente o alarme desejado, porque isso deixaria os
 * planos já salvos dos usuários inacessíveis.
 */
const INDEX_KEY = 'planejoeproc:plans:index';
const ACTIVE_KEY = 'planejoeproc:plans:active';

function getPlanKey(id: string): string {
  return `planejoeproc:plan:${id}`;
}

function planoExemplo(nome = 'Plano de teste'): Plano {
  return {
    version: SCHEMA_VERSION,
    planoNome: nome,
    flowMode: 'organic',
    flags: [{ id: 'flag-espera', code: 'E', label: 'Espera', cor: 2 }],
    nodes: [
      {
        id: 'n-1',
        position: { x: 100, y: 200 },
        data: {
          nome: 'Aguardando despacho',
          descricao: 'fila de processos prontos para o juiz',
          ja_criado: false,
          flags: ['flag-espera'],
        },
      },
    ],
    edges: [
      {
        id: 'e-1',
        source: 'n-1',
        target: 'n-1',
        data: {
          kind: 'atp',
          resumo: 'autoavanço',
          observacao: '',
          subitems: [
            {
              id: 'si-0',
              categoria: 'Regra de ATP',
              nome: 'ATP de teste',
              ja_criado: false,
              // Um valor de cada forma que `ValorCampo` admite — texto, número,
              // booleano, lista de códigos e lista de objetos —, para que o
              // round-trip cubra o `z.record` dos parâmetros e dos filtros.
              atp: {
                implantar: true,
                comportamentoOrigem: '0',
                trigger: { tipo: 'L', dias: 3, diasUteis: true },
                acoes: [
                  {
                    id: 'ac-0',
                    tipo: 'CAR',
                    parametros: { txtModeloAutomatico: 'Carta', Prazo: 15, CitarDJE: false },
                    localizadorErro: 'ERRO',
                  },
                ],
                filtros: {
                  selPrazoMultiplo: { selPrazoMultiplo: ['2'] },
                  txtParteRepresentante: {
                    representantes: [
                      { txtParteRepresentante: 'fulano', selSinPoloParteRepresentante: 'A' },
                    ],
                  },
                },
              },
            },
            { id: 'si-1', categoria: 'Modelo', nome: 'minuta', ja_criado: false },
          ],
        },
      },
    ],
  };
}

const todayKey = `${BACKUP_KEY_PREFIX}${new Date().toISOString().slice(0, 10)}`;

/** Valores das cópias de quarentena feitas hoje (uma chave por origem e momento). */
function backupsDeHoje(): string[] {
  const out: string[] = [];
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (k?.startsWith(todayKey)) out.push(localStorage.getItem(k) as string);
  }
  return out;
}

beforeEach(() => {
  localStorage.clear();
  setEscopo({ tipo: 'local' });
  vi.restoreAllMocks();
  // Silencia warnings esperados nos cenários de erro.
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(() => {
  vi.useRealTimers();
});

describe('loadPlano sem ativo / vazio', () => {
  it('retorna plano vazio quando localStorage está vazio', () => {
    const plano = loadPlano();
    expect(plano).toEqual(planoVazio());
    expect(plano.version).toBe(SCHEMA_VERSION);
    expect(plano.nodes).toEqual([]);
  });

  it('loadPlano sem ativo não cria entrada no índice (sem efeito colateral)', () => {
    loadPlano();
    expect(localStorage.getItem(INDEX_KEY)).toBeNull();
    expect(localStorage.getItem(ACTIVE_KEY)).toBeNull();
  });

  it('getAtivoId retorna null quando não há nada salvo', () => {
    expect(getAtivoId()).toBeNull();
    expect(getActivePlanKey()).toBeNull();
  });

  it('listPlanos retorna lista vazia quando nada foi criado', () => {
    expect(listPlanos()).toEqual([]);
  });
});

describe('savePlano lazy-cria entrada no índice', () => {
  it('primeiro savePlano sem ativo cria id, índice e ACTIVE_KEY', () => {
    savePlano(planoExemplo('Primeiro plano'));

    const ativoId = getAtivoId();
    expect(ativoId).not.toBeNull();
    const lista = listPlanos();
    expect(lista).toHaveLength(1);
    expect(lista[0]?.id).toBe(ativoId);
    expect(lista[0]?.nome).toBe('Primeiro plano');
    expect(localStorage.getItem(getPlanKey(ativoId!))).not.toBeNull();
  });

  it('savePlano subsequente sobrescreve o ativo, atualiza nome e timestamp', async () => {
    savePlano(planoExemplo('versão 1'));
    const ativoId = getAtivoId();
    const ts1 = listPlanos()[0]?.atualizadoEm;

    // Aguarda o relógio passar pelo menos 1ms para ts mudar.
    await new Promise((r) => setTimeout(r, 5));
    savePlano({ ...planoExemplo('versão 2'), planoNome: 'versão 2' });

    expect(getAtivoId()).toBe(ativoId);
    const lista = listPlanos();
    expect(lista).toHaveLength(1);
    expect(lista[0]?.nome).toBe('versão 2');
    expect(lista[0]!.atualizadoEm.localeCompare(ts1!)).toBeGreaterThan(0);
  });

  it('round-trip: savePlano seguido de loadPlano preserva a estrutura', () => {
    const original = planoExemplo();
    savePlano(original);
    expect(loadPlano()).toEqual(original);
  });

  // `planoExemplo` não tem `dobra`, então o teste acima já prova que o campo é
  // de fato opcional (plano antigo não vai para o backup de corrompido). Este
  // fecha o outro lado: com dobra, ela sobrevive ao round-trip.
  it('round-trip preserva a dobra manual da aresta', () => {
    const original = planoExemplo();
    const [aresta] = original.edges;
    if (!aresta) throw new Error('fixture sem aresta');
    aresta.data.dobra = { fracaoX: 0.2, desvioY: -40 };

    savePlano(original);

    expect(loadPlano().edges[0]?.data.dobra).toEqual({ fracaoX: 0.2, desvioY: -40 });
  });

  // Mesmo par do teste da dobra: `planoExemplo` não tem `data.sistema`, então o
  // round-trip acima já prova que planos anteriores ao D-23 seguem válidos —
  // este fecha o outro lado.
  it('round-trip preserva a marca de localizador de sistema no nó', () => {
    const original = planoExemplo();
    const [no] = original.nodes;
    if (!no) throw new Error('fixture sem nó');
    no.data.sistema = true;

    savePlano(original);

    expect(loadPlano().nodes[0]?.data.sistema).toBe(true);
  });

  // Mesmo par, para as ações preferenciais planejadas (decisoes.md#D-28): sem o
  // campo no schema, o Zod o descartaria em silêncio ao carregar.
  it('round-trip preserva as ações preferenciais planejadas do nó', () => {
    const original = planoExemplo();
    const [no] = original.nodes;
    if (!no) throw new Error('fixture sem nó');
    no.data.acoesPreferenciais = [{ id: 'ap1', nome: 'Despacho — cite-se', ja_criado: false }];

    savePlano(original);

    expect(loadPlano().nodes[0]?.data.acoesPreferenciais).toEqual([
      { id: 'ap1', nome: 'Despacho — cite-se', ja_criado: false },
    ]);
  });

  it('round-trip preserva o atalho para outro plano (D-40)', () => {
    const original = planoExemplo();
    const [no] = original.nodes;
    if (!no) throw new Error('fixture sem nó');
    const ref = { planoId: 'p2', noId: 'n9', planoNome: 'Execuções', nome: 'Ag. Prazo' };
    no.data.atalhoOutroPlano = ref;

    savePlano(original);

    expect(loadPlano().nodes[0]?.data.atalhoOutroPlano).toEqual(ref);
  });

  // `z.number()` sozinho barra NaN mas deixa passar Infinity, que viraria uma
  // coordenada de path inválida. Um plano assim é dado corrompido: vai para o
  // backup e o app abre vazio, em vez de desenhar lixo.
  it('rejeita dobra com valor não-finito', () => {
    const original = planoExemplo();
    savePlano(original);
    const chave = getPlanKey(getAtivoId()!);
    const bruto = JSON.parse(localStorage.getItem(chave)!) as Plano;
    bruto.edges[0]!.data.dobra = { fracaoX: 1e999 }; // Infinity após o parse
    localStorage.setItem(chave, JSON.stringify(bruto));

    expect(loadPlano()).toEqual(planoVazio());
  });
});

describe('migração da chave legada', () => {
  it('promove planejoeproc:plano para entrada no índice e marca como ativo', () => {
    const legacy = planoExemplo('Plano antigo');
    localStorage.setItem(LEGACY_KEY, JSON.stringify(legacy));

    // Qualquer entrada na API dispara migração.
    const carregado = loadPlano();

    expect(carregado).toEqual(legacy);
    const lista = listPlanos();
    expect(lista).toHaveLength(1);
    expect(lista[0]?.nome).toBe('Plano antigo');
    expect(getAtivoId()).toBe(lista[0]?.id);
    // Chave legada permanece como rede de segurança.
    expect(localStorage.getItem(LEGACY_KEY)).not.toBeNull();
  });

  it('migração é idempotente — não duplica quando o índice já tem entradas', () => {
    localStorage.setItem(LEGACY_KEY, JSON.stringify(planoExemplo('antigo')));
    loadPlano(); // dispara migração
    const ativoOriginal = getAtivoId();

    // Outra invocação não deve recriar nada.
    loadPlano();
    expect(listPlanos()).toHaveLength(1);
    expect(getAtivoId()).toBe(ativoOriginal);
  });

  it('legado com JSON inválido não cria entrada (e a chave fica intocada)', () => {
    localStorage.setItem(LEGACY_KEY, '{ não é json');
    loadPlano();
    expect(listPlanos()).toEqual([]);
    expect(getAtivoId()).toBeNull();
    expect(localStorage.getItem(LEGACY_KEY)).toBe('{ não é json');
  });

  it('legado com shape inválido (sem version) não migra', () => {
    localStorage.setItem(LEGACY_KEY, JSON.stringify({ planoNome: 'sem versão' }));
    loadPlano();
    expect(listPlanos()).toEqual([]);
  });
});

describe('CRUD do índice', () => {
  it('criarPlano gera id novo, registra e ativa', () => {
    const { id } = criarPlano('Novo');
    expect(getAtivoId()).toBe(id);
    expect(listPlanos()).toHaveLength(1);
    expect(listPlanos()[0]?.nome).toBe('Novo');
    expect(loadPlano(id)).toMatchObject({ planoNome: 'Novo', nodes: [], edges: [] });
  });

  it('setAtivo troca o ativo entre planos existentes', () => {
    const a = criarPlano('A').id;
    const b = criarPlano('B').id;
    expect(getAtivoId()).toBe(b); // último criado é ativo

    setAtivo(a);
    expect(getAtivoId()).toBe(a);
    expect(loadPlano().planoNome).toBe('A');
  });

  it('setAtivo com id inexistente é no-op', () => {
    const a = criarPlano('A').id;
    setAtivo('id-que-nao-existe');
    expect(getAtivoId()).toBe(a);
  });

  it('importarPlano gera id novo, adiciona ao índice e ativa', () => {
    criarPlano('A');
    const { id } = importarPlano(planoExemplo('Importado'));
    expect(getAtivoId()).toBe(id);
    const lista = listPlanos();
    expect(lista).toHaveLength(2);
    expect(lista.some((e) => e.id === id && e.nome === 'Importado')).toBe(true);
  });

  it('importarPlanos registra cada plano e ativa o último', () => {
    const a = criarPlano('Existente').id;
    const { ids, ativoId } = importarPlanos([
      planoExemplo('Bundle 1'),
      planoExemplo('Bundle 2'),
      planoExemplo('Bundle 3'),
    ]);
    expect(ids).toHaveLength(3);
    expect(ativoId).toBe(ids[2]);
    expect(getAtivoId()).toBe(ids[2]);

    const lista = listPlanos();
    expect(lista).toHaveLength(4);
    expect(lista.some((e) => e.id === a)).toBe(true);
    expect(loadPlano(ids[0]!).planoNome).toBe('Bundle 1');
    expect(loadPlano(ids[2]!).planoNome).toBe('Bundle 3');
  });

  it('importarPlanos com lista vazia é no-op e preserva o ativo', () => {
    const a = criarPlano('A').id;
    const { ids, ativoId } = importarPlanos([]);
    expect(ids).toEqual([]);
    expect(ativoId).toBeNull();
    expect(getAtivoId()).toBe(a);
    expect(listPlanos()).toHaveLength(1);
  });

  it('duplicarPlano copia o payload com novo id e nome "Cópia de…"', () => {
    const { id } = criarPlano('Original');
    savePlano(planoExemplo('Original'));

    const dup = duplicarPlano(id);
    expect(dup).not.toBeNull();
    expect(dup!.id).not.toBe(id);
    expect(getAtivoId()).toBe(dup!.id);
    expect(loadPlano(dup!.id).planoNome).toBe('Cópia de Original');
    expect(loadPlano(id).planoNome).toBe('Original');
  });

  it('duplicarPlano com id inexistente retorna null', () => {
    expect(duplicarPlano('não-existe')).toBeNull();
  });

  it('renomearPlano sincroniza índice e payload', () => {
    const { id } = criarPlano('Antigo');
    renomearPlano(id, 'Novo nome');

    expect(listPlanos()[0]?.nome).toBe('Novo nome');
    expect(loadPlano(id).planoNome).toBe('Novo nome');
  });

  it('sobrescreverPlano atualiza payload e nome no índice mantendo o id', () => {
    const { id } = criarPlano('Original');
    const outro = criarPlano('Outro').id;

    sobrescreverPlano(id, planoExemplo('Vindo do sync'));

    expect(loadPlano(id).planoNome).toBe('Vindo do sync');
    expect(listPlanos().find((e) => e.id === id)?.nome).toBe('Vindo do sync');
    // Não mexe no ativo — "Outro" continua sendo o plano ativo.
    expect(getAtivoId()).toBe(outro);
  });

  it('sobrescreverPlano com id inexistente é no-op', () => {
    sobrescreverPlano('não-existe', planoExemplo());
    expect(listPlanos()).toEqual([]);
  });

  it('renomearPlano com nome em branco usa fallback', () => {
    const { id } = criarPlano('X');
    renomearPlano(id, '   ');
    expect(listPlanos()[0]?.nome).toBe('Plano sem título');
  });

  it('excluirPlano remove entrada e payload', () => {
    const a = criarPlano('A').id;
    const b = criarPlano('B').id;

    excluirPlano(a);
    expect(localStorage.getItem(getPlanKey(a))).toBeNull();
    expect(listPlanos().map((e) => e.id)).toEqual([b]);
  });

  it('excluir o ativo promove o mais recente do que sobrou', async () => {
    const a = criarPlano('A').id;
    await new Promise((r) => setTimeout(r, 5));
    const b = criarPlano('B').id;
    setAtivo(a);

    excluirPlano(a);
    expect(getAtivoId()).toBe(b);
  });

  it('excluir o último plano limpa ACTIVE_KEY', () => {
    const a = criarPlano('A').id;
    excluirPlano(a);
    expect(getAtivoId()).toBeNull();
    expect(listPlanos()).toEqual([]);
  });
});

describe('corrupção e backup', () => {
  it('JSON inválido no plano ativo vai para backup e retorna plano vazio', () => {
    const { id } = criarPlano('A');
    localStorage.setItem(getPlanKey(id), '{ não é json');

    const plano = loadPlano();
    expect(plano).toEqual(planoVazio());
    expect(localStorage.getItem(getPlanKey(id))).toBeNull();
    expect(backupsDeHoje()).toContain('{ não é json');
  });

  it('shape inválido no plano ativo vai para backup', () => {
    const { id } = criarPlano('A');
    const lixo = JSON.stringify({ planoNome: 'sem versão', flowMode: 'organic' });
    localStorage.setItem(getPlanKey(id), lixo);

    expect(loadPlano()).toEqual(planoVazio());
    expect(backupsDeHoje()).toContain(lixo);
  });

  it('versão diferente de SCHEMA_VERSION é tratada como shape inválido', () => {
    const { id } = criarPlano('A');
    const v999 = JSON.stringify({ ...planoExemplo(), version: 999 });
    localStorage.setItem(getPlanKey(id), v999);

    expect(loadPlano()).toEqual(planoVazio());
    expect(backupsDeHoje()).toContain(v999);
  });

  it('índice corrompido (JSON inválido) vai para backup e retorna lista vazia', () => {
    localStorage.setItem(INDEX_KEY, '{ índice quebrado');
    expect(listPlanos()).toEqual([]);
    expect(localStorage.getItem(INDEX_KEY)).toBeNull();
    expect(backupsDeHoje()).toContain('{ índice quebrado');
  });

  it('dois planos corrompidos no mesmo dia ficam os dois na quarentena', () => {
    const a = criarPlano('A');
    const b = criarPlano('B');
    localStorage.setItem(getPlanKey(a.id), '{ quebrado A');
    localStorage.setItem(getPlanKey(b.id), '{ quebrado B');
    loadPlano(a.id);
    loadPlano(b.id);
    expect(backupsDeHoje()).toEqual(expect.arrayContaining(['{ quebrado A', '{ quebrado B']));
  });

  it('salvar o plano igual ao gravado não regrava nem muda atualizadoEm', () => {
    criarPlano('A');
    const plano = { ...planoExemplo(), planoNome: 'A' };
    savePlano(plano);
    const antes = localStorage.getItem(INDEX_KEY);
    vi.spyOn(Date.prototype, 'toISOString').mockReturnValue('2099-01-01T00:00:00.000Z');
    savePlano(plano);
    expect(localStorage.getItem(INDEX_KEY)).toBe(antes);
  });

  it('índice com shape inválido (não é array) vai para backup', () => {
    localStorage.setItem(INDEX_KEY, JSON.stringify({ não: 'é array' }));
    expect(listPlanos()).toEqual([]);
    expect(localStorage.getItem(INDEX_KEY)).toBeNull();
  });
});

describe('criarSavePlanoDebounced', () => {
  it('não escreve antes do delay configurado', () => {
    vi.useFakeTimers();
    const save = criarSavePlanoDebounced(300);

    save(planoExemplo());

    vi.advanceTimersByTime(299);
    expect(getActivePlanKey()).toBeNull();

    vi.advanceTimersByTime(1);
    const key = getActivePlanKey();
    expect(key).not.toBeNull();
    expect(localStorage.getItem(key!)).not.toBeNull();
  });

  it('chamadas próximas em sequência coalescem em uma única gravação', () => {
    vi.useFakeTimers();
    const save = criarSavePlanoDebounced(300);
    const setItemSpy = vi.spyOn(Storage.prototype, 'setItem');

    save({ ...planoExemplo(), planoNome: 'um' });
    vi.advanceTimersByTime(100);
    save({ ...planoExemplo(), planoNome: 'dois' });
    vi.advanceTimersByTime(100);
    save({ ...planoExemplo(), planoNome: 'três' });
    vi.advanceTimersByTime(300);

    const key = getActivePlanKey()!;
    const stored = JSON.parse(localStorage.getItem(key) ?? '{}');
    expect(stored.planoNome).toBe('três');

    // Apenas uma escrita no payload do plano (excluindo ACTIVE_KEY/INDEX_KEY/probe).
    const writes = setItemSpy.mock.calls.filter(([k]) => k === key);
    expect(writes).toHaveLength(1);
  });

  it('flush() escreve imediatamente o pendente sem esperar o delay', () => {
    vi.useFakeTimers();
    const save = criarSavePlanoDebounced(300);

    save(planoExemplo());
    expect(getActivePlanKey()).toBeNull();

    save.flush();
    const key = getActivePlanKey();
    expect(key).not.toBeNull();
    expect(localStorage.getItem(key!)).not.toBeNull();
  });

  it('cancel() descarta o pendente sem escrever', () => {
    vi.useFakeTimers();
    const save = criarSavePlanoDebounced(300);

    save(planoExemplo());
    save.cancel();

    vi.advanceTimersByTime(1000);
    expect(getActivePlanKey()).toBeNull();
  });

  it('flush() sem chamada anterior é no-op (não lança)', () => {
    const save = criarSavePlanoDebounced(300);
    expect(() => save.flush()).not.toThrow();
    expect(getAtivoId()).toBeNull();
  });
});

describe('isolamento entre silos', () => {
  const LOTACAO_A = { tipo: 'lotacao', workspaceId: 'ws-a' } as const;
  const LOTACAO_B = { tipo: 'lotacao', workspaceId: 'ws-b' } as const;
  const LOCAL = { tipo: 'local' } as const;

  it('planos do modo local não aparecem dentro de uma lotação', () => {
    criarPlano('Plano local');
    expect(listPlanos().map((p) => p.nome)).toEqual(['Plano local']);

    setEscopo(LOTACAO_A);
    expect(listPlanos()).toEqual([]);
    expect(getAtivoId()).toBeNull();
  });

  it('voltar ao modo local traz os planos de volta intactos', () => {
    const { id } = criarPlano('Plano local');
    savePlano({ ...planoExemplo('Plano local'), planoNome: 'Plano local' });

    setEscopo(LOTACAO_A);
    criarPlano('Plano da lotação A');

    setEscopo(LOCAL);
    expect(listPlanos().map((p) => p.nome)).toEqual(['Plano local']);
    expect(getAtivoId()).toBe(id);
    expect(loadPlano(id).nodes).toHaveLength(1);
  });

  it('duas lotações não enxergam os planos uma da outra', () => {
    setEscopo(LOTACAO_A);
    criarPlano('Plano A');

    setEscopo(LOTACAO_B);
    expect(listPlanos()).toEqual([]);
    criarPlano('Plano B');

    setEscopo(LOTACAO_A);
    expect(listPlanos().map((p) => p.nome)).toEqual(['Plano A']);
  });

  it('excluir dentro de uma lotação não toca no silo local', () => {
    criarPlano('Plano local');

    setEscopo(LOTACAO_A);
    const { id } = criarPlano('Plano A');
    excluirPlano(id);
    expect(listPlanos()).toEqual([]);

    setEscopo(LOCAL);
    expect(listPlanos().map((p) => p.nome)).toEqual(['Plano local']);
  });

  it('a migração da chave legada só roda no modo local', () => {
    localStorage.setItem(LEGACY_KEY, JSON.stringify(planoExemplo('Legado')));

    setEscopo(LOTACAO_A);
    expect(listPlanos()).toEqual([]);

    setEscopo(LOCAL);
    expect(listPlanos().map((p) => p.nome)).toEqual(['Legado']);
  });

  it('apagar todos limpa o silo corrente e nenhum outro', () => {
    // O risco que este teste cerca: `planejoeproc:` é prefixo de
    // `planejoeproc:lot:…`, então uma varredura por prefixo no modo local
    // levaria junto os planos de todas as lotações (decisoes.md#D-18).
    setEscopo(LOTACAO_A);
    criarPlano('Plano A');

    setEscopo(LOCAL);
    const { id } = criarPlano('Plano local 1');
    criarPlano('Plano local 2');

    expect(excluirTodosPlanos()).toBe(2);
    expect(listPlanos()).toEqual([]);
    expect(getAtivoId()).toBeNull();
    expect(localStorage.getItem(getPlanKey(id))).toBeNull();

    setEscopo(LOTACAO_A);
    expect(listPlanos().map((p) => p.nome)).toEqual(['Plano A']);
  });

  it('apagar todos num silo vazio é no-op e devolve zero', () => {
    setEscopo(LOCAL);
    expect(excluirTodosPlanos()).toBe(0);
    expect(listPlanos()).toEqual([]);
  });
});

describe('grupos no plano (D-31)', () => {
  beforeEach(() => {
    localStorage.clear();
    setEscopo({ tipo: 'local' });
  });

  it('round-trip preserva as molduras', () => {
    const original: Plano = {
      ...planoExemplo(),
      grupos: [
        { id: 'g1', rotulo: 'Gabinete', cor: 3, position: { x: 0, y: 0 }, largura: 400, altura: 200, membros: ['n1'], recolhido: true },
      ],
    };
    savePlano(original);
    expect(loadPlano().grupos).toEqual(original.grupos);
  });
});

describe('duas abas no mesmo navegador (D-52)', () => {
  beforeEach(() => {
    localStorage.clear();
    esquecerAtivoDaAba();
    setEscopo({ tipo: 'local' });
  });
  /** O que outra aba faz com o storage, sem passar pela memória desta. */
  const outraAbaAbre = (id: string) => localStorage.setItem(ACTIVE_KEY, id);

  it('criar ou abrir um plano na outra aba não troca o desta', () => {
    const meu = criarPlano('Meu').id;
    const dela = criarPlano('Dela').id;
    setAtivo(meu);
    outraAbaAbre(dela);
    expect(getAtivoId()).toBe(meu);
    savePlano(planoExemplo('Meu mudado'));
    expect(loadPlano(dela).planoNome).toBe('Dela');
    expect(loadPlano(meu).planoNome).toBe('Meu mudado');
  });

  it('aba nova abre o último plano aberto', () => {
    criarPlano('Um');
    const dois = criarPlano('Dois').id;
    esquecerAtivoDaAba();
    expect(getAtivoId()).toBe(dois);
  });

  it('se a outra aba apaga o plano desta, o que ficou aqui não cai em cima de outro', () => {
    const meu = criarPlano('Meu').id;
    const outro = criarPlano('Outro').id;
    setAtivo(meu);
    const indice = JSON.parse(localStorage.getItem(INDEX_KEY)!);
    localStorage.setItem(INDEX_KEY, JSON.stringify(indice.filter((e: { id: string }) => e.id !== meu)));
    localStorage.removeItem(getPlanKey(meu));
    outraAbaAbre(outro);
    savePlano(planoExemplo('Meu'));
    expect(loadPlano(outro).planoNome).toBe('Outro');
    expect(listPlanos()).toHaveLength(2);
  });

  it('plano igual com as chaves noutra ordem não é regravado', () => {
    criarPlano('X');
    savePlano(planoExemplo('X'));
    const { nodes, edges, ...resto } = planoExemplo('X');
    const set = vi.spyOn(Storage.prototype, 'setItem');
    savePlano({ edges, nodes, ...resto } as Plano);
    const gravadas = set.mock.calls.map(([k]) => k).filter((k) => k.startsWith('planejoeproc:'));
    set.mockRestore();
    expect(gravadas).toEqual([]);
  });

  it('avisa quando o primeiro save cria o plano', () => {
    const ouvinte = vi.fn();
    const parar = aoCriarPlanoNoSave(ouvinte);
    savePlano(planoExemplo());
    savePlano(planoExemplo('Outro nome'));
    parar();
    expect(ouvinte).toHaveBeenCalledTimes(1);
  });
});

describe('aviso de plano danificado', () => {
  beforeEach(() => {
    localStorage.clear();
    esquecerAtivoDaAba();
    setEscopo({ tipo: 'local' });
  });

  it('fica registrado com o nome e a cópia, até ser dispensado', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { id } = criarPlano('Perícias');
    localStorage.setItem(getPlanKey(id), '{"cortado');
    expect(loadPlano(id).nodes).toEqual([]);
    const lista = listarDanificados();
    expect(lista.map((d) => d.nome)).toEqual(['Perícias']);
    expect(lerCopiaDanificada(lista[0]!.copiaKey)).toBe('{"cortado');
    dispensarDanificados();
    expect(listarDanificados()).toEqual([]);
    expect(lerCopiaDanificada(lista[0]!.copiaKey)).toBe('{"cortado');
    vi.restoreAllMocks();
  });
});
