import type { ReactNode } from 'react';
import { useJanela } from '@/components/useJanela';

interface JanelaProps {
  titulo: string;
  subtitulo?: ReactNode;
  largura?: number;
  onFechar: () => void;
  /** Enter em qualquer campo confirma, como num formulário comum. */
  onConfirmar: () => void;
  acoes: ReactNode;
  children: ReactNode;
}

/** Moldura das janelas de unidade (decisoes.md#D-56), com o teclado do D-52. */
export function Janela({ titulo, subtitulo, largura = 440, onFechar, onConfirmar, acoes, children }: JanelaProps) {
  const ref = useJanela(true, onFechar);
  return (
    <>
      <div className="scrim no-print" onClick={onFechar} />
      <div
        ref={ref}
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-label={titulo}
        style={{ width: `min(${largura}px, 94vw)` }}
      >
        <form
          className="flex flex-col min-h-0"
          onSubmit={(e) => {
            e.preventDefault();
            onConfirmar();
          }}
        >
          <div className="px-5 pt-4 pb-3" style={{ borderBottom: '1px solid var(--borda)' }}>
            <h2 className="text-[14px] font-semibold m-0">{titulo}</h2>
            {subtitulo && <div className="text-[12px] text-texto-2 mt-0.5">{subtitulo}</div>}
          </div>
          <div className="p-5 flex flex-col gap-3 text-[12.5px] text-texto-2 leading-snug overflow-auto min-h-0">
            {children}
          </div>
          <div
            className="px-5 py-3 flex items-center justify-end gap-2"
            style={{ borderTop: '1px solid var(--borda)', background: 'var(--fundo)' }}
          >
            {acoes}
          </div>
        </form>
      </div>
    </>
  );
}
