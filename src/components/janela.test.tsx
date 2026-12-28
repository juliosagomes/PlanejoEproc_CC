import { act, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NumeroInput } from './NumeroInput';
import { useJanela } from './useJanela';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let raiz: Root;
let caixa: HTMLDivElement;
beforeEach(() => {
  caixa = document.createElement('div');
  document.body.appendChild(caixa);
  raiz = createRoot(caixa);
});
afterEach(() => {
  act(() => raiz.unmount());
  caixa.remove();
});

const el = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const tecla = (key: string, extra: KeyboardEventInit = {}) => {
  const e = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...extra });
  act(() => void (document.activeElement ?? document.body).dispatchEvent(e));
  return e;
};

function Janela({ onFechar, prefixo = '' }: { onFechar: () => void; prefixo?: string }) {
  const ref = useJanela(true, onFechar);
  return (
    <div ref={ref} id={`${prefixo}janela`} role="dialog">
      <button id={`${prefixo}um`}>Um</button>
      <input id={`${prefixo}combo`} role="combobox" aria-expanded="false" readOnly />
      <button id={`${prefixo}dois`}>Dois</button>
    </div>
  );
}

function Tela({ fechou }: { fechou?: () => void }) {
  const [aberta, setAberta] = useState(false);
  return (
    <>
      <button id="abrir" onClick={() => setAberta(true)}>
        Abrir
      </button>
      {aberta && (
        <Janela
          onFechar={() => {
            fechou?.();
            setAberta(false);
          }}
        />
      )}
    </>
  );
}

const abrir = () => {
  el('abrir').focus();
  act(() => el('abrir').click());
};

describe('useJanela (D-51)', () => {
  it('leva o foco para dentro e o devolve a quem abriu', () => {
    act(() => raiz.render(<Tela />));
    abrir();
    expect(document.activeElement).toBe(el('janela'));
    tecla('Escape');
    expect(el('janela')).toBeNull();
    expect(document.activeElement).toBe(el('abrir'));
  });

  it('Tab dá a volta dentro da janela', () => {
    act(() => raiz.render(<Tela />));
    abrir();
    el('dois').focus();
    expect(tecla('Tab').defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(el('um'));
    tecla('Tab', { shiftKey: true });
    expect(document.activeElement).toBe(el('dois'));
    // Entre os do meio, quem anda é o navegador.
    el('um').focus();
    expect(tecla('Tab').defaultPrevented).toBe(false);
  });

  it('Esc com uma lista aberta fecha a lista, e não a janela', () => {
    act(() => raiz.render(<Tela />));
    abrir();
    el('combo').setAttribute('aria-expanded', 'true');
    el('combo').focus();
    tecla('Escape');
    expect(el('janela')).not.toBeNull();
    el('combo').setAttribute('aria-expanded', 'false');
    tecla('Escape');
    expect(el('janela')).toBeNull();
  });

  it('com uma janela sobre a outra, Esc fecha só a de cima', () => {
    const debaixo = vi.fn();
    const decima = vi.fn();
    act(() => raiz.render(<Janela onFechar={debaixo} />));
    act(() =>
      raiz.render(
        <>
          <Janela onFechar={debaixo} />
          <Janela onFechar={decima} prefixo="b" />
        </>,
      ),
    );
    tecla('Escape');
    expect(decima).toHaveBeenCalledTimes(1);
    expect(debaixo).not.toHaveBeenCalled();
  });
});

describe('NumeroInput', () => {
  const digitar = (texto: string) => {
    const input = caixa.querySelector('input')!;
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
    act(() => {
      set.call(input, texto);
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
  };

  it('só entrega número que serve, e diz por que recusou', () => {
    const emitidos: (number | undefined)[] = [];
    function Campo() {
      const [v, setV] = useState<number | undefined>(undefined);
      return (
        <NumeroInput
          valor={v}
          min={1}
          max={31}
          erro="Use um dia de 1 a 31."
          onChange={(n) => {
            emitidos.push(n);
            setV(n);
          }}
        />
      );
    }
    act(() => raiz.render(<Campo />));
    digitar('4');
    digitar('45');
    expect(emitidos).toEqual([4, undefined]);
    // O que foi digitado continua no campo, com o motivo.
    expect(caixa.querySelector('input')!.value).toBe('45');
    expect(caixa.querySelector('[role="alert"]')?.textContent).toBe('Use um dia de 1 a 31.');
    digitar('5');
    expect(emitidos.at(-1)).toBe(5);
    expect(caixa.querySelector('[role="alert"]')).toBeNull();
  });
});
