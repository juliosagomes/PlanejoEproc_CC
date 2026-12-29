import { useEffect, useMemo, useState } from 'react';
import { Icon } from '@/components/Icon';
import type { ResultadoItem, StatusExecucao } from '@/infra/eproc/tiposCriacao';
import type { ItemPlanejado } from '../planejar';
import { useCriacaoStore } from '../store';

interface CriarNaUnidadeModalProps {
  onClose: () => void;
}

/**
 * "Criar localizadores na unidade" (decisoes.md#D-49): a prévia, o andamento e o
 * relatório numa tela só. Quem a monta (o `App`) só o faz com a escrita ligada, e
 * a carrega sob demanda: o build da loja não leva este arquivo.
 *
 * Tudo aqui é conferência. O que vai para o Eproc é o que a pessoa vê na prévia,
 * marcado por ela, e o botão diz quantos e onde.
 */

const ROTULO_STATUS: Record<StatusExecucao, string> = {
  criado: 'Criado',
  jaExistia: 'Já existia',
  falhou: 'Não criado',
  naoConfirmado: 'Não confirmado',
  naoTentado: 'Não tentado',
};

const COR_STATUS: Record<StatusExecucao, string> = {
  criado: 'var(--ok)',
  jaExistia: 'var(--texto-3)',
  falhou: 'var(--perigo)',
  naoConfirmado: 'var(--aviso-texto)',
  naoTentado: 'var(--texto-3)',
};

function plural(n: number, um: string, varios: string): string {
  return `${n} ${n === 1 ? um : varios}`;
}

export function CriarNaUnidadeModal({ onClose }: CriarNaUnidadeModalProps) {
  const fase = useCriacaoStore((s) => s.fase);
  const plano = useCriacaoStore((s) => s.plano);
  const escolhidos = useCriacaoStore((s) => s.escolhidos);
  const destino = useCriacaoStore((s) => s.destino);
  const erro = useCriacaoStore((s) => s.erro);
  const progresso = useCriacaoStore((s) => s.progresso);
  const resultado = useCriacaoStore((s) => s.resultado);
  const releitura = useCriacaoStore((s) => s.releitura);
  const releituraErro = useCriacaoStore((s) => s.releituraErro);
  const abrir = useCriacaoStore((s) => s.abrir);
  const alternar = useCriacaoStore((s) => s.alternar);
  const marcarExistentes = useCriacaoStore((s) => s.marcarExistentes);
  const confirmar = useCriacaoStore((s) => s.confirmar);
  const cancelarLote = useCriacaoStore((s) => s.cancelarLote);
  const fechar = useCriacaoStore((s) => s.fechar);
  const [copiado, setCopiado] = useState(false);

  // Abre já conferindo: a prévia nasce da leitura da aba, não de um clique extra.
  useEffect(() => {
    void abrir();
    return () => fechar();
  }, [abrir, fechar]);

  const grupos = useMemo(() => {
    const por = (e: ItemPlanejado['estado']) => (plano?.itens ?? []).filter((p) => p.estado === e);
    return {
      criar: por('criar'),
      jaExiste: por('jaExiste'),
      jaMarcado: por('jaMarcado'),
      bloqueado: por('bloqueado'),
    };
  }, [plano]);

  const marcados = grupos.criar.filter((p) => escolhidos.has(p.item.chave)).length;
  const ocupado = fase === 'preparando' || fase === 'executando';
  const siglaDe = (chave: string) =>
    plano?.itens.find((p) => p.item.chave === chave)?.item.sigla || chave;

  const relatorio = (): string => {
    const linhas = (resultado?.resultados ?? []).map(
      (r: ResultadoItem) => `${ROTULO_STATUS[r.status]}: ${siglaDe(r.chave)}${r.motivo ? ` (${r.motivo})` : ''}`,
    );
    return [`Criar na unidade — ${destino ?? 'unidade'}`, ...linhas].join('\n');
  };

  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(relatorio());
      setCopiado(true);
      window.setTimeout(() => setCopiado(false), 1800);
    } catch {
      setCopiado(false);
    }
  };

  const fecharSePode = () => {
    if (!ocupado) onClose();
  };

  return (
    <>
      <div className="scrim no-print" onClick={fecharSePode} />
      <div
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-label="Criar localizadores na unidade"
        style={{ width: 'min(560px, 94vw)' }}
      >
        <div className="px-5 pt-4 pb-3 flex items-start gap-3" style={{ borderBottom: '1px solid var(--borda)' }}>
          <div
            className="flex items-center justify-center flex-shrink-0"
            style={{
              width: 32,
              height: 32,
              borderRadius: 8,
              background: 'var(--destaque-suave)',
              border: '1px solid var(--destaque-borda)',
              color: 'var(--destaque)',
            }}
          >
            <Icon.Plus />
          </div>
          <div className="flex-1 min-w-0">
            <div className="section-h">Criar localizadores na unidade</div>
            <div className="text-[12px] text-texto-3 mt-0.5">
              {destino ? `Destino: ${destino}` : 'Cria no Eproc o que está no plano e ainda não existe lá.'}
            </div>
          </div>
        </div>

        <div className="flex-1 overflow-auto p-5 flex flex-col gap-4" style={{ maxHeight: '60vh' }}>
          {fase === 'preparando' && (
            <p className="text-[12.5px] text-texto-2" role="status" aria-live="polite">
              Conferindo a unidade na aba do Eproc. Só leitura.
            </p>
          )}

          {fase === 'previa' && (
            <>
              {erro && (
                <p className="text-[12.5px] leading-snug" role="alert" style={{ color: 'var(--perigo)' }}>
                  {erro}
                </p>
              )}
              {plano?.semCatalogo && (
                <p className="text-[12.5px] text-texto-2 leading-snug">
                  Ainda não há a lista de localizadores da unidade. Use <b>Unidade → Sincronizar com a unidade</b> e
                  volte aqui: sem ela não dá para saber o que já existe.
                </p>
              )}
              {plano && !plano.semCatalogo && plano.itens.length === 0 && (
                <p className="text-[12.5px] text-texto-2">O plano não tem localizadores para criar.</p>
              )}

              {grupos.criar.length > 0 && (
                <Bloco titulo={`Vai criar (${grupos.criar.length})`}>
                  {grupos.criar.map((p) => (
                    <label key={p.item.chave} className="flex items-start gap-2 py-1 cursor-pointer text-[12.5px]">
                      <input
                        type="checkbox"
                        className="pj-check mt-0.5"
                        checked={escolhidos.has(p.item.chave)}
                        onChange={() => alternar(p.item.chave)}
                      />
                      <span className="min-w-0 break-words">
                        {p.item.sigla}
                        {p.nodeIds.length > 1 && (
                          <span className="text-texto-3"> · {p.nodeIds.length} cópias no plano</span>
                        )}
                        {p.item.descricao && (
                          <span className="block text-[11.5px] text-texto-3">{p.item.descricao}</span>
                        )}
                      </span>
                    </label>
                  ))}
                </Bloco>
              )}

              {grupos.jaExiste.length > 0 && (
                <Bloco
                  titulo={`Já existe na unidade (${grupos.jaExiste.length})`}
                  nota="Nada é enviado para estes. Ao confirmar, só ficam marcados como criados no plano."
                >
                  {grupos.jaExiste.map((p) => (
                    <Linha key={p.item.chave} texto={p.item.sigla} />
                  ))}
                </Bloco>
              )}

              {grupos.jaMarcado.length > 0 && (
                <Bloco titulo={`Marcados como criados, mas a unidade não tem (${grupos.jaMarcado.length})`}>
                  {grupos.jaMarcado.map((p) => (
                    <Linha key={p.item.chave} texto={p.item.sigla} aviso={p.motivo} />
                  ))}
                </Bloco>
              )}

              {grupos.bloqueado.length > 0 && (
                <Bloco titulo={`Bloqueados (${grupos.bloqueado.length})`}>
                  {grupos.bloqueado.map((p) => (
                    <Linha key={p.item.chave} texto={p.item.sigla || '(sem nome)'} aviso={p.motivo} />
                  ))}
                </Bloco>
              )}

              {marcados > 0 && destino && (
                <p className="text-[12px] text-texto-2 leading-snug" style={{ borderTop: '1px solid var(--borda)', paddingTop: 10 }}>
                  Vou criar <b>{plural(marcados, 'localizador', 'localizadores')}</b> em <b>{destino}</b>. O app não
                  desfaz: para tirar um localizador criado, desative-o no Eproc.
                </p>
              )}
            </>
          )}

          {fase === 'executando' && (
            <div role="status" aria-live="polite" className="flex flex-col gap-2">
              <p className="text-[13px] font-semibold">
                {progresso && progresso.total > 0
                  ? `Criando ${Math.min(progresso.feitos + 1, progresso.total)} de ${progresso.total}…`
                  : 'Criando…'}
              </p>
              {progresso?.atual && <p className="text-[12px] text-texto-3 break-words">{progresso.atual}</p>}
              <p className="text-[12px] text-texto-3 leading-snug">
                Não feche, não recarregue nem use a aba do Eproc enquanto isso roda. Se precisar parar, “Parar” interrompe
                antes do próximo; o que já foi enviado fica lá.
              </p>
            </div>
          )}

          {fase === 'resultado' && (
            <>
              {erro && (
                <p className="text-[12.5px] leading-snug" role="alert" style={{ color: 'var(--perigo)' }}>
                  {erro}
                </p>
              )}
              {resultado?.erro && (
                <p className="text-[12.5px] leading-snug" role="alert" style={{ color: 'var(--perigo)' }}>
                  Nada foi criado. {resultado.erro}
                </p>
              )}
              {resultado?.interrompido && (
                <p className="text-[12.5px] leading-snug" role="alert" style={{ color: 'var(--aviso-texto)' }}>
                  O lote parou: {resultado.interrompido}
                </p>
              )}
              {resultado && !resultado.erro && (
                <ul className="flex flex-col" style={{ borderTop: '1px solid var(--borda)' }}>
                  {resultado.resultados.map((r, i) => (
                    <li
                      key={`${r.chave}-${i}`}
                      className="py-1.5 text-[12.5px] flex items-baseline gap-2"
                      style={{ borderBottom: '1px solid var(--borda)' }}
                    >
                      <span className="font-semibold flex-shrink-0" style={{ color: COR_STATUS[r.status], minWidth: 96 }}>
                        {ROTULO_STATUS[r.status]}
                      </span>
                      <span className="min-w-0 break-words">
                        {siglaDe(r.chave)}
                        {r.motivo && <span className="block text-[11.5px] text-texto-3">{r.motivo}</span>}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
              {releitura === 'pendente' && (
                <p className="text-[12px] text-texto-3" role="status" aria-live="polite">
                  Atualizando a lista da unidade…
                </p>
              )}
              {releitura === 'ok' && (
                <p className="text-[12px] text-texto-3">
                  Lista da unidade atualizada: os localizadores novos já estão no catálogo.
                </p>
              )}
              {releitura === 'falhou' && (
                <p className="text-[12px]" style={{ color: 'var(--aviso-texto)' }}>
                  Não consegui reler a unidade{releituraErro ? `: ${releituraErro}` : '.'} Use Unidade → Sincronizar com
                  a unidade para atualizar.
                </p>
              )}
            </>
          )}
        </div>

        <div className="px-5 py-3 flex items-center gap-2" style={{ borderTop: '1px solid var(--borda)', background: 'var(--fundo)' }}>
          <div className="flex-1" />
          {fase === 'resultado' && resultado && !resultado.erro && (
            <button type="button" className="btn btn-ghost" onClick={() => void copiar()}>
              {copiado ? 'Copiado ✓' : 'Copiar relatório'}
            </button>
          )}
          {fase === 'executando' && (
            <button type="button" className="btn btn-ghost" onClick={() => void cancelarLote()}>
              Parar
            </button>
          )}
          {fase !== 'executando' && (
            <button type="button" className="btn btn-ghost" onClick={onClose} disabled={ocupado}>
              {fase === 'resultado' ? 'Fechar' : 'Cancelar'}
            </button>
          )}
          {fase === 'previa' && marcados === 0 && grupos.jaExiste.length > 0 && (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
                marcarExistentes();
                onClose();
              }}
            >
              Marcar {plural(grupos.jaExiste.length, 'localizador', 'localizadores')} como já criado
              {grupos.jaExiste.length === 1 ? '' : 's'}
            </button>
          )}
          {fase === 'previa' && marcados > 0 && (
            <button
              type="button"
              className="btn btn-primary"
              disabled={!destino || !!erro}
              onClick={() => void confirmar()}
            >
              <Icon.Plus /> Criar {plural(marcados, 'localizador', 'localizadores')} no Eproc
            </button>
          )}
        </div>
      </div>
    </>
  );
}

function Bloco({ titulo, nota, children }: { titulo: string; nota?: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="section-h mb-1">{titulo}</div>
      {nota && <div className="text-[11.5px] text-texto-3 mb-1 leading-snug">{nota}</div>}
      <div className="flex flex-col">{children}</div>
    </div>
  );
}

function Linha({ texto, aviso }: { texto: string; aviso?: string | undefined }) {
  return (
    <div className="py-1 text-[12.5px]">
      <span className="break-words">{texto}</span>
      {aviso && <span className="block text-[11.5px] text-texto-3 leading-snug">{aviso}</span>}
    </div>
  );
}
