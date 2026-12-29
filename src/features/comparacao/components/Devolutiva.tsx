import { useState } from 'react';

interface Props {
  textos: { id: string; autor: string; texto: string }[];
}

/** Um texto por pessoa, para colar no e-mail ou no Teams (decisoes.md#D-61). */
export function Devolutiva({ textos }: Props) {
  const [copiada, setCopiada] = useState<string | null>(null);
  const [falhou, setFalhou] = useState(false);
  const copiar = async (id: string, texto: string) => {
    try {
      await navigator.clipboard.writeText(texto);
      setCopiada(id);
      setFalhou(false);
    } catch {
      setFalhou(true);
    }
  };
  return (
    <div className="flex-1 min-h-0 overflow-auto scroll p-5 flex flex-col gap-5">
      {falhou && (
        <p role="alert" className="m-0 text-[12.5px]" style={{ color: 'var(--perigo)' }}>
          O navegador não deixou copiar. Selecione o texto e use Ctrl+C.
        </p>
      )}
      {textos.map((t) => (
        <section key={t.id} className="max-w-[860px] w-full">
          <div className="flex items-center gap-3 mb-2">
            <h3 className="text-[14px] font-semibold m-0 flex-1 break-words">{t.autor}</h3>
            <button type="button" className="btn btn-sm" onClick={() => void copiar(t.id, t.texto)}>
              {copiada === t.id ? 'Copiado' : 'Copiar texto'}
            </button>
          </div>
          <pre
            className="m-0 p-4 rounded-lg bg-superficie-2 text-[12.5px] leading-relaxed whitespace-pre-wrap break-words"
            style={{ fontFamily: 'inherit', border: '1px solid var(--borda)' }}
          >
            {t.texto}
          </pre>
        </section>
      ))}
    </div>
  );
}
