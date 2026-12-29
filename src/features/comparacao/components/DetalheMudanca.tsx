import type { Mudanca, Peca } from '@/domain';
import {
  TIPO_LABEL,
  descreverPeca,
  diffLinhas,
  linhasDoCampo,
  nomeDaMudanca,
  nomeDaPeca,
  rotuloCampo,
  type LinhaDiff,
} from '../textos';

const TITULO_SENTIDO = { entra: 'não existe no plano', muda: 'alteração proposta', sai: 'proposta de retirar' } as const;

export function DetalheMudanca({ m, mudancas, comEnvio }: { m: Mudanca; mudancas: Mudanca[]; comEnvio: boolean }) {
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
          {m.leva && (
            <ul className="m-0 mt-1 pl-4">
              {m.leva.map((p) => (
                <li key={p.chave}>
                  {TIPO_LABEL[p.tipo]}: {nomeDaPeca(p)}
                </li>
              ))}
            </ul>
          )}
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
  if (m.leva) {
    return m.tipo === 'localizador'
      ? 'A proposta retira, mas depois de salvar a cópia você passou a usar este localizador. Aceitar leva junto:'
      : 'A proposta retira, mas você acrescentou regras aqui depois de salvar a cópia. Aceitar leva junto:';
  }
  if (m.sentido === 'sai') return 'A proposta retira, mas você alterou isto depois de salvar a cópia.';
  if (m.sentido === 'entra' && !m.hoje) {
    return 'Usa um localizador que você retirou do plano depois de salvar a cópia. Aceitar traz o localizador de volta.';
  }
  if (!m.hoje) return 'Você retirou isto do plano depois de salvar a cópia. Aceitar traz de volta, como está na proposta.';
  return 'Você também alterou isto depois de salvar a cópia. Aceitar troca a sua versão pela da proposta.';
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
                {comEnvio && <Celula coluna="Na cópia salva" linhas={diffLinhas(antes, antes)} />}
                {hoje && <Celula coluna="Hoje no plano" linhas={diffLinhas(antes, linhasDoCampo(hoje, campo))} />}
                <Celula coluna="Na proposta" linhas={diffLinhas(antes, linhasDoCampo(proposta, campo))} mudou />
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function Celula({ coluna, linhas, mudou }: { coluna: string; linhas: LinhaDiff[]; mudou?: boolean }) {
  // Diferença que o texto não alcança (campo que este build não conhece).
  const muda = mudou && linhas.length > 0 && linhas.every((l) => l.sinal === '=');
  return (
    <td data-coluna={coluna}>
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
