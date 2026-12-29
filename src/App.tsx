import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ReactFlowProvider } from 'reactflow';

import { somenteVisualizacao, type Plano } from '@/domain';
import { Header, type HeaderStats, type TelaEditor } from '@/components/Header';
import { Icon } from '@/components/Icon';
import { Sidebar } from '@/components/Sidebar';
import { useSincronizacaoExterna } from '@/extension/useSincronizacaoExterna';
import { BarraBusca } from '@/features/busca/components/BarraBusca';
import { PaletaBusca, type ComandoBusca } from '@/features/busca/components/PaletaBusca';
import { EdgePanel } from '@/features/canvas/components/EdgePanel';
import { FlowCanvas } from '@/features/canvas/components/FlowCanvas';
import {
  confirmarApagarSelecao,
  confirmarDesfazerGrupo,
  deleteValeNoQuadro,
  useUltimoGesto,
} from '@/features/canvas/selecao';
import { EntradaPanel } from '@/features/canvas/components/EntradaPanel';
import { GrupoPanel } from '@/features/canvas/components/GrupoPanel';
import { NotaPanel } from '@/features/canvas/components/NotaPanel';
import { NodePanel } from '@/features/canvas/components/NodePanel';
import { cancelPersist, flushPersist, useCanvasStore } from '@/features/canvas/store';
import { PainelRegrasUnidade } from '@/features/canvas/regras/PainelRegrasUnidade';
import { PreviaDesenho } from '@/features/canvas/regras/PreviaDesenho';
import { useRegrasQuadroStore } from '@/features/canvas/regras/store';
import { CatalogoOrgaoModal } from '@/features/catalogo/components/CatalogoOrgaoModal';
import { DialogoSincronizarUnidade } from '@/features/catalogo/components/DialogoSincronizarUnidade';
import { SincronizacaoUnidadeModal } from '@/features/catalogo/components/SincronizacaoUnidadeModal';
import { useAnotacoesStore } from '@/features/catalogo/storeAnotacoes';
import { useCatalogoStore } from '@/features/catalogo/store';
import { useUnidadeStore } from '@/features/catalogo/storeUnidade';
import { ChecklistModal } from '@/features/checklist/components/ChecklistModal';
import { contarChecklist, deriveChecklist } from '@/features/checklist/derive';
import { DialogoGerarMapa } from '@/features/mapas/components/DialogoGerarMapa';
import { TelaMapas } from '@/features/mapas/components/TelaMapas';
import { AbrirArquivoModal, type ArquivoRecebido } from '@/features/sessao/components/AbrirArquivoModal';
import { DivergenciaUnidadeModal } from '@/features/sessao/components/DivergenciaUnidadeModal';
import { baixarPacote } from '@/features/sessao/planosLocais';
import { CompararModal } from '@/features/comparacao/components/CompararModal';
import { lerPlanosDoArquivo, parearPlanos, type Par } from '@/features/comparacao/parear';
import { flushMapas } from '@/features/mapas/store';
import type { AlvoNoFluxo } from '@/features/mapas/verNoFluxo';
import { PainelUnidade } from '@/features/painel/components/PainelUnidade';
import { AvisoPlanoDanificado } from '@/features/plans/AvisoPlanoDanificado';
import { CodigosLotacaoModal } from '@/features/sessao/components/CodigosLotacaoModal';
import { SetoresModal } from '@/features/setores/components/SetoresModal';
import { DescarteModal } from '@/features/descarte/components/DescarteModal';
import { useSetoresStore } from '@/features/setores/store';
import { TelaLogin } from '@/features/sessao/components/TelaLogin';
import { useSessaoStore } from '@/features/sessao/store';
import { SyncResultadoModal } from '@/features/sync/components/SyncResultadoModal';
import { useSyncStore } from '@/features/sync/store';
import { useTemaStore } from '@/features/tema/store';
import { TutorialModal } from '@/features/tutorial/components/TutorialModal';
import { deveAbrirNaPrimeiraVez, podeAbrirAgora } from '@/features/tutorial/abertura';
import { ESCRITA_DISPONIVEL } from '@/infra/eproc/escrita';
import { ehExtensao } from '@/infra/plataforma';
import {
  PlanoBundleSchema,
  PlanoSchema,
  type PlanIndexEntry,
  type PlanoDanificado,
  aoCriarPlanoNoSave,
  criarPlano,
  dispensarDanificados,
  duplicarPlano,
  excluirTodosPlanos,
  getAtivoId,
  importarPlano,
  importarPlanos,
  nomeDaUnidade,
  antesDeAplicar,
  esquecerAplicacao,
  guardarAntesDeAplicar,
  mesmoConteudo,
  registrarEnvio,
  sobrescreverPlano,
  listPlanos,
  listarDanificados,
  loadPlano,
  planKey,
  planoVazio,
  renomearPlano,
  setAtivo,
} from '@/infra/storage';
import {
  TUTORIAL_VERSAO,
  getTutorialVisto,
  marcarTutorialVisto,
} from '@/infra/storage/tutorial';
import { downloadJson, hojeIso, safeFileName } from '@/utils/download';

/**
 * "Criar localizadores na unidade" (decisoes.md#D-49). A constante é trocada na
 * compilação: com a escrita desligada (o build da loja) o ramo vira `null` e o
 * `import()` some do bundle, levando junto o coletor que grava no Eproc.
 */
const CriarNaUnidadeModal = ESCRITA_DISPONIVEL
  ? lazy(() =>
      import('@/features/criacao/components/CriarNaUnidadeModal').then((m) => ({
        default: m.CriarNaUnidadeModal,
      })),
    )
  : null;

/**
 * Composição principal do app — Header + Sidebar + canvas + painel direito
 * condicional + modais. Conecta todos os handlers à store, gerencia o universo
 * multi-plano (lista, ativo, criação, switch, renomear, duplicar, excluir,
 * importar/exportar via arquivo) e implementa atalho Delete e flush de
 * persistência no unload.
 *
 * Antes de tudo isso vem a escolha de sessão: sem ela não há silo de
 * armazenamento apontado, então o editor não teria de onde ler nem para onde
 * gravar. Daí o único ramo de tela do app.
 */
export default function App() {
  const sessao = useSessaoStore((s) => s.sessao);

  // "Abrir em outra aba" traz a unidade no endereço. Lida uma vez e apagada: a
  // aba pode trocar de unidade depois, e o F5 não deve voltar à antiga.
  useEffect(() => {
    const pedida = /^#unidade=(.+)$/.exec(window.location.hash)?.[1];
    if (!pedida) return;
    window.history.replaceState(null, '', window.location.pathname + window.location.search);
    useSessaoStore.getState().entrarUnidade(pedida === 'principal' ? null : pedida);
  }, []);

  if (sessao === null) return <TelaLogin />;
  // Trocar de unidade remonta o editor: seleção, janelas e lista de planos são
  // da que estava aberta (decisoes.md#D-56).
  return <Editor key={sessao.tipo === 'local' ? `local:${sessao.unidadeId ?? ''}` : sessao.workspaceId} />;
}

function Editor() {
  const sessao = useSessaoStore((s) => s.sessao);
  const sairDaSessao = useSessaoStore((s) => s.sair);
  const relerUnidades = useSessaoStore((s) => s.relerUnidades);
  const entrarUnidade = useSessaoStore((s) => s.entrarUnidade);
  const unidades = useSessaoStore((s) => s.unidades);
  const unidadeAberta = sessao?.tipo === 'local' ? (sessao.unidadeId ?? null) : null;
  const [arquivo, setArquivo] = useState<ArquivoRecebido | null>(null);
  const [comparar, setComparar] = useState<{ nomeArquivo: string; pares: Par[] } | null>(null);

  // Com duas unidades em duas abas, o título é o que as distingue no navegador.
  const variasUnidades = sessao?.tipo === 'local' && unidades.itens.length > 0;
  useEffect(() => {
    document.title = variasUnidades ? `${nomeDaUnidade(unidadeAberta, unidades)} · PlanejoEproc` : 'PlanejoEproc';
    return () => {
      document.title = 'PlanejoEproc';
    };
  }, [variasUnidades, unidadeAberta, unidades]);

  const sincronizando = useSyncStore((s) => s.sincronizando);
  const publicando = useSyncStore((s) => s.publicando);
  const baixarDoServidor = useSyncStore((s) => s.baixarDoServidor);
  const enviarAoServidor = useSyncStore((s) => s.enviarAoServidor);
  const excluirPlanoDaSessao = useSyncStore((s) => s.excluirPlanoDaSessao);
  const resetMensagensSync = useSyncStore((s) => s.resetMensagens);

  const planoNome = useCanvasStore((s) => s.planoNome);
  const selectedId = useCanvasStore((s) => s.selectedId);
  const nodes = useCanvasStore((s) => s.nodes);
  const edges = useCanvasStore((s) => s.edges);
  const retiradas = useCanvasStore((s) => s.retiradas);
  const flags = useCanvasStore((s) => s.flags);
  const filtroFlags = useCanvasStore((s) => s.filtroFlags);

  const setPlanoNome = useCanvasStore((s) => s.setPlanoNome);
  const setFiltroFlags = useCanvasStore((s) => s.setFiltroFlags);
  const loadPlanoAcao = useCanvasStore((s) => s.loadPlano);
  const atualizarPlanoAcao = useCanvasStore((s) => s.atualizarPlano);
  const createNode = useCanvasStore((s) => s.createNode);

  const [showChecklist, setShowChecklist] = useState(false);
  const [showCatalogoOrgao, setShowCatalogoOrgao] = useState(false);
  const [showSetores, setShowSetores] = useState(false);
  const [showDescarte, setShowDescarte] = useState(false);
  const [showSincronizar, setShowSincronizar] = useState(false);
  const [showCriar, setShowCriar] = useState(false);
  // Barra lateral fica visível por padrão; a marca do cabeçalho alterna. Só
  // estado de tela: quem trabalha em monitor apertado esconde e segue.
  const [sidebarVisivel, setSidebarVisivel] = useState(true);
  // Canvas do plano ou painel da unidade (decisoes.md#D-33). O ref serve ao
  // atalho Delete, registrado uma vez só: com o painel na frente, a seleção do
  // canvas continua existindo e não pode ser apagada às cegas.
  const [tela, setTela] = useState<TelaEditor>('fluxo');
  const telaRef = useRef(tela);
  telaRef.current = tela;

  /* ==========================================================================
   * Tutorial (decisoes.md#D-20)
   *
   * A decisão de abrir é tomada no **inicializador preguiçoso**, não num
   * `useEffect`. `main.tsx` só renderiza depois de `inicializarPlataforma()` e
   * `getStorage()` é síncrono, então a flag já está legível no primeiro render.
   * Um efeito desenharia o editor por um quadro e jogaria os slides na tela
   * depois — o piscar que se quer evitar.
   * ======================================================================== */
  const somenteLeitura = sessao !== null && somenteVisualizacao(sessao);
  const [tutorialPendente, setTutorialPendente] = useState(() =>
    deveAbrirNaPrimeiraVez({
      vistoVersao: getTutorialVisto(),
      versaoAtual: TUTORIAL_VERSAO,
      somenteLeitura,
    }),
  );
  const [tutorialManual, setTutorialManual] = useState(false);
  const codigosPendentes = useSessaoStore((s) => s.codigosNovaLotacao) !== null;

  const tutorialAberto =
    tutorialManual || podeAbrirAgora({ pendente: tutorialPendente, codigosPendentes });

  // Fechar por qualquer via marca como visto. Marcar só ao concluir faria de
  // "Pular" uma promessa quebrada no boot seguinte.
  const fecharTutorial = useCallback(() => {
    marcarTutorialVisto();
    setTutorialPendente(false);
    setTutorialManual(false);
  }, []);

  // A lista de setores é da unidade (decisoes.md#D-26): todo plano que entra de
  // fora traz um retrato dela, e reidratar é o que absorve os setores que a
  // unidade ainda não conhecia. Quem entra na sessão já hidrata em
  // `features/sessao/store.ts`; aqui cobrimos import de arquivo e pull.
  const hidratarSetores = useSetoresStore((s) => s.hidratar);

  const hidratarCatalogoOrgao = useCatalogoStore((s) => s.hidratar);
  const hidratarCatalogoUnidade = useUnidadeStore((s) => s.hidratar);
  const hidratarAnotacoes = useAnotacoesStore((s) => s.hidratar);
  const sincronizandoUnidade = useUnidadeStore((s) => s.sincronizando);
  const resetMensagensUnidade = useUnidadeStore((s) => s.resetMensagens);

  // Espelha o índice de planos do storage. Atualizamos via refreshPlanos()
  // após cada operação de criar/abrir/duplicar/renomear/excluir/switch.
  // O nome do ativo pode estar 300ms defasado (debounce), mas o switcher
  // exibe `planoNome` (ao vivo) para o ativo e o nome do índice para o resto.
  const [planos, setPlanos] = useState<PlanIndexEntry[]>([]);
  const [ativoId, setAtivoId] = useState<string | null>(null);
  const ativoIdRef = useRef(ativoId);
  ativoIdRef.current = ativoId;

  const [danificados, setDanificados] = useState<PlanoDanificado[]>([]);

  const refreshPlanos = useCallback(() => {
    setPlanos(listPlanos());
    setAtivoId(getAtivoId());
    setDanificados(listarDanificados());
  }, []);

  useEffect(() => {
    refreshPlanos();
    // Num silo vazio, quem cria o plano é o primeiro save. Sem ouvir isso, o
    // cabeçalho seguia dizendo "Nenhum plano salvo", sem deixar dar nome.
    return aoCriarPlanoNoSave(refreshPlanos);
  }, [refreshPlanos]);

  // Os catálogos e as anotações só podem ser lidos DEPOIS que `main.tsx`
  // hidratou a plataforma — na extensão, o espelho do `chrome.storage` nasce
  // vazio, e qualquer leitura em tempo de módulo cairia no localStorage.
  useEffect(() => {
    hidratarCatalogoOrgao();
    hidratarCatalogoUnidade();
    hidratarAnotacoes();
  }, [hidratarCatalogoOrgao, hidratarCatalogoUnidade, hidratarAnotacoes]);

  const selectedNode = useMemo(
    () => (selectedId ? nodes.find((n) => n.id === selectedId) ?? null : null),
    [selectedId, nodes],
  );
  const grupos = useCanvasStore((s) => s.grupos);
  const selectedGrupo = useMemo(
    () => (selectedId ? grupos.find((g) => g.id === selectedId) ?? null : null),
    [selectedId, grupos],
  );
  const notas = useCanvasStore((s) => s.notas);
  const entradas = useCanvasStore((s) => s.entradas);
  const selectedNota = useMemo(
    () => (selectedId ? notas.find((n) => n.id === selectedId) ?? null : null),
    [selectedId, notas],
  );
  const selectedEntrada = useMemo(
    () => (selectedId ? entradas.find((e) => e.id === selectedId) ?? null : null),
    [selectedId, entradas],
  );
  const selectedEdge = useMemo(
    () =>
      !selectedNode && selectedId
        ? edges.find((e) => e.id === selectedId) ?? null
        : null,
    [selectedId, edges, selectedNode],
  );

  // A mesma conta do checklist: o número do cabeçalho e o do modal não podem
  // discordar, e o checklist é quem sabe o que conta como item.
  const stats: HeaderStats = useMemo(() => {
    const { total, done } = contarChecklist(deriveChecklist(nodes, edges, [], [], retiradas));
    return { total, criados: done };
  }, [nodes, edges, retiradas]);

  // Garante que qualquer save pendente seja gravado antes do tab fechar.
  useEffect(() => {
    const onBeforeUnload = () => {
      flushPersist();
      flushMapas();
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, []);

  // Atalho Delete remove a seleção (a menos que o foco esteja em input).
  // Backspace fica fora — em Mac é a tecla "Delete" comum, e capturá-la
  // surpreenderia usuários acostumados a "voltar" do navegador.
  const gestoNoQuadro = useUltimoGesto();
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key !== 'Delete') return;
      if (telaRef.current !== 'fluxo') return;
      if (useCanvasStore.getState().somenteLeitura) return;
      if (!deleteValeNoQuadro(e.target, gestoNoQuadro.current)) return;
      const store = useCanvasStore.getState();
      const nos = store.nodes.filter((n) => n.selected).length;
      const arestas = store.edges.filter((edge) => edge.selected).length;
      const molduras = store.grupos.filter((g) => g.selected).length;
      const pecas = [...store.notas, ...store.entradas].filter((p) => p.selected).length;
      if (nos + arestas + molduras + pecas > 1) {
        e.preventDefault();
        if (confirmarApagarSelecao(nos, arestas, pecas, molduras)) store.deleteSelecao();
        return;
      }
      const id = store.selectedId;
      if (!id) return;
      e.preventDefault();
      if (store.grupos.some((g) => g.id === id)) {
        if (confirmarDesfazerGrupo(id, store.edges)) store.removerGrupo(id);
      } else if ([...store.notas, ...store.entradas].some((p) => p.id === id)) store.removerPeca(id);
      else if (store.nodes.some((n) => n.id === id)) store.deleteNode(id);
      else if (store.edges.some((edge) => edge.id === id)) store.deleteEdge(id);
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [gestoNoQuadro]);

  /* ============================================================================
   * Ações de plano
   *
   * Padrão: flushPersist() antes de qualquer operação que troque o ativo, para
   * garantir que o estado do plano que está saindo de cena seja gravado no
   * slot certo. Para excluir o ativo, usamos cancelPersist() — não queremos
   * gravar lixo no slot recém-criado pela troca de ACTIVE.
   * ========================================================================== */

  const onNovo = () => {
    flushPersist();
    const { plano } = criarPlano();
    loadPlanoAcao(plano);
    refreshPlanos();
  };

  const onSwitchPlano = (id: string) => {
    if (id === ativoId) return;
    flushPersist();
    setAtivo(id);
    loadPlanoAcao(loadPlano(id));
    refreshPlanos();
  };

  // Renomear o ativo no próprio cabeçalho: um nome inteiro de uma vez, não
  // tecla a tecla — por isso grava e atualiza o índice na hora.
  const onRenomearAtivo = (nome: string) => {
    setPlanoNome(nome);
    flushPersist();
    refreshPlanos();
  };

  const onRenomearPlano = (id: string) => {
    const entry = planos.find((p) => p.id === id);
    if (!entry) return;
    const nomeAtual = id === ativoId ? planoNome : entry.nome;
    const novo = window.prompt('Renomear plano:', nomeAtual);
    if (novo === null) return;
    const nomeFinal = novo.trim();
    if (!nomeFinal || nomeFinal === nomeAtual) return;

    if (id === ativoId) {
      // Para o ativo, a fonte da verdade do nome é a store; flushPersist
      // garante que o índice reflita imediatamente para o switcher.
      setPlanoNome(nomeFinal);
      flushPersist();
    } else {
      renomearPlano(id, nomeFinal);
    }
    refreshPlanos();
  };

  const onDuplicarPlano = (id: string) => {
    flushPersist();
    const result = duplicarPlano(id);
    if (!result) return;
    loadPlanoAcao(loadPlano(result.id));
    refreshPlanos();
  };

  const onExcluirPlano = (id: string) => {
    const entry = planos.find((p) => p.id === id);
    if (!entry) return;
    const nome = id === ativoId ? planoNome : entry.nome;
    const ok = window.confirm(
      `Excluir o plano "${nome}"?\n\nEsta ação não pode ser desfeita.`,
    );
    if (!ok) return;

    const eraAtivo = id === ativoId;
    // Quando excluímos o ativo, descartamos qualquer save pendente — caso
    // contrário ele seria gravado no slot do próximo ativo (corrupção).
    if (eraAtivo) cancelPersist();

    // Passa pela store de sync (e não pelo `excluirPlano` do storage) porque,
    // numa lotação, a exclusão precisa ficar marcada para propagar ao servidor
    // no próximo envio.
    excluirPlanoDaSessao(id);

    if (eraAtivo) {
      const novoAtivoId = getAtivoId();
      if (novoAtivoId !== null) loadPlanoAcao(loadPlano(novoAtivoId));
      // Saiu o último: no modo local já nasce outro, com nome para trocar. Numa
      // lotação, um plano em branco iria ao servidor; ele só nasce no 1º save.
      else if (sessao?.tipo === 'local') loadPlanoAcao(criarPlano().plano);
      else loadPlanoAcao(planoVazio());
    }
    refreshPlanos();
  };

  /**
   * Esvazia o silo do modo local de uma vez.
   *
   * Só existe aqui (decisoes.md#D-18): numa lotação, "todos" viraria uma
   * exclusão em massa propagada ao servidor no envio seguinte, e a diferença
   * entre limpar o próprio navegador e limpar o trabalho da unidade inteira é
   * grande demais para caber no mesmo botão.
   *
   * A confirmação exige digitar APAGAR — `window.confirm` é um Enter distraído
   * de distância, e daqui não há desfazer.
   */
  const onApagarTodosPlanos = () => {
    flushPersist();
    const total = listPlanos().length;
    if (total === 0) return;

    const resposta = window.prompt(
      `Apagar ${total} plano(s) ${variasUnidades ? `da unidade "${nomeDaUnidade(unidadeAberta, unidades)}"` : 'deste navegador'}?\n\n` +
        'Isto não pode ser desfeito, e não há cópia no servidor — o modo local ' +
        'nunca envia nada.\n\n' +
        'Para confirmar, digite APAGAR:',
    );
    if (resposta === null || resposta.trim().toUpperCase() !== 'APAGAR') return;

    // Sem cancelPersist(), o save pendente do canvas recriaria, no slot novo, o
    // plano que acabamos de apagar.
    cancelPersist();
    excluirTodosPlanos();
    const { plano } = criarPlano();
    loadPlanoAcao(plano);
    refreshPlanos();
  };

  const onAbrirArquivo = () => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'application/json,.json';
    input.onchange = async () => {
      const f = input.files?.[0];
      if (!f) return;
      try {
        const text = await f.text();
        const parsed: unknown = JSON.parse(text);

        // Tenta bundle antes do plano único: o discriminador `kind` evita
        // ambiguidade (planos individuais não têm esse campo).
        const bundleResult = PlanoBundleSchema.safeParse(parsed);
        if (bundleResult.success) {
          if (bundleResult.data.plans.length === 0) {
            window.alert('O bundle está vazio — nenhum plano para importar.');
            return;
          }
          // Vários planos de uma vez não entram sozinhos na lista daqui: a
          // pessoa escolhe a unidade (decisoes.md#D-56). Na lotação, como antes.
          if (sessao?.tipo === 'local' && bundleResult.data.plans.length > 1) {
            setArquivo({
              nomeArquivo: f.name,
              planos: bundleResult.data.plans,
              origem: bundleResult.data.origem,
            });
            return;
          }
          flushPersist();
          importarPlanos(bundleResult.data.plans);
          hidratarSetores(somenteLeitura);
          const novoAtivoId = getAtivoId();
          loadPlanoAcao(
            novoAtivoId !== null ? loadPlano(novoAtivoId) : planoVazio(),
          );
          refreshPlanos();
          return;
        }

        const planoResult = PlanoSchema.safeParse(parsed);
        if (planoResult.success) {
          flushPersist();
          const { id: importadoId } = importarPlano(planoResult.data);
          hidratarSetores(somenteLeitura);
          // Relê do storage: hidratarSetores funde os setores do arquivo com os
          // da unidade e regrava o plano com os ids novos. Carregar o objeto do
          // arquivo traria os ids antigos, e o próximo save apagaria os setores.
          loadPlanoAcao(loadPlano(importadoId));
          refreshPlanos();
          return;
        }

        window.alert(
          'JSON inválido: o arquivo não tem o formato esperado do PlanejoEproc v1 (plano único nem bundle).\n\n' +
            (planoResult.error.issues[0]?.message ?? ''),
        );
      } catch (e) {
        window.alert('Falha ao importar: ' + (e as Error).message);
      }
    };
    input.click();
  };

  /** Lê a cópia que voltou e mostra o que mudou nela (decisoes.md#D-57). Não grava nada. */
  const onComparar = () => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'application/json,.json';
    input.onchange = async () => {
      const f = input.files?.[0];
      if (!f) return;
      const planosDoArquivo = lerPlanosDoArquivo(await f.text());
      if (!planosDoArquivo) {
        window.alert('Este arquivo não é um plano do PlanejoEproc.');
        return;
      }
      flushPersist();
      const daqui = listPlanos().map((e) => ({ id: e.id, plano: loadPlano(e.id) }));
      const pares = parearPlanos(planosDoArquivo, daqui, getAtivoId());
      if (pares.length === 0) {
        window.alert(
          'Este arquivo não tem nada em comum com os planos daqui, então não há o que comparar.\n\n' +
            'A comparação serve para uma cópia salva de um plano seu que voltou com mudanças. ' +
            'Se for um plano novo, use "Abrir arquivo".',
        );
        return;
      }
      setComparar({ nomeArquivo: f.name, pares });
    };
    input.click();
  };

  /** Troca o conteúdo de um plano e o mostra na tela. */
  const trocarConteudo = (planoId: string, plano: Plano): Plano => {
    sobrescreverPlano(planoId, plano);
    if (planoId !== getAtivoId()) setAtivo(planoId);
    // Setor novo que veio na proposta entra na lista da unidade.
    hidratarSetores(somenteLeitura);
    const gravado = loadPlano(planoId);
    loadPlanoAcao(gravado);
    flushPersist();
    refreshPlanos();
    return gravado;
  };

  /**
   * Leva para o plano o que foi aceito na comparação (decisoes.md#D-59). `antes` é
   * o plano que a pessoa viu: se outra aba o mudou nesse meio-tempo, aplicar
   * apagaria essa mudança.
   */
  const onAplicarProposta = (planoId: string, antes: Plano, depois: Plano): Plano | null => {
    if (somenteLeitura) return null;
    flushPersist();
    if (!mesmoConteudo(loadPlano(planoId), antes)) {
      window.alert('O plano mudou em outra aba enquanto você comparava. Nada foi aplicado. Feche a comparação e abra o arquivo de novo.');
      return null;
    }
    if (!guardarAntesDeAplicar(planoId, antes)) {
      window.alert('Não foi possível guardar uma cópia do plano de antes, então nada foi aplicado. Pode ser falta de espaço no navegador.');
      return null;
    }
    return trocarConteudo(planoId, depois);
  };

  const versaoAnterior = useMemo(
    () => (ativoId === null || somenteLeitura ? undefined : antesDeAplicar(ativoId)),
    // `planos` muda a cada gravação da lista, inclusive ao aplicar e ao desfazer.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [ativoId, somenteLeitura, planos],
  );
  const onDesfazerAplicacao = () => {
    if (!versaoAnterior) return;
    const quando = new Date(versaoAnterior.em).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
    const ok = window.confirm(
      `Voltar o plano ao que era em ${quando}, antes de receber a proposta?\n\n` +
        'O que você mudou no plano depois disso também se perde.',
    );
    if (!ok) return;
    cancelPersist();
    esquecerAplicacao(versaoAnterior.planoId);
    trocarConteudo(versaoAnterior.planoId, versaoAnterior.plano);
  };

  const onSalvarCopiaAtivo = () => {
    const plano = {
      ...useCanvasStore.getState().getPlano(),
      exportedAt: new Date().toISOString(),
    };
    // Se esta cópia voltar com propostas, é contra ela que se compara.
    flushPersist();
    const id = getAtivoId();
    if (id !== null) registrarEnvio(id, loadPlano(id));
    const nome = safeFileName(plano.planoNome || 'plano', 'plano');
    downloadJson(`${nome}-${hojeIso()}.json`, plano);
  };

  const onSalvarTodos = () => {
    // flushPersist garante que o ativo, que pode ter saves pendentes, esteja
    // gravado antes de lermos do storage.
    flushPersist();
    const entries = listPlanos();
    if (entries.length === 0) {
      window.alert('Nenhum plano salvo no navegador.');
      return;
    }
    for (const e of entries) registrarEnvio(e.id, loadPlano(e.id));
    baixarPacote();
  };

  /* ============================================================================
   * Sincronização
   *
   * Pull e push gravam direto no storage, fora da store do canvas — podem
   * afetar planos diferentes do ativo, ou o próprio ativo. Daí o flush antes
   * (para não perder uma edição pendente) e, no caso do pull, o recarregar
   * depois: o plano aberto no canvas pode ter sido sobrescrito ou excluído.
   * ========================================================================== */

  const onPull = useCallback(async () => {
    flushPersist();
    await baixarDoServidor();
    refreshPlanos();
    hidratarSetores(somenteLeitura);
    const atual = getAtivoId();
    loadPlanoAcao(atual !== null ? loadPlano(atual) : planoVazio());
  }, [baixarDoServidor, refreshPlanos, hidratarSetores, somenteLeitura, loadPlanoAcao]);

  const onPush = async () => {
    flushPersist();
    await enviarAoServidor();
    refreshPlanos();
  };

  /* ==========================================================================
   * Mundo de fora (só na extensão)
   *
   * Outra aba do editor gravou. Não há rede envolvida: só recarregar o que
   * está na tela. O service worker não escreve mais nada (decisoes.md#D-17),
   * então ele não aparece aqui.
   * ======================================================================== */

  const recarregarDoStorage = useCallback(
    (chaves: string[]) => {
      const atual = getAtivoId();
      const trocou = atual !== ativoIdRef.current;
      // A outra aba apagou o plano daqui: o que estava por gravar era dele, e
      // não pode cair no plano que vai aparecer no lugar.
      if (trocou) cancelPersist();
      hidratarSetores(somenteLeitura);
      refreshPlanos();
      if (trocou) {
        loadPlanoAcao(atual !== null ? loadPlano(atual) : planoVazio());
        return;
      }
      // Mudou outro plano, ou só o índice: o que está na tela não se mexe.
      const chave = atual === null ? null : planKey(atual);
      const setores = chaves.some((c) => c.endsWith(':setores'));
      if (atual === null || chave === null || !(chaves.includes(chave) || setores)) return;
      atualizarPlanoAcao(loadPlano(atual));
    },
    [refreshPlanos, hidratarSetores, somenteLeitura, loadPlanoAcao, atualizarPlanoAcao],
  );

  useSincronizacaoExterna({ aoMudarPlanos: recarregarDoStorage, aoMudarUnidades: relerUnidades });

  // "Ver no fluxo" de uma menção (D-39): abre o plano onde ela está e pede à
  // câmera que vá até o localizador quando o quadro aparecer. O atalho para
  // outro plano (D-40) abre o destino pelo mesmo caminho.
  const verNoFluxo = (alvo: AlvoNoFluxo) => {
    if (alvo.planoId !== ativoId) onSwitchPlano(alvo.planoId);
    setTela('fluxo');
    useCanvasStore.getState().pedirFoco(alvo.noId);
  };

  const alternarFiltroFlag = useCallback(
    (id: string) => {
      const atual = useCanvasStore.getState().filtroFlags;
      setFiltroFlags(
        atual.includes(id) ? atual.filter((x) => x !== id) : [...atual, id],
      );
    },
    [setFiltroFlags],
  );

  const criarNoCentro = () => {
    createNode({
      x: 200 + Math.random() * 80,
      y: 120 + Math.random() * 80,
    });
  };

  // A lista das regras desenha no plano aberto: só existe no Fluxo (D-47).
  const abrirRegrasAtp = () => {
    setTela('fluxo');
    useRegrasQuadroStore.getState().alternarPainel(true);
  };

  // Criar na unidade (D-49) só existe no build com escrita, na extensão, e fora
  // da sessão de visualização: sem uma dessas, nenhum ponto de entrada aparece.
  const abrirCriar =
    CriarNaUnidadeModal !== null && !somenteLeitura && ehExtensao()
      ? () => setShowCriar(true)
      : undefined;

  // Os mesmos rótulos dos menus do cabeçalho: quem acha um comando na busca
  // tem de reconhecê-lo no menu depois (decisoes.md#D-43).
  const tema = useTemaStore((s) => s.tema);
  const alternarTema = useTemaStore((s) => s.alternar);
  const comandosBusca: ComandoBusca[] = [
    { id: 'checklist', rotulo: 'Abrir o checklist', icone: <Icon.Bolt />, executar: () => setShowChecklist(true) },
    {
      id: 'sincronizar',
      rotulo: 'Sincronizar com a unidade',
      icone: <Icon.Sincronizar />,
      executar: () => setShowSincronizar(true),
    },
    ...(abrirCriar
      ? [
          {
            id: 'criar-na-unidade',
            rotulo: 'Criar localizadores na unidade',
            icone: <Icon.Plus />,
            executar: abrirCriar,
          },
        ]
      : []),
    { id: 'comparar', rotulo: 'Comparar com um arquivo', icone: <Icon.Copy />, executar: onComparar },
    { id: 'salvar-copia', rotulo: 'Salvar cópia deste plano', icone: <Icon.Download />, executar: onSalvarCopiaAtivo },
    ...(somenteLeitura ? [] : [{ id: 'novo-plano', rotulo: 'Novo plano', icone: <Icon.File />, executar: onNovo }]),
    { id: 'setores', rotulo: 'Setores', icone: <Icon.Etiqueta />, executar: () => setShowSetores(true) },
    { id: 'catalogo', rotulo: 'Catálogo do órgão', icone: <Icon.Library />, executar: () => setShowCatalogoOrgao(true) },
    { id: 'descarte', rotulo: 'Destinos de descarte', icone: <Icon.Trash />, executar: () => setShowDescarte(true) },
    { id: 'regras-atp', rotulo: 'Regras de ATP da unidade', icone: <Icon.Bolt />, executar: abrirRegrasAtp },
    { id: 'painel', rotulo: 'Ir para o Painel da unidade', icone: <Icon.Predio />, executar: () => setTela('painel') },
    { id: 'mapas', rotulo: 'Ir para os Mapas descritivos', icone: <Icon.Print />, executar: () => setTela('mapas') },
    {
      id: 'tema',
      rotulo: tema === 'escuro' ? 'Usar tema claro' : 'Usar tema escuro',
      icone: tema === 'escuro' ? <Icon.Sol /> : <Icon.Lua />,
      executar: alternarTema,
    },
    ...(variasUnidades
      ? [null, ...unidades.itens.map((u) => u.id)]
          .filter((id) => id !== unidadeAberta)
          .map((id) => ({
            id: `unidade-${id ?? 'principal'}`,
            rotulo: `Abrir a unidade ${nomeDaUnidade(id, unidades)}`,
            icone: <Icon.Predio />,
            executar: () => entrarUnidade(id),
          }))
      : []),
    { id: 'tutorial', rotulo: 'Ver tutorial', icone: <Icon.Ajuda />, executar: () => setTutorialManual(true) },
  ];

  const painelAberto = !!(selectedNode || selectedEdge || selectedGrupo || selectedNota || selectedEntrada);

  // Ao lado do nó novo, para a peça não nascer em cima de nada que o usuário vê.

  // `Editor` só é montado com sessão ativa (ver `App`), mas o seletor devolve
  // o tipo anulável — este guarda mantém o Header com prop não-anulável.
  if (sessao === null) return null;

  return (
    <div className="flex flex-col h-screen">
      <Header
        planoNome={planoNome}
        onPlanoNomeChange={onRenomearAtivo}
        sidebarVisivel={sidebarVisivel}
        onAlternarSidebar={() => setSidebarVisivel((v) => !v)}
        sessao={sessao}
        onTrocarSessao={sairDaSessao}
        somenteLeitura={somenteLeitura}
        onPull={() => void onPull()}
        onPush={() => void onPush()}
        sincronizando={sincronizando}
        publicando={publicando}
        planos={planos}
        ativoId={ativoId}
        onSwitchPlano={onSwitchPlano}
        onRenomearPlano={onRenomearPlano}
        onDuplicarPlano={onDuplicarPlano}
        onExcluirPlano={onExcluirPlano}
        onApagarTodosPlanos={
          sessao.tipo === 'local' ? onApagarTodosPlanos : undefined
        }
        onNovo={onNovo}
        onAbrirArquivo={onAbrirArquivo}
        onComparar={onComparar}
        onDesfazerAplicacao={versaoAnterior && onDesfazerAplicacao}
        onSalvarCopiaAtivo={onSalvarCopiaAtivo}
        onSalvarTodos={onSalvarTodos}
        onSetores={() => setShowSetores(true)}
        onDescarte={() => setShowDescarte(true)}
        onRegrasAtp={abrirRegrasAtp}
        onCatalogoOrgao={() => setShowCatalogoOrgao(true)}
        onSincronizarUnidade={() => setShowSincronizar(true)}
        onCriarNaUnidade={abrirCriar}
        sincronizandoUnidade={sincronizandoUnidade}
        onChecklist={() => setShowChecklist(true)}
        onVerTutorial={() => setTutorialManual(true)}
        stats={stats}
        tela={tela}
        onTelaChange={setTela}
      />

      <div className="flex flex-1 min-h-0">
        {tela === 'painel' && <PainelUnidade />}

        {tela === 'mapas' && (
          <TelaMapas onVerNoFluxo={verNoFluxo} onIrParaFluxo={() => setTela('fluxo')} />
        )}

        {tela === 'fluxo' && sidebarVisivel && (
          <Sidebar
            onCreateNode={criarNoCentro}
            somenteLeitura={somenteLeitura}
            onVerTutorial={() => setTutorialManual(true)}
            flags={flags}
            filtroFlags={filtroFlags}
            onAlternarFiltroFlag={alternarFiltroFlag}
            onGerenciarSetores={() => setShowSetores(true)}
          />
        )}

        {/* O provider envolve também o painel lateral: o atalho (D-30) leva a
            câmera até o localizador a partir de um botão do painel. */}
        {tela === 'fluxo' && (
        <ReactFlowProvider>
        <PainelRegrasUnidade />
        <FlowCanvas planoId={ativoId} onAbrirOutroPlano={verNoFluxo}>
          <BarraBusca />
          <PreviaDesenho />
        </FlowCanvas>
        <PaletaBusca comandos={comandosBusca} />

        <aside
          className="no-print bg-superficie overflow-hidden flex-shrink-0"
          style={{
            width: painelAberto ? 380 : 0,
            borderLeft: painelAberto ? '1px solid var(--borda)' : 'none',
            transition: 'width .15s ease',
          }}
        >
          {selectedNode && (
            <NodePanel
              key={selectedNode.id}
              node={selectedNode}
              onGerenciarSetores={() => setShowSetores(true)}
              onAbrirOutroPlano={verNoFluxo}
            />
          )}
          {selectedEdge && <EdgePanel key={selectedEdge.id} edge={selectedEdge} />}
          {selectedGrupo && <GrupoPanel key={selectedGrupo.id} grupo={selectedGrupo} />}
          {selectedNota && <NotaPanel key={selectedNota.id} nota={selectedNota} />}
          {selectedEntrada && <EntradaPanel key={selectedEntrada.id} entrada={selectedEntrada} />}
        </aside>
        </ReactFlowProvider>
        )}
      </div>

      <CatalogoOrgaoModal
        open={showCatalogoOrgao}
        onClose={() => setShowCatalogoOrgao(false)}
      />
      <DialogoSincronizarUnidade open={showSincronizar} onClose={() => setShowSincronizar(false)} />
      <SincronizacaoUnidadeModal onFechar={resetMensagensUnidade} />
      <DivergenciaUnidadeModal unidadeAberta={unidadeAberta} />
      {comparar && <CompararModal {...comparar} onAplicar={somenteLeitura ? undefined : onAplicarProposta} onFechar={() => setComparar(null)} />}
      {arquivo && (
        <AbrirArquivoModal
          arquivo={arquivo}
          unidadeAberta={unidadeAberta}
          onFechar={() => setArquivo(null)}
          onRecebido={refreshPlanos}
        />
      )}
      <ChecklistModal
        open={showChecklist}
        onClose={() => setShowChecklist(false)}
        onCriarNaUnidade={
          abrirCriar
            ? () => {
                setShowChecklist(false);
                abrirCriar();
              }
            : undefined
        }
      />
      {CriarNaUnidadeModal && showCriar && (
        <Suspense fallback={null}>
          <CriarNaUnidadeModal onClose={() => setShowCriar(false)} />
        </Suspense>
      )}
      <DialogoGerarMapa onGerado={() => setTela('mapas')} />
      <SetoresModal open={showSetores} onClose={() => setShowSetores(false)} />
      <DescarteModal open={showDescarte} onClose={() => setShowDescarte(false)} />
      <SyncResultadoModal onFechar={resetMensagensSync} />
      <CodigosLotacaoModal />
      <AvisoPlanoDanificado
        danificados={danificados}
        onDispensar={() => {
          dispensarDanificados();
          refreshPlanos();
        }}
      />
      <TutorialModal open={tutorialAberto} onFechar={fecharTutorial} />
    </div>
  );
}
