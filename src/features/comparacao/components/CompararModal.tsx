import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BASE_AUTO,
  BASE_HOJE,
  aplicarAceites,
  comparacaoVazia,
  compararVarias,
  pecasDoPlano,
  type Aceite,
  type ComparacaoGuardada,
  type ItemComparado,
  type Mudanca,
  type Plano,
} from '@/domain';
import { Alternador } from '@/components/Alternador';
import { useJanela } from '@/components/useJanela';
import { esquecerComparacao, guardarComparacao, lerComparacao, listEnvios } from '@/infra/storage';
import { cn } from '@/utils/cn';
import {
  DECISAO_LABEL,
  aceiteCompleto,
  aceiteUnico,
  decidir,
  decisoesValidas,
  destinosDoAceite,
  paraGuardar,
  type Decisao,
  type Resultado,
} from '../decisoes';
import { devolutivaDe, mudancaAplicada } from '../devolutiva';
import { comPendencias } from '../pendencias';
import { planoMarcado, tracosDoQuadro } from '../quadro';
import { juntarPropostas, type Recebido } from '../receber';
import { SENTIDO, TIPO_LABEL, nomeDaMudanca } from '../textos';
import { DetalheMudanca } from './DetalheMudanca';
import { Devolutiva } from './Devolutiva';
import { QuadroComparacao } from './QuadroComparacao';

interface CompararModalProps {
  /** Pelo menos um; o primeiro é o plano aberto, se houver proposta para ele. */
  recebidos: Recebido[];
  onEscolherArquivos: () => Promise<Recebido[]>;
  /** Grava no plano. Devolve o que ficou gravado, ou `null` se não gravou. Ausente em visualização. */
  onAplicar?: ((planoId: string, antes: Plano, depois: Plano) => Plano | null) | undefined;
  onFechar: () => void;
}

type Visao = 'plano' | 'lista' | 'devolutiva';
type VersaoPlano = 'marcado' | 'hoje' | 'fica';
const SEM_SELECAO: ReadonlySet<string> = new Set();
const SEM_RASCUNHO: ReadonlyMap<string, Aceite> = new Map();
/** Espera depois da última mudança para guardar: um comentário muda a cada tecla. */
const ESPERA_GUARDAR = 400;

const dataHora = (iso: string) =>
  new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });

const quantas = (n: number, um: string, varias: string) => (n === 1 ? `1 ${um}` : `${n} ${varias}`);

const emLista = new Intl.ListFormat('pt-BR', { type: 'conjunction' });

/** O que aconteceu além do que foi pedido. Vazio quando não houve surpresa. */
function resumoDoResultado(r: Resultado, itens: readonly ItemComparado[]): string {
  const nomes = (chaves: string[]) =>
    chaves.flatMap((c) => itens.find((m) => m.chave === c) ?? []).map((m) => `"${nomeDaMudanca(m)}"`).join(', ');
  return [
    r.juntas.length > 0 && `Aceita também, porque é necessária: ${nomes(r.juntas)}.`,
    r.devolvidas.length > 0 && `Voltou a ficar sem decisão, porque dependia desta ou a contradiz: ${nomes(r.devolvidas)}.`,
    r.pedemEscolha.length > 0 &&
      `${quantas(r.pedemEscolha.length, 'mudança não foi aceita', 'mudanças não foram aceitas')}: há versões diferentes, ou você também mexeu, e a escolha é uma a uma.`,
  ]
    .filter(Boolean)
    .join(' ');
}

interface EmComparacao {
  hoje: Plano;
  c: ComparacaoGuardada;
}

/** As propostas recebidas somadas ao que já estava em andamento. */
function juntarRecebidos(atuais: readonly EmComparacao[], recebidos: readonly Recebido[]): EmComparacao[] {
  const out = [...atuais];
  for (const r of recebidos) {
    const i = out.findIndex((x) => x.c.planoId === r.planoId);
    const antes = out[i];
    if (antes) out[i] = { ...antes, c: juntarPropostas(antes.c, r.propostas) };
    else out.push({ hoje: r.hoje, c: juntarPropostas(lerComparacao(r.planoId) ?? comparacaoVazia(r.planoId), r.propostas) });
  }
  return out;
}

/** Propostas para um plano, o que elas mudam e o que se decidiu (decisoes.md#D-57 a D-61). */
export function CompararModal({ recebidos, onEscolherArquivos, onAplicar, onFechar }: CompararModalProps) {
  const [todas, setTodas] = useState(() => juntarRecebidos([], recebidos));
  const [indice, setIndice] = useState(0);
  const { hoje, c } = todas[indice] ?? (todas[0] as EmComparacao);
  const mudar = (f: (x: ComparacaoGuardada) => ComparacaoGuardada) =>
    setTodas((l) => l.map((x) => (x.c.planoId === c.planoId ? { ...x, c: f(x.c) } : x)));

  /* ---------- guardar ---------- */

  const [naoCoube, setNaoCoube] = useState(false);
  const porGuardar = useRef<EmComparacao[] | null>(null);
  const guardar = () => {
    const lista = porGuardar.current;
    porGuardar.current = null;
    if (lista) setNaoCoube(!lista.map((x) => guardarComparacao(x.c)).every(Boolean));
  };
  const guardarRef = useRef(guardar);
  guardarRef.current = guardar;
  useEffect(() => {
    porGuardar.current = todas;
    const t = window.setTimeout(() => guardarRef.current(), ESPERA_GUARDAR);
    return () => window.clearTimeout(t);
  }, [todas]);

  const fechar = () => {
    guardar();
    onFechar();
  };
  const ref = useJanela(true, fechar);

  /* ---------- comparar ---------- */

  const envios = useMemo(() => listEnvios(c.planoId), [c.planoId]);
  const base = c.base === BASE_HOJE || envios.some((e) => e.id === c.base) ? c.base : BASE_AUTO;
  const comparadas = useMemo(() => {
    const fixa = envios.find((e) => e.id === base)?.plano;
    const propostas = c.propostas.map((p) => ({
      id: p.id,
      plano: p.plano,
      enviado: base === BASE_AUTO ? p.enviado?.plano : fixa,
    }));
    const resolvida = (chave: string, p: string) => c.aplicadas.some((a) => a.chave === chave && a.destinos[p] !== undefined);
    return compararVarias(hoje, propostas, resolvida);
  }, [hoje, c.propostas, c.aplicadas, base, envios]);
  const { itens, fora } = comparadas;
  const semCopia = base === BASE_HOJE || (base === BASE_AUTO && c.propostas.some((p) => !p.enviado));

  // A que ficou sem o que precisava, porque a outra decisão caducou, cai também.
  const decisoes = useMemo(
    () => decidir(itens, decisoesValidas(itens, c.decisoes), [], null).decisoes,
    [itens, c.decisoes],
  );
  const aceites = useMemo(
    () => new Map([...decisoes].flatMap(([k, r]) => (r.aceite ? [[k, r.aceite] as const] : []))),
    [decisoes],
  );
  const comoFica = useMemo(() => aplicarAceites(hoje, comparadas, aceites), [hoje, comparadas, aceites]);

  /* ---------- tela ---------- */

  const [visao, setVisao] = useState<Visao>('plano');
  const [versao, setVersao] = useState<VersaoPlano>('marcado');
  const [filtro, setFiltro] = useState<string | null>(null);
  const [chave, setChave] = useState<string | null>(null);
  const [foco, setFoco] = useState<{ chave: string; n: number } | null>(null);
  const [selecao, setSelecao] = useState<ReadonlySet<string>>(SEM_SELECAO);
  const [rascunho, setRascunho] = useState(SEM_RASCUNHO);
  const [aviso, setAviso] = useState('');

  const doFiltro = c.propostas.find((p) => p.id === filtro);
  const visiveis = useMemo(
    () => (doFiltro ? itens.filter((i) => i.versoes.some((v) => v.propostas.includes(doFiltro.id))) : itens),
    [itens, doFiltro],
  );
  const desenho = useMemo(() => ({ itens: visiveis, propostas: comparadas.propostas }), [visiveis, comparadas]);
  const marcado = useMemo(() => planoMarcado(hoje, desenho), [hoje, desenho]);
  const tracos = useMemo(() => tracosDoQuadro(hoje, desenho, marcado), [hoje, desenho, marcado]);

  const comVarias = (m: ItemComparado) => m.versoes.length > 1;
  const simples = (s: Mudanca['sentido']) => visiveis.filter((m) => !comVarias(m) && !m.divergente && m.sentido === s);
  const grupos = [
    { titulo: 'Versões diferentes', itens: visiveis.filter(comVarias) },
    { titulo: 'Você também mexeu', itens: visiveis.filter((m) => !comVarias(m) && m.divergente) },
    { titulo: 'Entram', itens: simples('entra') },
    { titulo: 'Mudam', itens: simples('muda') },
    { titulo: 'Saem', itens: simples('sai') },
  ].filter((g) => g.itens.length > 0);
  const emOrdem = grupos.flatMap((g) => g.itens);
  const atual = visiveis.find((m) => m.chave === chave) ?? emOrdem[0];
  const posicao = atual ? emOrdem.indexOf(atual) : -1;
  const registro = atual && decisoes.get(atual.chave);
  const escolha = atual && (rascunho.get(atual.chave) ?? registro?.aceite ?? aceiteUnico(atual));
  const completa = !!atual && aceiteCompleto(atual, escolha);
  const resultado = useMemo(() => {
    if (!atual || !comVarias(atual) || !aceiteCompleto(atual, escolha)) return undefined;
    const so = aplicarAceites(hoje, comparadas, new Map([[atual.chave, escolha]]));
    return pecasDoPlano(so).get(atual.chave) ?? null;
  }, [atual, escolha, hoje, comparadas]);

  const autores = (ids: readonly string[]) =>
    emLista.format(ids.flatMap((id) => c.propostas.find((p) => p.id === id)?.autor || 'Sem nome'));

  const recomecar = () => {
    setChave(null);
    setFoco(null);
    setSelecao(SEM_SELECAO);
    setRascunho(SEM_RASCUNHO);
    setAviso('');
  };
  const abrir = (k: string) => {
    setChave(k);
    setAviso('');
  };
  const irPara = (k: string) => {
    abrir(k);
    setFoco((f) => ({ chave: k, n: (f?.n ?? 0) + 1 }));
  };
  const alternar = (k: string) =>
    setSelecao((s) => {
      const n = new Set(s);
      if (!n.delete(k)) n.add(k);
      return n;
    });

  const decidirChaves = (chaves: string[], d: Decisao | null, aceite?: Aceite) => {
    const r = decidir(itens, decisoes, chaves, d, aceite);
    // As dos itens já aplicados continuam guardadas: desfazer os traz de volta.
    const naTela = new Set(itens.map((i) => i.chave));
    mudar((x) => ({
      ...x,
      decisoes: {
        ...Object.fromEntries(Object.entries(x.decisoes).filter(([k]) => !naTela.has(k))),
        ...paraGuardar(itens, r.decisoes),
      },
    }));
    setAviso(resumoDoResultado(r, itens));
    return r;
  };
  const decidirAtual = (d: Decisao | null) => {
    if (atual) decidirChaves([atual.chave], d, d === 'aceita' ? escolha : undefined);
  };
  /** Escolher outra versão do que já foi aceito vale na hora. */
  const escolher = (a: Aceite) => {
    if (!atual) return;
    setRascunho((r) => new Map([...r, [atual.chave, a]]));
    if (registro?.decisao === 'aceita') decidirChaves([atual.chave], aceiteCompleto(atual, a) ? 'aceita' : null, a);
  };
  const decidirSelecao = (d: Decisao) => {
    const r = decidirChaves([...selecao], d);
    // Continuam marcadas só as que pedem escolha, com a primeira aberta.
    setSelecao(new Set(r.pedemEscolha));
    const primeira = r.pedemEscolha[0];
    if (primeira) {
      setChave(primeira);
      setFoco((f) => ({ chave: primeira, n: (f?.n ?? 0) + 1 }));
    }
  };

  const adicionar = async () => {
    const novos = await onEscolherArquivos();
    if (novos.length === 0) return;
    const depois = juntarRecebidos(todas, novos);
    const chegaram = depois.reduce((n, x) => n + x.c.propostas.length, 0) - todas.reduce((n, x) => n + x.c.propostas.length, 0);
    setTodas((l) => juntarRecebidos(l, novos));
    setAviso(chegaram > 0 ? '' : 'Esse arquivo já estava na comparação.');
  };
  const removerProposta = (id: string) => {
    const autor = autores([id]);
    if (!window.confirm(`Tirar a proposta de ${autor} da comparação?`)) return;
    setFiltro(null);
    recomecar();
    mudar((x) => ({ ...x, propostas: x.propostas.filter((p) => p.id !== id) }));
  };
  const encerrar = () => {
    const ok = window.confirm(
      `Encerrar a comparação de "${hoje.planoNome}"?\n\n` +
        'As propostas, as decisões e os comentários são apagados daqui. O que já foi aplicado no plano fica.',
    );
    if (!ok) return;
    const restam = todas.filter((x) => x.c.planoId !== c.planoId);
    porGuardar.current = restam;
    guardar();
    esquecerComparacao(c.planoId);
    if (restam.length === 0) return onFechar();
    setTodas(restam);
    setIndice(0);
    setFiltro(null);
    recomecar();
  };

  const contar = (d: Decisao) => [...decisoes.values()].filter((x) => x.decisao === d).length;
  const aceitas = contar('aceita');
  const semDecisao = itens.length - decisoes.size;
  const todasMarcadas = visiveis.length > 0 && visiveis.every((m) => selecao.has(m.chave));

  const aplicar = () => {
    const gravado = onAplicar?.(c.planoId, hoje, comPendencias(hoje, comoFica));
    if (!gravado) return;
    const em = new Date().toISOString();
    const novas = itens.flatMap((i) => {
      const a = aceites.get(i.chave);
      return a ? [mudancaAplicada(i, em, destinosDoAceite(i, a))] : [];
    });
    setTodas((l) =>
      l.map((x) =>
        x.c.planoId === c.planoId ? { hoje: gravado, c: { ...x.c, aplicadas: [...x.c.aplicadas, ...novas] } } : x,
      ),
    );
    recomecar();
    setVisao('devolutiva');
    setAviso(
      `${quantas(novas.length, 'mudança aplicada', 'mudanças aplicadas')} no plano. O que falta fazer no Eproc está no Checklist.`,
    );
  };

  const painel = atual && (
    <div className={cn('flex flex-col min-w-0 min-h-0', visao === 'plano' ? 'painel-mudanca' : 'flex-1')}>
      <div className="flex-1 min-h-0 overflow-auto scroll p-5">
        <DetalheMudanca
          key={atual.chave}
          item={atual}
          itens={itens}
          autores={autores}
          comEnvio={!semCopia}
          comAutor={c.propostas.length > 1}
          aceite={escolha}
          onEscolher={escolher}
          resultado={resultado}
        />
        {registro && (
          <label className="block mt-4 text-[12.5px] max-w-[860px]">
            <span className="block font-semibold mb-1">Comentário para quem propôs</span>
            <textarea
              className="input w-full"
              rows={2}
              value={c.comentarios[atual.chave] ?? ''}
              onChange={(e) => {
                const texto = e.target.value;
                mudar((x) => ({ ...x, comentarios: { ...x.comentarios, [atual.chave]: texto } }));
              }}
            />
          </label>
        )}
      </div>
      <div className="px-5 py-3 flex items-center gap-2 flex-wrap" style={{ borderTop: '1px solid var(--borda)' }}>
        <BotoesDecisao atual={registro?.decisao ?? null} podeAceitar={completa} onDecidir={decidirAtual} />
        {!completa && <span className="text-[12px] text-texto-2">Escolha a versão para aceitar.</span>}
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
        aria-label={`Propostas para ${hoje.planoNome || 'plano sem título'}`}
        style={{ width: 'min(1680px, 97vw)', height: '95vh', maxHeight: '95vh' }}
      >
        <div className="px-5 pt-3 pb-3 flex items-end gap-4 flex-wrap" style={{ borderBottom: '1px solid var(--borda)' }}>
          <div className="flex-1 min-w-[240px]">
            <h2 className="text-[14px] font-semibold m-0 break-words">Propostas para "{hoje.planoNome || 'Plano sem título'}"</h2>
            <div className="text-[12px] text-texto-2 mt-0.5">
              {itens.length > 0
                ? quantas(itens.length, 'mudança proposta', 'mudanças propostas')
                : c.aplicadas.length > 0
                  ? 'Tudo resolvido'
                  : 'Nenhuma diferença no fluxo'}
            </div>
          </div>
          {todas.length > 1 && (
            <label className="text-[12px] text-texto-2 flex flex-col gap-1">
              Plano
              <select
                className="input"
                style={{ width: 230 }}
                value={indice}
                onChange={(e) => {
                  setFiltro(null);
                  recomecar();
                  setIndice(Number(e.target.value));
                }}
              >
                {todas.map((x, i) => (
                  <option key={x.c.planoId} value={i}>
                    {x.hoje.planoNome || 'Plano sem título'}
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
                const nova = e.target.value;
                recomecar();
                mudar((x) => ({ ...x, base: nova }));
              }}
            >
              <option value={BASE_AUTO}>{rotuloAuto(c)}</option>
              {envios.map((e) => (
                <option key={e.id} value={e.id}>
                  Cópia salva em {dataHora(e.em)}
                </option>
              ))}
              <option value={BASE_HOJE}>Plano de hoje</option>
            </select>
          </label>
        </div>

        <div
          className="px-5 py-2 flex items-center gap-2 flex-wrap text-[12px]"
          style={{ borderBottom: '1px solid var(--borda)' }}
        >
          <div role="group" aria-label="Propostas" className="flex items-center gap-1.5 flex-wrap">
            {c.propostas.length > 1 && (
              <button type="button" className={cn('btn btn-sm', !doFiltro && 'btn-primary')} aria-pressed={!doFiltro} onClick={() => setFiltro(null)}>
                Todas
              </button>
            )}
            {c.propostas.map((p) => {
              const ativa = doFiltro?.id === p.id;
              const n = itens.filter((i) => i.versoes.some((v) => v.propostas.includes(p.id))).length;
              return (
                <button
                  key={p.id}
                  type="button"
                  className={cn('btn btn-sm', ativa && 'btn-primary')}
                  aria-pressed={ativa}
                  onClick={() => {
                    setSelecao(SEM_SELECAO);
                    setFiltro(ativa ? null : p.id);
                  }}
                >
                  {p.autor || 'Sem nome'} ({n})
                </button>
              );
            })}
          </div>
          {doFiltro && (
            <>
              <input
                className="input"
                style={{ width: 170 }}
                aria-label="Nome de quem propôs"
                value={doFiltro.autor}
                onChange={(e) => {
                  const autor = e.target.value;
                  mudar((x) => ({ ...x, propostas: x.propostas.map((p) => (p.id === doFiltro.id ? { ...p, autor } : p)) }));
                }}
              />
              {c.propostas.length > 1 && (
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => removerProposta(doFiltro.id)}>
                  Tirar proposta
                </button>
              )}
            </>
          )}
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => void adicionar()}>
            Adicionar arquivo…
          </button>
        </div>

        {semCopia && itens.length > 0 && (
          <div className="px-5 py-2 text-[12px] text-texto-2 bg-superficie-2" style={{ borderBottom: '1px solid var(--borda)' }}>
            {envios.length === 0 && 'Não há cópia salva deste plano. '}O que você mudou depois de enviar o plano também
            aparece aqui, como se a proposta o desfizesse.
          </div>
        )}

        {(itens.length > 0 || c.aplicadas.length > 0) && (
          <div
            className="px-5 py-2 flex items-center gap-3 flex-wrap text-[12px]"
            style={{ borderBottom: '1px solid var(--borda)' }}
          >
            <Alternador<Visao>
              rotulo="Ver as mudanças"
              opcoes={[
                { id: 'plano', label: 'No plano' },
                { id: 'lista', label: 'Em lista' },
                { id: 'devolutiva', label: 'Devolutiva' },
              ]}
              valor={visao}
              onChange={(v) => {
                setVisao(v);
                // Do item aberto na lista para o lugar dele no quadro.
                if (v === 'plano' && chave) irPara(chave);
              }}
            />
            {visao === 'plano' && atual && (
              <>
                <Alternador<VersaoPlano>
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
            {visao !== 'devolutiva' && atual && (
              <>
                {selecao.size > 0 && (
                  <div className="flex items-center gap-2" role="group" aria-label="Mudanças selecionadas">
                    <span className="font-medium">{quantas(selecao.size, 'selecionada', 'selecionadas')}</span>
                    <BotoesDecisao atual={null} podeAceitar onDecidir={(d) => d && decidirSelecao(d)} />
                  </div>
                )}
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => setSelecao(todasMarcadas ? SEM_SELECAO : new Set(visiveis.map((m) => m.chave)))}
                >
                  {todasMarcadas ? 'Desmarcar todas' : 'Marcar todas'}
                </button>
              </>
            )}
          </div>
        )}

        {visao === 'devolutiva' && (
          <Devolutiva
            textos={(doFiltro ? [doFiltro] : c.propostas).map((p) => ({
              id: p.id,
              autor: p.autor || 'Sem nome',
              texto: devolutivaDe(p.id, hoje.planoNome, c, itens, decisoes),
            }))}
          />
        )}
        {atual && visao === 'plano' && (
          <div className="flex flex-1 min-h-0">
            <div className="flex-1 min-w-0 bg-fundo" style={{ borderRight: '1px solid var(--borda)' }}>
              <QuadroComparacao
                plano={versao === 'hoje' ? hoje : versao === 'fica' ? comoFica : marcado}
                mudancas={versao === 'marcado' ? visiveis : []}
                tracos={tracos}
                foco={foco}
                decisoes={decisoes}
                selecao={selecao}
                atual={atual.chave}
                onAbrir={abrir}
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
                      autores={c.propostas.length > 1 ? autores(m.versoes.flatMap((v) => v.propostas)) : ''}
                      atual={m === atual}
                      decisao={decisoes.get(m.chave)?.decisao}
                      marcada={selecao.has(m.chave)}
                      onMarcar={() => alternar(m.chave)}
                      onAbrir={() => abrir(m.chave)}
                    />
                  ))}
                </section>
              ))}
            </nav>
            {painel}
          </div>
        )}
        {!atual && visao !== 'devolutiva' && (
          <div className="flex-1 grid place-items-center text-[13px] text-texto-2 p-6 text-center">
            {c.aplicadas.length > 0 || (doFiltro && itens.length > 0)
              ? 'Não há mais nada para decidir aqui.'
              : 'Os localizadores, transições e regras são os mesmos.'}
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
                    aceitas > 0 && quantas(aceitas, 'aceita', 'aceitas'),
                    contar('recusada') > 0 && quantas(contar('recusada'), 'recusada', 'recusadas'),
                    contar('discutir') > 0 && `${contar('discutir')} para discutir`,
                    semDecisao > 0 && `${semDecisao} sem decisão`,
                  ]
                    .filter(Boolean)
                    .join(', '))}
            </div>
            {fora.length > 0 && <div>Também há diferença em: {fora.join(', ')}.</div>}
            {naoCoube && (
              <div role="alert" style={{ color: 'var(--perigo)' }}>
                Não foi possível guardar esta comparação. Fechar a janela perde as decisões.
              </div>
            )}
          </div>
          <button type="button" className="btn btn-ghost" onClick={encerrar}>
            Encerrar comparação
          </button>
          <button type="button" className="btn" onClick={fechar}>
            Fechar
          </button>
          {onAplicar && itens.length > 0 && (
            <button type="button" className="btn btn-primary" disabled={aceitas === 0} onClick={aplicar}>
              Aplicar no plano{aceitas > 0 && ` (${aceitas})`}
            </button>
          )}
        </div>
      </div>
    </>
  );
}

function rotuloAuto(c: ComparacaoGuardada): string {
  if (c.propostas.length > 1) return 'Cópia de que cada uma partiu';
  const em = c.propostas[0]?.enviado?.em;
  return em ? `Cópia de ${dataHora(em)} (sugerida)` : 'Cópia de que partiu (não achada)';
}

const VERBO: Record<Decisao, string> = { aceita: 'Aceitar', discutir: 'Discutir', recusada: 'Recusar' };

/** Clicar na decisão já tomada a desfaz. */
function BotoesDecisao({ atual, podeAceitar, onDecidir }: {
  atual: Decisao | null;
  podeAceitar: boolean;
  onDecidir: (d: Decisao | null) => void;
}) {
  return (
    <>
      {(['aceita', 'discutir', 'recusada'] as const).map((d) => (
        <button
          key={d}
          type="button"
          className={cn('btn btn-sm', atual === d && 'btn-primary')}
          aria-pressed={atual === d}
          disabled={d === 'aceita' && atual !== d && !podeAceitar}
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
  autores,
  atual,
  decisao,
  marcada,
  onMarcar,
  onAbrir,
}: {
  m: ItemComparado;
  /** Vazio quando há uma proposta só. */
  autores: string;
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
            {autores && ` · ${autores}`}
            {decisao && <span className="text-texto-2 font-medium"> · {DECISAO_LABEL[decisao]}</span>}
          </span>
        </span>
      </button>
    </div>
  );
}
