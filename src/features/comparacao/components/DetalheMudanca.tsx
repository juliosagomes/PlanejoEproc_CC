import type { Aceite, ItemComparado, Mudanca, Peca } from '@/domain';
import { EscolhaDeVersao } from './EscolhaDeVersao';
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

interface DetalheProps {
  item: ItemComparado;
  itens: readonly ItemComparado[];
  /** Ids das propostas para nomes de pessoas. */
  autores: (ids: readonly string[]) => string;
  comEnvio: boolean;
  /** Mais de uma proposta em comparação: vale dizer de quem é. */
  comAutor: boolean;
  aceite: Aceite | undefined;
  onEscolher: (a: Aceite) => void;
  /** A peça com o que está escolhido, se a escolha já está completa. */
  resultado: Peca | null | undefined;
}

export function DetalheMudanca({ item, itens, autores, comEnvio, comAutor, aceite, onEscolher, resultado }: DetalheProps) {
  const m = item.versoes[0]?.m;
  if (!m) return null;
  const varias = item.versoes.length > 1;
  const nomes = item.depende.flatMap((c) => itens.find((x) => x.chave === c) ?? []).map((x) => `"${nomeDaMudanca(x)}"`);
  const peca = m.proposta ?? m.hoje;
  return (
    <div className="flex flex-col gap-4 text-[12.5px] max-w-[860px]">
      <div>
        <h3 className="text-[15px] font-semibold m-0 break-words">{nomeDaMudanca(item)}</h3>
        <div className="text-texto-2 mt-0.5">
          {TIPO_LABEL[item.tipo]}, {varias ? `${item.versoes.length} versões diferentes` : TITULO_SENTIDO[item.sentido]}
        </div>
        {comAutor && !varias && <div className="mt-0.5">Proposta de {autores(item.versoes[0]?.propostas ?? [])}</div>}
      </div>
      {item.versoes
        .filter((v) => v.m.divergente)
        .map((v) => (
          <div
            key={v.id}
            className="rounded-lg px-3 py-2"
            style={{ background: 'var(--aviso-suave)', border: '1px solid var(--aviso-borda)' }}
          >
            {varias && <strong className="font-semibold">{autores(v.propostas)}: </strong>}
            {avisoDivergencia(v.m)}
            {v.m.leva && (
              <ul className="m-0 mt-1 pl-4">
                {v.m.leva.map((p) => (
                  <li key={p.chave}>
                    {TIPO_LABEL[p.tipo]}: {nomeDaPeca(p)}
                  </li>
                ))}
              </ul>
            )}
          </div>
        ))}
      {varias ? (
        <EscolhaDeVersao item={item} autores={autores} aceite={aceite} onEscolher={onEscolher} />
      ) : (
        m.campos.length > 0 &&
        m.enviado &&
        m.proposta && <Tabela m={m} enviado={m.enviado} proposta={m.proposta} comEnvio={comEnvio && m.divergente} />
      )}
      {varias
        ? resultado !== undefined && (
            <Frase titulo="Como fica">{resultado ? descreverPeca(resultado) : 'Sai do plano.'}</Frase>
          )
        : peca && <Frase titulo={m.sentido === 'sai' ? 'Como está hoje' : 'Na proposta'}>{descreverPeca(peca)}</Frase>}
      {nomes.length > 0 && (
        <p className="m-0 text-texto-2">
          {item.sentido === 'sai' ? 'Sai junto com' : 'Precisa do localizador novo'} {nomes.join(', ')}.
        </p>
      )}
    </div>
  );
}

function Frase({ titulo, children }: { titulo: string; children: string }) {
  return (
    <div>
      <h4 className="text-[12.5px] font-semibold m-0 mb-1">{titulo}</h4>
      <p className="m-0 leading-relaxed text-[13px]">{children}</p>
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
