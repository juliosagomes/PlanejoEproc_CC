import { useEffect, useId, useRef, useState } from 'react';

interface NumeroInputProps {
  valor: number | undefined;
  /** `undefined` com o campo vazio ou com um número que não serve. */
  onChange: (n: number | undefined) => void;
  min?: number;
  max?: number;
  /** O que dizer quando o número não serve: "Use um dia de 1 a 31." */
  erro: string;
  'aria-label'?: string;
}

/**
 * Campo de número inteiro com limites.
 *
 * `min` e `max` num `<input type="number">` só valem no envio de formulário, e
 * aqui não há envio: o plano guardava "dia 45" e "um dia e meio". O texto
 * digitado mora neste componente, para continuar na tela com o motivo, e só
 * sai daqui número que o Eproc aceita.
 */
export function NumeroInput({ valor, onChange, min = 0, max, erro, 'aria-label': ariaLabel }: NumeroInputProps) {
  const [texto, setTexto] = useState(valor === undefined ? '' : String(valor));
  const [incompleto, setIncompleto] = useState(false);
  const emitido = useRef(valor);
  const erroId = useId();

  // Mudou por fora (trocar o tipo de controle, aplicar a regra do Eproc).
  useEffect(() => {
    if (valor === emitido.current) return;
    emitido.current = valor;
    setTexto(valor === undefined ? '' : String(valor));
    setIncompleto(false);
  }, [valor]);

  const serve = (n: number) => Number.isInteger(n) && n >= min && (max === undefined || n <= max);
  const invalido = incompleto || (texto !== '' && !serve(Number(texto)));

  return (
    <>
      <input
        className="input"
        type="number"
        step={1}
        min={min}
        max={max}
        inputMode="numeric"
        value={texto}
        onChange={(e) => {
          const t = e.target.value;
          const n = Number(t);
          const proximo = t !== '' && serve(n) ? n : undefined;
          setTexto(t);
          // "-" ou "1e": o navegador entrega vazio e marca `badInput`.
          setIncompleto(e.target.validity?.badInput ?? false);
          emitido.current = proximo;
          onChange(proximo);
        }}
        aria-label={ariaLabel}
        aria-invalid={invalido || undefined}
        aria-describedby={invalido ? erroId : undefined}
      />
      {invalido && (
        <div id={erroId} role="alert" className="text-[11.5px] mt-1" style={{ color: 'var(--perigo)' }}>
          {erro}
        </div>
      )}
    </>
  );
}
