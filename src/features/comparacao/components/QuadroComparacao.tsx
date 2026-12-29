import { createContext, useContext, useEffect, useMemo, useState, type MouseEvent } from 'react';
import {
  Background,
  Controls,
  EdgeLabelRenderer,
  Handle,
  MarkerType,
  MiniMap,
  Position,
  ReactFlow,
  ReactFlowProvider,
  getSmoothStepPath,
  useReactFlow,
  type Edge as SetaFlow,
  type EdgeProps,
  type Node as NoFlow,
  type NodeChange,
  type NodeProps,
} from 'reactflow';
import { KIND_LABELS, nomeEfetivo, type EdgeData, type GrupoLocalizadores, type ItemComparado, type LocalizadorData, type Plano } from '@/domain';
import { EntradaNode } from '@/features/canvas/components/EntradaNode';
import { NotaNode } from '@/features/canvas/components/NotaNode';
import { OFFSET_SMOOTHSTEP, centroDaDobra } from '@/features/canvas/dobra';
import { cn } from '@/utils/cn';
import { DECISAO_LABEL, pedeEscolha, type Decisoes } from '../decisoes';
import { centroDoLugar, lugarDaMudanca, type Traco } from '../quadro';
import { SENTIDO, nomeDaMudanca } from '../textos';

/* ============================================================================
 * O QUADRO DA COMPARAÇÃO (decisoes.md#D-58)
 *
 * Só leitura, com peças de desenho próprias: as do quadro do app leem setores,
 * atalhos e molduras do plano aberto, e aqui o plano é outro. As classes de CSS
 * são as mesmas.
 * ========================================================================== */

export interface AcoesDoQuadro {
  decisoes: Decisoes;
  selecao: ReadonlySet<string>;
  atual: string | null;
  onAbrir: (chave: string) => void;
  onAlternar: (chave: string) => void;
}

interface Marcas {
  mudancas: ItemComparado[];
  traco?: Traco | undefined;
  /** Sem mudança, num quadro que marca: recua para o fundo. */
  apagado: boolean;
}

type DadosNo = LocalizadorData & Marcas & { rotulo: string; setores: Plano['flags'] };
type DadosSeta = EdgeData & Marcas;

const Contexto = createContext<AcoesDoQuadro | null>(null);

/** Etiquetas empilhadas numa seta antes de resumir em "mais N". */
const LIMITE_ETIQUETAS = 4;

function Etiquetas({ mudancas }: { mudancas: ItemComparado[] }) {
  const ctx = useContext(Contexto);
  if (!ctx || mudancas.length === 0) return null;
  const visiveis = mudancas.slice(0, LIMITE_ETIQUETAS);
  const resto = mudancas[LIMITE_ETIQUETAS];
  return (
    <div className="etiquetas-mudanca nodrag nopan">
      {visiveis.map((m) => {
        const decisao = ctx.decisoes.get(m.chave)?.decisao;
        const { sinal, nome } = SENTIDO[m.sentido];
        const titulo = nomeDaMudanca(m);
        return (
          <div
            key={m.chave}
            className={cn('etiqueta-mudanca', m.sentido, ctx.atual === m.chave && 'atual', decisao)}
          >
            <input
              type="checkbox"
              checked={ctx.selecao.has(m.chave)}
              onChange={() => ctx.onAlternar(m.chave)}
              onClick={(e) => e.stopPropagation()}
              aria-label={`Selecionar ${titulo}`}
            />
            <button
              type="button"
              title={`${nome}: ${titulo}${decisao ? ` (${DECISAO_LABEL[decisao].toLowerCase()})` : ''}`}
              onClick={(e) => {
                e.stopPropagation();
                if (e.shiftKey) ctx.onAlternar(m.chave);
                else ctx.onAbrir(m.chave);
              }}
            >
              <b aria-hidden>{sinal}</b>
              <span className="etiqueta-nome">{m.tipo === 'localizador' ? nome : titulo}</span>
              {m.versoes.length > 1 && <span className="etiqueta-decisao">{m.versoes.length} versões</span>}
              {pedeEscolha(m) && !decisao && (
                <span title={m.divergente ? 'Você também mexeu' : 'As propostas divergem'}>⚠</span>
              )}
              {decisao && <span className="etiqueta-decisao">{DECISAO_LABEL[decisao]}</span>}
            </button>
          </div>
        );
      })}
      {resto && (
        <div className="etiqueta-mudanca muda">
          <button type="button" onClick={() => ctx.onAbrir(resto.chave)}>
            mais {mudancas.length - LIMITE_ETIQUETAS}
          </button>
        </div>
      )}
    </div>
  );
}

function LocalizadorMarcado({ data }: NodeProps<DadosNo>) {
  const atalho = data.atalhoPara !== undefined || data.atalhoOutroPlano !== undefined;
  const regras = data.regrasSemMover?.length ?? 0;
  return (
    <div className={cn('marcado', data.traco, data.apagado && 'apagado')}>
      <Etiquetas mudancas={data.mudancas} />
      {atalho ? (
        <div className="pj-atalho">
          <Handle type="target" position={Position.Left} />
          <span className="pj-atalho-seta" aria-hidden>
            {data.atalhoOutroPlano ? '⇥' : '↪'}
          </span>
          <span className="pj-atalho-nome">{data.rotulo || <i>sem destino</i>}</span>
          <Handle type="source" position={Position.Right} />
        </div>
      ) : (
        <div className={cn('pj-node', data.sistema ? 'sistema' : data.ja_criado ? 'created' : 'not-created')}>
          <Handle type="target" position={Position.Left} />
          <div className="pj-node-name">{data.nome || <span className="font-normal italic text-texto-3">Sem nome</span>}</div>
          {data.descricao && <div className="pj-node-desc">{data.descricao}</div>}
          {(data.setores.length > 0 || regras > 0) && (
            <div className="pj-node-flags">
              {data.setores.map((f) => (
                <span key={f.id} className={`flag-chip flag-cor-${f.cor}`} title={f.label}>
                  {f.code}
                </span>
              ))}
              {regras > 0 && (
                <span className="text-[10.5px] text-texto-3">
                  {regras === 1 ? '1 regra sem mover' : `${regras} regras sem mover`}
                </span>
              )}
            </div>
          )}
          <Handle type="source" position={Position.Right} />
        </div>
      )}
    </div>
  );
}

/** Sempre aberta: recolhida, esconderia as mudanças de dentro. */
function MolduraMarcada({ data }: NodeProps<{ grupo: GrupoLocalizadores }>) {
  return (
    <div className={cn('pj-grupo', `pj-grupo-cor-${data.grupo.cor}`)}>
      <div className="pj-grupo-rotulo">
        <span className="truncate pl-1">{data.grupo.rotulo || 'Grupo sem nome'}</span>
      </div>
      <Handle type="target" position={Position.Left} />
      <Handle type="source" position={Position.Right} />
    </div>
  );
}

const COR_TRACO: Record<Traco, string> = { entra: 'var(--ok)', muda: 'var(--aviso)', sai: 'var(--perigo)' };

function SetaMarcada(p: EdgeProps<DadosSeta>) {
  const { data } = p;
  const kind = data?.kind ?? 'manual';
  const [path, x, y] = getSmoothStepPath({
    sourceX: p.sourceX,
    sourceY: p.sourceY,
    targetX: p.targetX,
    targetY: p.targetY,
    sourcePosition: p.sourcePosition,
    targetPosition: p.targetPosition,
    borderRadius: 4,
    offset: OFFSET_SMOOTHSTEP,
    ...centroDaDobra(p, data?.dobra),
  });
  const cor = data?.traco ? COR_TRACO[data.traco] : `var(--aresta-${kind})`;
  const tracejado = data?.traco === 'sai' ? '8 5' : kind === 'manual' ? '4 4' : undefined;
  const regras = data?.subitems.length ?? 0;
  return (
    <>
      <path
        id={p.id}
        d={path}
        fill="none"
        stroke={cor}
        strokeWidth={data?.traco ? 3.2 : 1.8}
        strokeDasharray={tracejado}
        markerEnd={p.markerEnd}
        opacity={data?.apagado ? 0.45 : 1}
      />
      <path d={path} fill="none" stroke="transparent" strokeWidth={18} />
      <EdgeLabelRenderer>
        <div className="rotulo-seta" style={{ transform: `translate(-50%, -50%) translate(${x}px, ${y}px)` }}>
          {data && data.mudancas.length > 0 ? (
            <Etiquetas mudancas={data.mudancas} />
          ) : (
            !data?.apagado && (
              <span className="edge-label" style={{ border: `1px solid ${cor}`, color: cor }}>
                {KIND_LABELS[kind]}
                {regras > 1 && ` (${regras})`}
              </span>
            )
          )}
        </div>
      </EdgeLabelRenderer>
    </>
  );
}

const nodeTypes = { localizador: LocalizadorMarcado, moldura: MolduraMarcada, nota: NotaNode, entrada: EntradaNode };
const edgeTypes = { marcada: SetaMarcada };

interface QuadroComparacaoProps extends AcoesDoQuadro {
  plano: Plano;
  /** Vazio nas visões sem marcação. */
  mudancas: readonly ItemComparado[];
  tracos: ReadonlyMap<string, Traco>;
  /** Levar a câmera até uma mudança. `n` distingue dois pedidos para a mesma. */
  foco: { chave: string; n: number } | null;
}

export function QuadroComparacao(props: QuadroComparacaoProps) {
  // Provider próprio: o do app é o do quadro que está atrás da janela.
  return (
    <ReactFlowProvider>
      <Quadro {...props} />
    </ReactFlowProvider>
  );
}

function Quadro({ plano, mudancas, tracos, foco, ...acoes }: QuadroComparacaoProps) {
  const marca = mudancas.length > 0;
  const { setCenter, getZoom } = useReactFlow();
  // No ReactFlow 11 a medida só sobrevive à troca da lista se quem a guarda devolver.
  const [medidas, setMedidas] = useState<ReadonlyMap<string, { width: number; height: number }>>(new Map());
  const onNodesChange = (changes: NodeChange[]) => {
    const novas = changes.flatMap((c) => (c.type === 'dimensions' && c.dimensions ? [[c.id, c.dimensions] as const] : []));
    if (novas.length) setMedidas((m) => new Map([...m, ...novas]));
  };

  const porLugar = useMemo(() => {
    const m = new Map<string, ItemComparado[]>();
    for (const x of mudancas) {
      const { id } = lugarDaMudanca(x);
      m.set(id, [...(m.get(id) ?? []), x]);
    }
    return m;
  }, [mudancas]);

  const base = useMemo((): NoFlow[] => {
    const marcas = (id: string): Marcas => ({
      mudancas: porLugar.get(id) ?? [],
      traco: marca ? tracos.get(id) : undefined,
      apagado: marca && !tracos.has(id),
    });
    return [
      ...(plano.grupos ?? []).map((g) => ({
        id: g.id,
        type: 'moldura',
        position: g.position,
        data: { grupo: g },
        style: { width: g.largura, height: g.altura },
        zIndex: -1,
      })),
      ...plano.nodes.map((n) => ({
        id: n.id,
        type: 'localizador',
        position: n.position,
        data: {
          ...n.data,
          ...marcas(n.id),
          rotulo: nomeEfetivo(plano.nodes, n.id),
          setores: plano.flags.filter((f) => n.data.flags.includes(f.id)),
        } satisfies DadosNo,
      })),
      ...(plano.notas ?? []).map((nota) => ({ id: nota.id, type: 'nota', position: nota.position, data: { nota } })),
      ...(plano.entradas ?? []).map((e) => ({ id: e.id, type: 'entrada', position: e.position, data: { entrada: e } })),
    ];
  }, [plano, porLugar, tracos, marca]);
  const nodes = useMemo(() => base.map((n) => ({ ...n, ...medidas.get(n.id) })), [base, medidas]);

  const edges = useMemo(
    () =>
      plano.edges.map((e): SetaFlow<DadosSeta> => {
        const traco = marca ? tracos.get(e.id) : undefined;
        return {
          id: e.id,
          source: e.source,
          target: e.target,
          type: 'marcada',
          data: { ...e.data, mudancas: porLugar.get(e.id) ?? [], traco, apagado: marca && !traco },
          // A cor da própria linha: `var(--…)` não serve no marcador (ver `FlowCanvas`).
          markerEnd: { type: MarkerType.ArrowClosed, color: 'context-stroke', width: traco ? 10 : 14, height: traco ? 10 : 14 },
          zIndex: traco ? 1 : 0,
        };
      }),
    [plano, porLugar, tracos, marca],
  );

  useEffect(() => {
    const m = foco && mudancas.find((x) => x.chave === foco.chave);
    const c = m && centroDoLugar(plano, lugarDaMudanca(m));
    if (!c) return;
    // Depois do enquadramento inicial, que espera os nós serem medidos.
    const t = window.setTimeout(() => setCenter(c.x, c.y, { zoom: Math.max(getZoom(), 0.9), duration: 250 }), 120);
    return () => window.clearTimeout(t);
    // O plano troca de identidade a cada decisão, e isso não é pedido de foco.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [foco]);

  const clicar = (id: string, e: MouseEvent) => {
    const daqui = porLugar.get(id);
    if (!daqui?.[0]) return;
    if (e.shiftKey) daqui.forEach((m) => acoes.onAlternar(m.chave));
    else acoes.onAbrir((daqui.find((m) => m.chave === acoes.atual) ?? daqui[0]).chave);
  };

  return (
    <Contexto.Provider value={acoes}>
      <ReactFlow
        // Os marcadores das setas levam o id do quadro; sem ele, os dois quadros
        // da página disputariam os mesmos.
        id="comparacao"
        className="quadro-comparacao"
        nodes={nodes}
        edges={edges}
        onNodesChange={onNodesChange}
        onNodeClick={(e, n) => clicar(n.id, e)}
        onEdgeClick={(e, s) => clicar(s.id, e)}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        nodesDraggable={false}
        nodesConnectable={false}
        nodesFocusable={false}
        edgesFocusable={false}
        elementsSelectable={false}
        selectionKeyCode={null}
        deleteKeyCode={null}
        zoomOnDoubleClick={false}
        minZoom={0.15}
        maxZoom={1.8}
        fitView
        fitViewOptions={{ padding: 0.12, maxZoom: 1 }}
      >
        <Background gap={20} size={1} color="var(--grade-ponto)" />
        <Controls showInteractive={false} position="bottom-left" />
        <MiniMap
          pannable
          zoomable
          style={{ width: 140, height: 90, background: 'var(--superficie)', border: '1px solid var(--borda)', borderRadius: 6 }}
          maskColor="transparent"
          nodeColor={(n) => {
            const t = marca ? tracos.get(n.id) : undefined;
            return t ? COR_TRACO[t] : 'var(--borda-forte)';
          }}
        />
      </ReactFlow>
    </Contexto.Provider>
  );
}
