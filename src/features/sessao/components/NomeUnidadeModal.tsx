import { useId, useState } from 'react';
import { mesmoNomeDeUnidade } from '@/domain';
import { Janela } from './Janela';

interface NomeUnidadeModalProps {
  titulo: string;
  explicacao?: string;
  confirmar: string;
  inicial: string;
  /** Nomes das outras unidades: duas iguais não se distinguiriam na lista. */
  ocupados: readonly string[];
  onFechar: () => void;
  onConfirmar: (nome: string) => void;
}

export function NomeUnidadeModal(p: NomeUnidadeModalProps) {
  const [nome, setNome] = useState(p.inicial);
  const id = useId();
  const repetido = p.ocupados.some((o) => mesmoNomeDeUnidade(o, nome));
  const valido = nome.trim() !== '' && !repetido;
  return (
    <Janela
      titulo={p.titulo}
      subtitulo={p.explicacao}
      onFechar={p.onFechar}
      onConfirmar={() => valido && p.onConfirmar(nome.trim())}
      acoes={
        <>
          <button type="button" className="btn btn-ghost" onClick={p.onFechar}>
            Cancelar
          </button>
          <button type="submit" className="btn btn-primary" disabled={!valido}>
            {p.confirmar}
          </button>
        </>
      }
    >
      <label htmlFor={id} className="font-medium text-texto">
        Nome da unidade
      </label>
      <input
        id={id}
        className="input"
        autoFocus
        onFocus={(e) => e.target.select()}
        maxLength={80}
        placeholder="Ex.: 1ª Vara de Família"
        value={nome}
        onChange={(e) => setNome(e.target.value)}
        aria-invalid={repetido}
        aria-describedby={repetido ? `${id}-erro` : undefined}
      />
      {repetido && (
        <div id={`${id}-erro`} role="alert" className="text-aviso">
          Já existe uma unidade com esse nome.
        </div>
      )}
    </Janela>
  );
}
