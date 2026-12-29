import { useMemo, useState } from 'react';
import { compararPlanos, envioDeOrigem, type Mudanca, type Peca } from '@/domain';
import { useJanela } from '@/components/useJanela';
import { listEnvios } from '@/infra/storage';
import { cn } from '@/utils/cn';
import type { Par } from '../parear';
import {
  TIPO_LABEL,
  descreverPeca,
  diffLinhas,
  linhasDoCampo,
  nomeDaMudanca,
  rotuloCampo,
  type LinhaDiff,
} from '../textos';

interface CompararModalProps {
  nomeArquivo: string;
  /** Pelo menos um; o primeiro é o do plano aberto, se estiver no arquivo. */
  pares: Par[];
  onFechar: () => void;
}

const HOJE = 'hoje';
const SENTIDO = {
  entra: { sinal: '+', nome: 'Entra' },
  muda: { sinal: '±', nome: 'Muda' },
  sai: { sinal: '−', nome: 'Sai' },
} as const;

const dataHora = (iso: string) =>
  new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });

/** O que mudou num arquivo que voltou (decisoes.md#D-57). Só mostra; não altera o plano. */
export function CompararModal({ nomeArquivo, pares, onFechar }: CompararModalProps) {
  const ref = useJanela(true, onFechar);
  const [indice, setIndice] = useState(0);
  const par = pares[indice] ?? pares[0];
  const envios = useMemo(() => (par ? listEnvios(par.planoId) : []), [par]);
  const sugerido = useMemo(() => (par ? (envioDeOrigem(envios, par.proposta)?.id ?? HOJE) : HOJE), [envios, par]);
  // Guardada com o plano: trocar de plano volta à cópia sugerida para ele.
  const [escolha, setEscolha] = useState<{ indice: number; base: string } | null>(null);
  const base = escolha?.indice === indice ? escolha.base : sugerido;
  const comparacao = useMemo(() => {
    if (!par) return { mudancas: [], fora: [] };
    const enviado = envios.find((e) => e.id === base)?.plano;
    return compararPlanos({ enviado, hoje: par.hoje, proposta: par.proposta });
  }, [par, envios, base]);
  const [chave, setChave] = useState<string | null>(null);
  if (!par) return null;

  const { mudancas, fora } = comparacao;
  const grupos = [
    { titulo: 'Você também mexeu', itens: mudancas.filter((m) => m.divergente) },
    { titulo: 'Entram', itens: mudancas.filter((m) => !m.divergente && m.sentido === 'entra') },
    { titulo: 'Mudam', itens: mudancas.filter((m) => !m.divergente && m.sentido === 'muda') },
    { titulo: 'Saem', itens: mudancas.filter((m) => !m.divergente && m.sentido === 'sai') },
  ].filter((g) => g.itens.length > 0);
  const atual = mudancas.find((m) => m.chave === chave) ?? grupos[0]?.itens[0];

  return (
    <>
      <div className="scrim no-print" onClick={onFechar} />
      <div
        ref={ref}
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-label={`Comparar com ${nomeArquivo}`}
        style={{ width: 'min(1120px, 95vw)', height: 'min(760px, 90vh)' }}
      >
        <div className="px-5 pt-4 pb-3 flex items-end gap-4 flex-wrap" style={{ borderBottom: '1px solid var(--borda)' }}>
          <div className="flex-1 min-w-[240px]">
            <h2 className="text-[14px] font-semibold m-0 break-words">Comparar com {nomeArquivo}</h2>
            <div className="text-[12px] text-texto-2 mt-0.5">
              {mudancas.length === 0
                ? 'Nenhuma diferença no fluxo'
                : mudancas.length === 1
                  ? '1 mudança proposta'
                  : `${mudancas.length} mudanças propostas`}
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
                onChange={(e) => setIndice(Number(e.target.value))}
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
              onChange={(e) => setEscolha({ indice, base: e.target.value })}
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

        {atual ? (
          <div className="flex flex-1 min-h-0">
            <nav
              aria-label="Mudanças"
              className="w-[310px] flex-shrink-0 overflow-auto scroll pb-3"
              style={{ borderRight: '1px solid var(--borda)' }}
            >
              {grupos.map((g) => (
                <section key={g.titulo}>
                  <h3 className="text-[12px] font-semibold text-texto-2 px-4 pt-3 pb-1 m-0">
                    {g.titulo} ({g.itens.length})
                  </h3>
                  {g.itens.map((m) => (
                    <ItemMudanca key={m.chave} m={m} atual={m === atual} onAbrir={() => setChave(m.chave)} />
                  ))}
                </section>
              ))}
            </nav>
            <div className="flex-1 min-w-0 overflow-auto scroll p-5" aria-live="polite">
              <DetalheMudanca m={atual} mudancas={mudancas} comEnvio={base !== HOJE} />
            </div>
          </div>
        ) : (
          <div className="flex-1 grid place-items-center text-[13px] text-texto-2 p-6 text-center">
            Os localizadores, transições e regras são os mesmos.
          </div>
        )}

        <div
          className="px-5 py-3 flex items-center gap-3"
          style={{ borderTop: '1px solid var(--borda)', background: 'var(--fundo)' }}
        >
          <span className="flex-1 text-[12px] text-texto-2">
            {fora.length > 0 && `Também há diferença em: ${fora.join(', ')}.`}
          </span>
          <button type="button" className="btn" onClick={onFechar}>
            Fechar
          </button>
        </div>
      </div>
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

function ItemMudanca({ m, atual, onAbrir }: { m: Mudanca; atual: boolean; onAbrir: () => void }) {
  return (
    <button
      type="button"
      onClick={onAbrir}
      aria-current={atual}
      className={cn(
        'w-full flex items-start gap-2 px-4 py-1.5 text-left border-0 cursor-pointer text-texto',
        atual ? 'bg-destaque-suave' : 'bg-transparent hover:bg-superficie-2',
      )}
    >
      <Sinal sentido={m.sentido} />
      <span className="min-w-0">
        <span className="block text-[12.5px] font-medium break-words">{nomeDaMudanca(m)}</span>
        <span className="block text-[11.5px] text-texto-3">{TIPO_LABEL[m.tipo]}</span>
      </span>
    </button>
  );
}

const TITULO_SENTIDO = { entra: 'não existe no plano', muda: 'alteração proposta', sai: 'proposta de retirar' } as const;

function DetalheMudanca({ m, mudancas, comEnvio }: { m: Mudanca; mudancas: Mudanca[]; comEnvio: boolean }) {
  const nomes = m.depende.flatMap((c) => mudancas.find((x) => x.chave === c) ?? []).map((x) => `"${nomeDaMudanca(x)}"`);
  const peca = m.proposta ?? m.hoje;
  return (
    <div className="flex flex-col gap-4 text-[12.5px] max-w-[860px]">
      <div>
        <h3 className="text-[15px] font-semibold m-0 break-words">{nomeDaMudanca(m)}</h3>
        <div className="text-texto-2 mt-0.5">
          {TIPO_LABEL[m.tipo]}, {TITULO_SENTIDO[m.sentido]}
        </div>
      </div>
      {m.divergente && (
        <div className="rounded-lg px-3 py-2" style={{ background: 'var(--aviso-suave)', border: '1px solid var(--aviso-borda)' }}>
          {avisoDivergencia(m)}
        </div>
      )}
      {m.campos.length > 0 && m.enviado && m.proposta && (
        <Tabela m={m} enviado={m.enviado} proposta={m.proposta} comEnvio={comEnvio && m.divergente} />
      )}
      {peca && (
        <div>
          <h4 className="text-[12.5px] font-semibold m-0 mb-1">{m.sentido === 'sai' ? 'Como está hoje' : 'Na proposta'}</h4>
          <p className="m-0 leading-relaxed text-[13px]">{descreverPeca(peca)}</p>
        </div>
      )}
      {nomes.length > 0 && (
        <p className="m-0 text-texto-2">
          {m.sentido === 'sai' ? 'Sai junto com' : 'Precisa do localizador novo'} {nomes.join(', ')}.
        </p>
      )}
    </div>
  );
}

function avisoDivergencia(m: Mudanca): string {
  if (m.sentido === 'sai') return 'A proposta retira, mas você alterou isto depois de salvar a cópia.';
  if (!m.hoje) return 'Você retirou isto do plano depois de salvar a cópia, e a proposta altera.';
  return 'Você também alterou isto depois de salvar a cópia. Compare os dois antes de decidir.';
}

/** Coluna "Na cópia" só quando os dois lados mudaram; no resto, ela repetiria a de hoje. */
function Tabela({ m, enviado, proposta, comEnvio }: { m: Mudanca; enviado: Peca; proposta: Peca; comEnvio: boolean }) {
  const { hoje } = m;
  return (
    <div className="overflow-x-auto">
      <table className="tabela-mudanca">
        <thead>
          <tr>
            <td />
            {comEnvio && <th scope="col">Na cópia salva</th>}
            {hoje && <th scope="col">Hoje no plano</th>}
            <th scope="col">Na proposta</th>
          </tr>
        </thead>
        <tbody>
          {m.campos.map(({ campo }) => {
            const antes = linhasDoCampo(enviado, campo);
            return (
              <tr key={campo}>
                <th scope="row">{rotuloCampo(campo)}</th>
                {comEnvio && <Celula linhas={diffLinhas(antes, antes)} />}
                {hoje && <Celula linhas={diffLinhas(antes, linhasDoCampo(hoje, campo))} />}
                <Celula linhas={diffLinhas(antes, linhasDoCampo(proposta, campo))} mudou />
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function Celula({ linhas, mudou }: { linhas: LinhaDiff[]; mudou?: boolean }) {
  // Diferença que o texto não alcança (campo que este build não conhece).
  const muda = mudou && linhas.length > 0 && linhas.every((l) => l.sinal === '=');
  return (
    <td>
      {linhas.every((l) => l.sinal === '-') && !muda && <span className="text-texto-3">Nada</span>}
      {linhas.map((l, i) =>
        l.sinal === '+' ? (
          <ins key={i}>+ {l.texto}</ins>
        ) : l.sinal === '-' ? (
          <del key={i}>{l.texto}</del>
        ) : (
          <div key={i}>{l.texto}</div>
        ),
      )}
      {muda && <div className="text-texto-2">Há uma diferença de detalhe que não sei descrever.</div>}
    </td>
  );
}
