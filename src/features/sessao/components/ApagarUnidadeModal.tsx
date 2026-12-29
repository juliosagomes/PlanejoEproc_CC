import { useId, useState } from 'react';
import { Icon } from '@/components/Icon';
import { contarPlanosDaUnidade } from '@/infra/storage';
import { baixarPlanosDaUnidade } from '../planosLocais';
import { Janela } from './Janela';

interface ApagarUnidadeModalProps {
  id: string;
  nome: string;
  onFechar: () => void;
  onApagar: () => void;
}

/** Pede a palavra digitada pelo mesmo motivo do D-18: daqui não há desfazer. */
export function ApagarUnidadeModal({ id, nome, onFechar, onApagar }: ApagarUnidadeModalProps) {
  const [texto, setTexto] = useState('');
  const campo = useId();
  const total = contarPlanosDaUnidade(id);
  const pode = texto.trim().toUpperCase() === 'APAGAR';
  return (
    <Janela
      titulo={`Apagar a unidade "${nome}"`}
      onFechar={onFechar}
      onConfirmar={() => pode && onApagar()}
      acoes={
        <>
          <button type="button" className="btn btn-ghost" onClick={onFechar}>
            Cancelar
          </button>
          <button type="submit" className="btn btn-danger" disabled={!pode}>
            Apagar unidade
          </button>
        </>
      }
    >
      <p className="m-0">
        {total === 1 ? 'Sai 1 plano' : `Saem ${total} planos`}, mais os setores, o painel, os mapas e o
        catálogo desta unidade. As outras unidades não mudam, e nada muda no Eproc. Não dá para desfazer.
      </p>
      {total > 0 && (
        <button type="button" className="btn self-start" onClick={() => baixarPlanosDaUnidade(id)}>
          <Icon.Download /> Salvar cópia dos planos
        </button>
      )}
      <label htmlFor={campo} className="font-medium text-texto">
        Para confirmar, digite APAGAR
      </label>
      <input
        id={campo}
        className="input"
        autoComplete="off"
        autoFocus
        value={texto}
        onChange={(e) => setTexto(e.target.value)}
      />
    </Janela>
  );
}
