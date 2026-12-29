import { cn } from '@/utils/cn';

export function Alternador<T extends string>({
  rotulo,
  opcoes,
  valor,
  onChange,
}: {
  rotulo: string;
  opcoes: ReadonlyArray<{ id: T; label: string }>;
  valor: T;
  onChange: (v: T) => void;
}) {
  return (
    <div
      role="group"
      aria-label={rotulo}
      className="inline-flex p-0.5 rounded-md bg-superficie-2 border border-borda flex-shrink-0"
    >
      {opcoes.map((opt) => {
        const ativo = valor === opt.id;
        return (
          <button
            key={opt.id}
            type="button"
            onClick={() => onChange(opt.id)}
            aria-pressed={ativo}
            className={cn(
              'px-2.5 py-0.5 text-[11.5px] font-medium rounded-[5px] border-0 cursor-pointer transition-all whitespace-nowrap',
              ativo
                ? 'bg-superficie text-texto shadow-sm ring-1 ring-borda'
                : 'bg-transparent text-texto-2',
            )}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
