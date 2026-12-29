import { useId, type ReactNode } from 'react';
import { JUNTAR, MANTER, mesmoValor, valorSomado, type Aceite, type ItemComparado, type Peca, type Versao } from '@/domain';
import { tudoDaVersao } from '../decisoes';
import { descreverPeca, diffLinhas, linhasDoCampo, rotuloCampo } from '../textos';

interface Props {
  item: ItemComparado;
  autores: (ids: readonly string[]) => string;
  aceite: Aceite | undefined;
  onEscolher: (a: Aceite) => void;
}

/** Propostas diferentes para a mesma peça: qual vale, inteira ou campo a campo (decisoes.md#D-60). */
export function EscolhaDeVersao(props: Props) {
  return props.item.porCampo ? <PorCampo {...props} /> : <Inteiras {...props} />;
}

function Opcao({ grupo, marcada, titulo, onChange, children }: {
  grupo: string;
  marcada: boolean;
  titulo: string;
  onChange: () => void;
  children?: ReactNode;
}) {
  return (
    <label className="opcao-versao">
      <input type="radio" name={grupo} checked={marcada} onChange={onChange} />
      <span className="min-w-0">
        <span className="block font-semibold">{titulo}</span>
        {children}
      </span>
    </label>
  );
}

function Inteiras({ item, autores, aceite, onEscolher }: Props) {
  const grupo = useId();
  return (
    <fieldset className="border-0 p-0 m-0 flex flex-col gap-2">
      <legend className="font-semibold p-0 mb-2">Qual versão vale?</legend>
      {item.versoes.map((v) => (
        <Opcao
          key={v.id}
          grupo={grupo}
          titulo={autores(v.propostas)}
          marcada={!!aceite && 'versao' in aceite && aceite.versao === v.id}
          onChange={() => onEscolher({ versao: v.id })}
        >
          {v.m.sentido === 'sai' || !v.m.proposta ? 'Retirar do plano.' : descreverPeca(v.m.proposta)}
        </Opcao>
      ))}
    </fieldset>
  );
}

/** Quem propôs o mesmo valor neste campo aparece numa opção só. */
function opcoesDoCampo(item: ItemComparado, campo: string): { ids: string[]; v: Versao; propostas: string[] }[] {
  const out: { ids: string[]; v: Versao; propostas: string[] }[] = [];
  for (const v of item.versoes) {
    if (!v.m.campos.some((c) => c.campo === campo)) continue;
    const igual = out.find((o) => mesmoValor(o.v.m.proposta?.valores[campo], v.m.proposta?.valores[campo]));
    if (igual) {
      igual.ids.push(v.id);
      igual.propostas.push(...v.propostas);
    } else out.push({ ids: [v.id], v, propostas: [...v.propostas] });
  }
  return out;
}

/** O bastante da peça para escrever um campo com o valor somado. */
function comCampo(p: Peca, campo: string, valor: unknown): Peca {
  const r = p.recurso;
  return {
    ...p,
    valores: { ...p.valores, [campo]: valor },
    ...(r ? { recurso: { ...r, atp: { implantar: true, ...r.atp, [campo]: valor } } } : {}),
  };
}

function PorCampo({ item, autores, aceite, onEscolher }: Props) {
  const grupo = useId();
  const campos = aceite && 'campos' in aceite ? aceite.campos : {};
  const { hoje } = item;
  if (!hoje) return null;
  const escolher = (campo: string, de: string) => onEscolher({ campos: { ...campos, [campo]: de } });
  return (
    <div className="flex flex-col gap-4">
      <div className="flex gap-2 flex-wrap">
        {item.versoes.map((v) => (
          <button key={v.id} type="button" className="btn btn-sm" onClick={() => onEscolher(tudoDaVersao(item, v.id))}>
            Usar tudo de {autores(v.propostas)}
          </button>
        ))}
      </div>
      {item.campos.map(({ campo }) => {
        const antes = linhasDoCampo(hoje, campo);
        const soma = valorSomado(item, campo);
        const primeira = item.versoes[0]?.m.proposta;
        return (
          <fieldset key={campo} className="border-0 p-0 m-0 flex flex-col gap-1.5">
            <legend className="font-semibold p-0 mb-1.5">{rotuloCampo(campo)}</legend>
            <Opcao
              grupo={`${grupo}-${campo}`}
              titulo="Como está hoje"
              marcada={campos[campo] === MANTER}
              onChange={() => escolher(campo, MANTER)}
            >
              <Linhas antes={antes} depois={antes} />
            </Opcao>
            {opcoesDoCampo(item, campo).map((o) => (
              <Opcao
                key={o.v.id}
                grupo={`${grupo}-${campo}`}
                titulo={autores(o.propostas)}
                marcada={o.ids.includes(campos[campo] ?? '')}
                onChange={() => escolher(campo, o.v.id)}
              >
                {o.v.m.proposta && <Linhas antes={antes} depois={linhasDoCampo(o.v.m.proposta, campo)} />}
              </Opcao>
            ))}
            {soma !== undefined && primeira && (
              <Opcao
                grupo={`${grupo}-${campo}`}
                titulo="Juntar todas"
                marcada={campos[campo] === JUNTAR}
                onChange={() => escolher(campo, JUNTAR)}
              >
                <Linhas antes={antes} depois={linhasDoCampo(comCampo(primeira, campo, soma), campo)} />
              </Opcao>
            )}
          </fieldset>
        );
      })}
    </div>
  );
}

function Linhas({ antes, depois }: { antes: string[]; depois: string[] }) {
  if (antes.length === 0 && depois.length === 0) return <span className="text-texto-3">Nada</span>;
  return (
    <>
      {diffLinhas(antes, depois).map((l, i) =>
        l.sinal === '+' ? (
          <ins key={i}>+ {l.texto}</ins>
        ) : l.sinal === '-' ? (
          <del key={i}>{l.texto}</del>
        ) : (
          <span key={i} className="block break-words">{l.texto}</span>
        ),
      )}
    </>
  );
}
