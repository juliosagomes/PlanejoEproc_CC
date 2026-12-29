import { ehDestinoDescarte, type LocalizadorOrgao } from '@/domain';
import { Icon } from '@/components/Icon';
import { PanelHeader } from '@/components/PanelHeader';
import { LocalizadorNomeInput } from '@/features/catalogo/components/LocalizadorNomeInput';
import { useSugestoesLocalizador } from '@/features/catalogo/sugestoes';
import { useDescarteStore } from '@/features/descarte/store';
import { cn } from '@/utils/cn';
import { useCanvasStore, type FlowNode } from '../store';
import { AcoesPreferenciaisBloco } from './AcoesPreferenciaisBloco';
import { AtalhoOutroPlanoPanel } from './AtalhoOutroPlanoPanel';
import { AtalhoPanel } from './AtalhoPanel';
import { AtalhosDoLocalizador } from './AtalhosDoLocalizador';
import { LigacoesDoLocalizador } from './LigacoesDoLocalizador';
import { RegrasSemMoverBloco } from './RegrasSemMoverBloco';

interface NodePanelProps {
  node: FlowNode;
  /** Abre a tela geral dos setores da unidade. */
  onGerenciarSetores: () => void;
  /** Abre outro plano com o localizador em foco (decisoes.md#D-40). */
  onAbrirOutroPlano: (alvo: { planoId: string; noId: string }) => void;
}

export function NodePanel({ node, onGerenciarSetores, onAbrirOutroPlano }: NodePanelProps) {
  if (node.data.atalhoOutroPlano !== undefined) {
    return <AtalhoOutroPlanoPanel node={node} onAbrirOutroPlano={onAbrirOutroPlano} />;
  }
  if (node.data.atalhoPara !== undefined) return <AtalhoPanel node={node} />;
  return <LocalizadorPanel node={node} onGerenciarSetores={onGerenciarSetores} />;
}

function LocalizadorPanel({ node, onGerenciarSetores }: Omit<NodePanelProps, 'onAbrirOutroPlano'>) {
  const updateNode = useCanvasStore((s) => s.updateNode);
  const deleteNode = useCanvasStore((s) => s.deleteNode);
  const somenteLeitura = useCanvasStore((s) => s.somenteLeitura);
  const flags = useCanvasStore((s) => s.flags);
  const toggleFlagNoNo = useCanvasStore((s) => s.toggleFlagNoNo);
  const itensCatalogo = useSugestoesLocalizador();
  const data = node.data;
  const ehDescarte = useDescarteStore((s) => ehDestinoDescarte(data.nome, s.nomes));

  // Localizador de sistema não recebe `ja_criado`: o eixo "a secretaria já criou
  // isto no Eproc?" não se aplica a um padrão que existe em todas as unidades, e
  // marcá-lo o mandaria para o checklist como tarefa concluída de algo que nunca
  // foi tarefa.
  const onPickFromCatalogo = (item: LocalizadorOrgao) =>
    updateNode(node.id, {
      nome: item.nome,
      ja_criado: !item.sistema,
      sistema: item.sistema ?? false,
    });

  // Digitar à mão limpa a marca de sistema. Diferente de `ja_criado`, que é um
  // checkbox do usuário e por isso sobrevive à digitação livre, `sistema` é fato
  // sobre o catálogo: mantê-lo com o nome já editado seria uma marca mentindo.
  const onChangeNome = (nome: string) =>
    updateNode(node.id, data.sistema ? { nome, sistema: false } : { nome });

  return (
    <div className="flex flex-col h-full">
      <PanelHeader
        eyebrow="Nó · Localizador"
        title={data.nome || 'Sem nome'}
        right={
          somenteLeitura ? undefined : (
            <button
              type="button"
              className="btn btn-sm btn-ghost"
              onClick={() => deleteNode(node.id)}
            >
              <Icon.Trash /> Remover
            </button>
          )
        }
      />
      {/* Um `fieldset[disabled]` desliga todo controle aninhado de uma vez. É
          a diferença entre um lugar para acertar e trinta — e o guarda do store
          continua embaixo, para o que não é controle de formulário.
          `display: contents` mantém o layout: o fieldset desaparece da caixa,
          só a semântica fica. */}
      <div className="flex-1 overflow-auto scroll p-4 flex flex-col gap-3.5">
      <fieldset disabled={somenteLeitura} className="contents">
        <div>
          <label className="label">Nome do localizador</label>
          <LocalizadorNomeInput
            value={data.nome}
            itens={itensCatalogo}
            autoFocus={!somenteLeitura}
            onChangeNome={onChangeNome}
            onPickFromCatalogo={onPickFromCatalogo}
            onDeleteEmpty={() => {
              // Segurar Delete para limpar o nome não pode apagar o localizador
              // inteiro, com as setas e as regras, sem perguntar.
              if (window.confirm('Apagar este localizador do plano, com as setas e as regras dele?')) {
                deleteNode(node.id);
              }
            }}
          />
          {data.sistema && (
            <div className="text-[11.5px] text-texto-3 leading-snug mt-1.5">
              Localizador padrão do Eproc — existe em todas as unidades e não é
              criado pela secretaria.
            </div>
          )}
        </div>

        {/* Logo abaixo do nome, como status (decisoes.md#D-44). Sem "Já
            existe no Eproc" para localizador de sistema: a caixa
            desmarcada afirmaria que falta criá-lo, e a marcada, que alguém o
            criou. Nenhuma das duas é verdade — ele simplesmente está lá. */}
        {!data.sistema && (
          <div
            className="flex items-center gap-2.5 px-3 py-2.5 rounded-lg"
            style={{
              background: data.ja_criado ? 'var(--ok-suave)' : 'var(--superficie-2)',
              border: `1px solid ${data.ja_criado ? 'var(--ok-borda)' : 'var(--borda)'}`,
            }}
          >
            <input
              type="checkbox"
              className="pj-check"
              checked={data.ja_criado}
              onChange={(e) => updateNode(node.id, { ja_criado: e.target.checked })}
              id={`chk-${node.id}`}
            />
            <label
              htmlFor={`chk-${node.id}`}
              className="flex-1 text-[12.5px] font-medium cursor-pointer"
            >
              Já existe no Eproc
              <div className="text-[11px] text-texto-3 font-normal mt-px">
                Marque quando o localizador estiver criado.
              </div>
            </label>
          </div>
        )}

        {ehDescarte && (
          <div className="text-[11.5px] leading-snug rounded-lg px-3 py-2" style={{ background: 'var(--aviso-suave)', border: '1px solid var(--aviso-borda)', color: 'var(--aviso-texto)' }}>
            Este é um destino de descarte da unidade. Regra que termina aqui não
            move o processo: em vez da seta, pendure-a no localizador de origem,
            em “Regras que não movem”.
          </div>
        )}
      </fieldset>

        {/* Fora do `fieldset`: navegar pelo fluxo vale também em visualização. */}
        <LigacoesDoLocalizador node={node} ehDescarte={ehDescarte} />

      <fieldset disabled={somenteLeitura} className="contents">
        <AcoesPreferenciaisBloco node={node} />

        <RegrasSemMoverBloco node={node} />

        <div>
          <label className="label">Descrição</label>
          <textarea
            className="textarea"
            rows={2}
            value={data.descricao ?? ''}
            onChange={(e) => updateNode(node.id, { descricao: e.target.value })}
            placeholder="Para que serve esta etapa…"
          />
        </div>

        <div>
          <div className="flex items-baseline justify-between gap-2">
            <label className="label">Setores e marcadores (opcional)</label>
            <button
              type="button"
              className="text-[11px] text-texto-3 hover:text-texto underline"
              onClick={onGerenciarSetores}
            >
              Gerenciar
            </button>
          </div>
          {flags.length === 0 ? (
            <div className="text-[11.5px] text-texto-3 leading-snug">
              Nenhum setor definido nesta unidade.
            </div>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {flags.map((f) => {
                const ativa = data.flags.includes(f.id);
                return (
                  <button
                    key={f.id}
                    type="button"
                    className={cn('btn btn-sm', ativa && 'btn-primary')}
                    aria-pressed={ativa}
                    onClick={() => toggleFlagNoNo(node.id, f.id)}
                  >
                    <span
                      className={`flag-chip flag-cor-${f.cor}`}
                      style={
                        ativa
                          ? // Herda a cor do botão primário, que se inverte com o tema.
                            {
                              background: 'color-mix(in srgb, currentColor 18%, transparent)',
                              color: 'inherit',
                            }
                          : undefined
                      }
                    >
                      {f.code}
                    </span>
                    {f.label}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <AtalhosDoLocalizador node={node} />

        <div>
          <label className="label">Observação</label>
          <textarea
            className="textarea"
            rows={3}
            value={data.observacao ?? ''}
            onChange={(e) => updateNode(node.id, { observacao: e.target.value })}
            placeholder="Notas livres…"
          />
        </div>
      </fieldset>
      </div>
    </div>
  );
}
