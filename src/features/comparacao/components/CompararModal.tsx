import { useMemo, useState } from 'react';
import { aplicarMudancas, compararPlanos, envioDeOrigem, type Mudanca, type Plano } from '@/domain';
import { Alternador } from '@/components/Alternador';
import { useJanela } from '@/components/useJanela';
import { listEnvios } from '@/infra/storage';
import { cn } from '@/utils/cn';
import { DECISAO_LABEL, decidir, type Decisao, type Decisoes, type Resultado } from '../decisoes';
import type { Par } from '../parear';
import { comPendencias } from '../pendencias';
import { planoMarcado, tracosDoQuadro } from '../quadro';
import { SENTIDO, TIPO_LABEL, nomeDaMudanca } from '../textos';
import { DetalheMudanca } from './DetalheMudanca';
import { QuadroComparacao } from './QuadroComparacao';

interface CompararModalProps {
  nomeArquivo: string;
  /** Pelo menos um; o primeiro é o do plano aberto, se estiver no arquivo. */
  pares: Par[];
  /** Grava no plano. Devolve o que ficou gravado, ou `null` se não gravou. Ausente em visualização. */
  onAplicar?: ((planoId: string, antes: Plano, depois: Plano) => Plano | null) | undefined;
  onFechar: () => void;
}

const HOJE = 'hoje';
type Visao = 'plano' | 'lista';
type Versao = 'marcado' | 'hoje' | 'fica';
const SEM_DECISAO: Decisoes = new Map();
const SEM_SELECAO: ReadonlySet<string> = new Set();

const dataHora = (iso: string) =>
  new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });

const quantas = (n: number, um: string, varias: string) => (n === 1 ? `1 ${um}` : `${n} ${varias}`);

/** O que aconteceu além do que foi pedido. Vazio quando não houve surpresa. */
function resumoDoResultado(r: Resultado, mudancas: readonly Mudanca[]): string {
  const nomes = (chaves: string[]) =>
    chaves.flatMap((c) => mudancas.find((m) => m.chave === c) ?? []).map((m) => `"${nomeDaMudanca(m)}"`).join(', ');
  return [
    r.juntas.length > 0 && `Aceita também, porque é necessária: ${nomes(r.juntas)}.`,
    r.devolvidas.length > 0 && `Voltou a ficar sem decisão, porque dependia desta: ${nomes(r.devolvidas)}.`,
    r.pedemEscolha.length > 0 &&
      `${quantas(r.pedemEscolha.length, 'mudança não foi aceita', 'mudanças não foram aceitas')}: você também mexeu, e a escolha é uma a uma.`,
  ]
    .filter(Boolean)
    .join(' ');
}

/** O que mudou num arquivo que voltou (decisoes.md#D-57, D-58). Não altera o plano. */
export function CompararModal({ nomeArquivo, pares, onAplicar, onFechar }: CompararModalProps) {
  const [indice, setIndice] = useState(0);
  const par = pares[indice] ?? pares[0];
  const envios = useMemo(() => (par ? listEnvios(par.planoId) : []), [par]);
  const sugerido = useMemo(() => (par ? (envioDeOrigem(envios, par.proposta)?.id ?? HOJE) : HOJE), [envios, par]);
  // Guardada com o plano: trocar de plano volta à cópia sugerida para ele.
  const [escolha, setEscolha] = useState<{ indice: number; base: string } | null>(null);
  const base = escolha?.indice === indice ? escolha.base : sugerido;
  const lados = useMemo(
    () => par && { enviado: envios.find((e) => e.id === base)?.plano, hoje: par.hoje, proposta: par.proposta },
    [par, envios, base],
  );
  const { mudancas, fora } = useMemo(() => (lados ? compararPlanos(lados) : { mudancas: [], fora: [] }), [lados]);

  const [visao, setVisao] = useState<Visao>('plano');
  const [versao, setVersao] = useState<Versao>('marcado');
  const [chave, setChave] = useState<string | null>(null);
  const [foco, setFoco] = useState<{ chave: string; n: number } | null>(null);
  const [selecao, setSelecao] = useState<ReadonlySet<string>>(SEM_SELECAO);
  const [decisoes, setDecisoes] = useState<Decisoes>(SEM_DECISAO);
  const [aviso, setAviso] = useState('');

  const podePerder = () =>
    decisoes.size === 0 || window.confirm('As decisões tomadas nesta comparação serão perdidas. Continuar?');
  const fechar = () => {
    if (podePerder()) onFechar();
  };
  const ref = useJanela(true, fechar);

  const marcado = useMemo(() => (lados ? planoMarcado(lados, mudancas) : null), [lados, mudancas]);
  const tracos = useMemo(
    () => (lados && marcado ? tracosDoQuadro(lados, mudancas, marcado) : new Map()),
    [lados, mudancas, marcado],
  );
  const comoFica = useMemo(
    () => (lados ? aplicarMudancas(lados, mudancas.filter((m) => decisoes.get(m.chave) === 'aceita')) : null),
    [lados, mudancas, decisoes],
  );
  if (!par || !marcado || !comoFica) return null;

  const grupos = [
    { titulo: 'Você também mexeu', itens: mudancas.filter((m) => m.divergente) },
    { titulo: 'Entram', itens: mudancas.filter((m) => !m.divergente && m.sentido === 'entra') },
    { titulo: 'Mudam', itens: mudancas.filter((m) => !m.divergente && m.sentido === 'muda') },
    { titulo: 'Saem', itens: mudancas.filter((m) => !m.divergente && m.sentido === 'sai') },
  ].filter((g) => g.itens.length > 0);
  const emOrdem = grupos.flatMap((g) => g.itens);
  const atual = mudancas.find((m) => m.chave === chave) ?? emOrdem[0];
  const posicao = atual ? emOrdem.indexOf(atual) : -1;

  const recomecar = () => {
    setChave(null);
    setFoco(null);
    setSelecao(SEM_SELECAO);
    setDecisoes(SEM_DECISAO);
    setAviso('');
  };
  const irPara = (c: string) => {
    setChave(c);
    setAviso('');
    setFoco((f) => ({ chave: c, n: (f?.n ?? 0) + 1 }));
  };
  const alternar = (c: string) =>
    setSelecao((s) => {
      const n = new Set(s);
      if (!n.delete(c)) n.add(c);
      return n;
    });
  const aplicarDecisao = (chaves: string[], d: Decisao | null) => {
    const r = decidir(mudancas, decisoes, chaves, d);
    setDecisoes(r.decisoes);
    setAviso(resumoDoResultado(r, mudancas));
    return r;
  };
  const decidirSelecao = (d: Decisao) => {
    const r = aplicarDecisao([...selecao], d);
    // Continuam marcadas só as que pedem escolha, com a primeira aberta.
    setSelecao(new Set(r.pedemEscolha));
    const primeira = r.pedemEscolha[0];
    if (primeira) {
      setChave(primeira);
      setFoco((f) => ({ chave: primeira, n: (f?.n ?? 0) + 1 }));
    }
  };
  const contar = (d: Decisao) => [...decisoes.values()].filter((x) => x === d).length;
  const semDecisao = mudancas.length - decisoes.size;
  const todasMarcadas = mudancas.length > 0 && selecao.size === mudancas.length;

  const painel = atual && (
    <div className={cn('flex flex-col min-w-0 min-h-0', visao === 'plano' ? 'painel-mudanca' : 'flex-1')}>
      <div className="flex-1 min-h-0 overflow-auto scroll p-5">
        <DetalheMudanca m={atual} mudancas={mudancas} comEnvio={base !== HOJE} />
      </div>
      <div className="px-5 py-3 flex items-center gap-2 flex-wrap" style={{ borderTop: '1px solid var(--borda)' }}>
        <BotoesDecisao
          atual={decisoes.get(atual.chave) ?? null}
          onDecidir={(d) => aplicarDecisao([atual.chave], d)}
        />
      </div>
    </div>
  );

  return (
    <>
      <div className="scrim no-print" onClick={fechar} />
      <div
        ref={ref}
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-label={`Comparar com ${nomeArquivo}`}
        style={{ width: 'min(1680px, 97vw)', height: '95vh', maxHeight: '95vh' }}
      >
        <div className="px-5 pt-3 pb-3 flex items-end gap-4 flex-wrap" style={{ borderBottom: '1px solid var(--borda)' }}>
          <div className="flex-1 min-w-[240px]">
            <h2 className="text-[14px] font-semibold m-0 break-words">Comparar com {nomeArquivo}</h2>
            <div className="text-[12px] text-texto-2 mt-0.5">
              {mudancas.length === 0
                ? 'Nenhuma diferença no fluxo'
                : quantas(mudancas.length, 'mudança proposta', 'mudanças propostas')}
              {pares.length === 1 && ` em "${par.hoje.planoNome}"`}
            </div>
          </div>
          {pares.length > 1 && (
            <label className="text-[12px] text-texto-2 flex flex-col gap-1">
              Plano
              <select
                className="input"
                style={{ width: 230 }}
                value={indice}
                onChange={(e) => {
                  if (!podePerder()) return;
                  recomecar();
                  setIndice(Number(e.target.value));
                }}
              >
                {pares.map((p, i) => (
                  <option key={i} value={i}>
                    {p.hoje.planoNome || 'Plano sem título'}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label className="text-[12px] text-texto-2 flex flex-col gap-1">
            Mudanças em relação a
            <select
              className="input"
              style={{ width: 275 }}
              value={base}
              onChange={(e) => {
                if (!podePerder()) return;
                recomecar();
                setEscolha({ indice, base: e.target.value });
              }}
            >
              {envios.map((e) => (
                <option key={e.id} value={e.id}>
                  Cópia salva em {dataHora(e.em)}
                </option>
              ))}
              <option value={HOJE}>Plano de hoje</option>
            </select>
          </label>
        </div>

        {base === HOJE && mudancas.length > 0 && (
          <div className="px-5 py-2 text-[12px] text-texto-2 bg-superficie-2" style={{ borderBottom: '1px solid var(--borda)' }}>
            {envios.length === 0 && 'Não há cópia salva deste plano. '}O que você mudou depois de enviar o plano também
            aparece aqui, como se a proposta o desfizesse.
          </div>
        )}

        {atual && (
          <div
            className="px-5 py-2 flex items-center gap-3 flex-wrap text-[12px]"
            style={{ borderBottom: '1px solid var(--borda)' }}
          >
            <Alternador<Visao>
              rotulo="Ver as mudanças"
              opcoes={[
                { id: 'plano', label: 'No plano' },
                { id: 'lista', label: 'Em lista' },
              ]}
              valor={visao}
              onChange={(v) => {
                setVisao(v);
                // Do item aberto na lista para o lugar dele no quadro.
                if (v === 'plano' && chave) irPara(chave);
              }}
            />
            {visao === 'plano' && (
              <>
                <Alternador<Versao>
                  rotulo="Versão do plano"
                  opcoes={[
                    { id: 'marcado', label: 'Com marcações' },
                    { id: 'hoje', label: 'Como está hoje' },
                    { id: 'fica', label: 'Como fica' },
                  ]}
                  valor={versao}
                  onChange={setVersao}
                />
                {versao === 'marcado' && (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      className="btn btn-sm"
                      aria-label="Mudança anterior"
                      onClick={() => irPara(emOrdem[(posicao - 1 + emOrdem.length) % emOrdem.length]?.chave ?? atual.chave)}
                    >
                      ←
                    </button>
                    <span className="text-texto-2 px-1 tabular-nums">
                      {posicao + 1} de {emOrdem.length}
                    </span>
                    <button
                      type="button"
                      className="btn btn-sm"
                      aria-label="Próxima mudança"
                      onClick={() => irPara(emOrdem[(posicao + 1) % emOrdem.length]?.chave ?? atual.chave)}
                    >
                      →
                    </button>
                  </div>
                )}
              </>
            )}
            <span className="flex-1" />
            {selecao.size > 0 && (
              <div className="flex items-center gap-2" role="group" aria-label="Mudanças selecionadas">
                <span className="font-medium">{quantas(selecao.size, 'selecionada', 'selecionadas')}</span>
                <BotoesDecisao atual={null} onDecidir={(d) => d && decidirSelecao(d)} />
              </div>
            )}
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => setSelecao(todasMarcadas ? SEM_SELECAO : new Set(mudancas.map((m) => m.chave)))}
            >
              {todasMarcadas ? 'Desmarcar todas' : 'Marcar todas'}
            </button>
          </div>
        )}

        {atual && visao === 'plano' && (
          <div className="flex flex-1 min-h-0">
            <div className="flex-1 min-w-0 bg-fundo" style={{ borderRight: '1px solid var(--borda)' }}>
              <QuadroComparacao
                plano={versao === 'hoje' ? par.hoje : versao === 'fica' ? comoFica : marcado}
                mudancas={versao === 'marcado' ? mudancas : []}
                tracos={tracos}
                foco={foco}
                decisoes={decisoes}
                selecao={selecao}
                atual={atual.chave}
                onAbrir={(c) => {
                  setChave(c);
                  setAviso('');
                }}
                onAlternar={alternar}
              />
            </div>
            {painel}
          </div>
        )}
        {atual && visao === 'lista' && (
          <div className="flex flex-1 min-h-0">
            <nav
              aria-label="Mudanças"
              className="w-[330px] flex-shrink-0 overflow-auto scroll pb-3"
              style={{ borderRight: '1px solid var(--borda)' }}
            >
              {grupos.map((g) => (
                <section key={g.titulo}>
                  <h3 className="text-[12px] font-semibold text-texto-2 px-4 pt-3 pb-1 m-0">
                    {g.titulo} ({g.itens.length})
                  </h3>
                  {g.itens.map((m) => (
                    <ItemMudanca
                      key={m.chave}
                      m={m}
                      atual={m === atual}
                      decisao={decisoes.get(m.chave)}
                      marcada={selecao.has(m.chave)}
                      onMarcar={() => alternar(m.chave)}
                      onAbrir={() => {
                        setChave(m.chave);
                        setAviso('');
                      }}
                    />
                  ))}
                </section>
              ))}
            </nav>
            {painel}
          </div>
        )}
        {!atual && (
          <div className="flex-1 grid place-items-center text-[13px] text-texto-2 p-6 text-center">
            Os localizadores, transições e regras são os mesmos.
          </div>
        )}

        <div
          className="px-5 py-3 flex items-center gap-4"
          style={{ borderTop: '1px solid var(--borda)', background: 'var(--fundo)' }}
        >
          <div className="flex-1 text-[12px] text-texto-2">
            <div role="status" className={cn(aviso && 'text-texto font-medium')}>
              {aviso ||
                (decisoes.size > 0 &&
                  [
                    contar('aceita') > 0 && quantas(contar('aceita'), 'aceita', 'aceitas'),
                    contar('recusada') > 0 && quantas(contar('recusada'), 'recusada', 'recusadas'),
                    contar('discutir') > 0 && `${contar('discutir')} para discutir`,
                    semDecisao > 0 && `${semDecisao} sem decisão`,
                  ]
                    .filter(Boolean)
                    .join(', '))}
            </div>
            {fora.length > 0 && <div>Também há diferença em: {fora.join(', ')}.</div>}
          </div>
          <button type="button" className="btn" onClick={fechar}>
            Fechar
          </button>
          {onAplicar && atual && (
            <button
              type="button"
              className="btn btn-primary"
              disabled={contar('aceita') === 0}
              onClick={() => {
                if (onAplicar(par.planoId, par.hoje, comPendencias(par.hoje, comoFica))) onFechar();
              }}
            >
              Aplicar no plano{contar('aceita') > 0 && ` (${contar('aceita')})`}
            </button>
          )}
        </div>
      </div>
    </>
  );
}

const VERBO: Record<Decisao, string> = { aceita: 'Aceitar', discutir: 'Discutir', recusada: 'Recusar' };

/** Clicar na decisão já tomada a desfaz. */
function BotoesDecisao({ atual, onDecidir }: { atual: Decisao | null; onDecidir: (d: Decisao | null) => void }) {
  return (
    <>
      {(['aceita', 'discutir', 'recusada'] as const).map((d) => (
        <button
          key={d}
          type="button"
          className={cn('btn btn-sm', atual === d && 'btn-primary')}
          aria-pressed={atual === d}
          title={atual === d ? 'Clique de novo para desfazer' : undefined}
          onClick={() => onDecidir(atual === d ? null : d)}
        >
          {atual === d ? DECISAO_LABEL[d] : VERBO[d]}
        </button>
      ))}
    </>
  );
}

function Sinal({ sentido }: { sentido: Mudanca['sentido'] }) {
  const s = SENTIDO[sentido];
  return (
    <span className={cn('sinal-mudanca', sentido)} title={s.nome}>
      <span aria-hidden>{s.sinal}</span>
      <span className="sr-only">{s.nome}: </span>
    </span>
  );
}

function ItemMudanca({
  m,
  atual,
  decisao,
  marcada,
  onMarcar,
  onAbrir,
}: {
  m: Mudanca;
  atual: boolean;
  decisao: Decisao | undefined;
  marcada: boolean;
  onMarcar: () => void;
  onAbrir: () => void;
}) {
  return (
    <div className={cn('flex items-start pl-4', atual ? 'bg-destaque-suave' : 'hover:bg-superficie-2')}>
      <input
        type="checkbox"
        className="mt-2.5"
        checked={marcada}
        onChange={onMarcar}
        aria-label={`Selecionar ${nomeDaMudanca(m)}`}
      />
      <button
        type="button"
        onClick={(e) => (e.shiftKey ? onMarcar() : onAbrir())}
        aria-current={atual}
        className="flex-1 min-w-0 flex items-start gap-2 pl-2 pr-4 py-1.5 text-left border-0 cursor-pointer text-texto bg-transparent"
      >
        <Sinal sentido={m.sentido} />
        <span className="min-w-0">
          <span className="block text-[12.5px] font-medium break-words">{nomeDaMudanca(m)}</span>
          <span className="block text-[11.5px] text-texto-3">
            {TIPO_LABEL[m.tipo]}
            {decisao && <span className="text-texto-2 font-medium"> · {DECISAO_LABEL[decisao]}</span>}
          </span>
        </span>
      </button>
    </div>
  );
}
