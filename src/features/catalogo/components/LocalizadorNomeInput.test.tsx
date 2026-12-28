import { act, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { LocalizadorOrgao } from '@/domain';
import { LocalizadorNomeInput } from './LocalizadorNomeInput';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const itens = ['Aguardar audiência', 'Aguardar perícia'].map(
  (nome, i) => ({ id: `l${i}`, nome, descricao: '' }) as unknown as LocalizadorOrgao,
);

let raiz: Root;
let caixa: HTMLDivElement;
const escolheu = vi.fn();
let nome = '';

function Campo() {
  const [v, setV] = useState('');
  nome = v;
  return (
    <LocalizadorNomeInput
      value={v}
      itens={itens}
      onChangeNome={setV}
      onPickFromCatalogo={(it) => {
        escolheu(it.nome);
        setV(it.nome);
      }}
      onDeleteEmpty={() => {}}
    />
  );
}

beforeEach(() => {
  escolheu.mockClear();
  caixa = document.createElement('div');
  document.body.appendChild(caixa);
  raiz = createRoot(caixa);
  act(() => raiz.render(<Campo />));
  act(() => input().focus());
});
afterEach(() => {
  act(() => raiz.unmount());
  caixa.remove();
});

const input = () => caixa.querySelector<HTMLInputElement>('input.rs__input')!;
const digitar = (texto: string) => {
  const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
  act(() => {
    set.call(input(), texto);
    input().dispatchEvent(new Event('input', { bubbles: true }));
  });
};
const tecla = (key: string) =>
  act(() => void input().dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })));

describe('Enter no nome do localizador', () => {
  it('fica com o que foi digitado, mesmo com sugestões na lista', () => {
    digitar('Aguard');
    tecla('Enter');
    expect(nome).toBe('Aguard');
    expect(escolheu).not.toHaveBeenCalled();
    expect(input().value).toBe('Aguard');
  });

  it('nome inteiro de um item é escolher o item', () => {
    digitar('aguardar perícia');
    tecla('Enter');
    expect(escolheu).toHaveBeenCalledWith('Aguardar perícia');
  });

  it('descer com a seta e dar Enter escolhe o destacado', () => {
    digitar('Aguard');
    tecla('ArrowDown');
    tecla('Enter');
    expect(escolheu).toHaveBeenCalledWith('Aguardar audiência');
  });
});
