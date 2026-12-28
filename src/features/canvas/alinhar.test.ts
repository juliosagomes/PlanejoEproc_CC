import { describe, expect, it } from 'vitest';
import { posicoesAlinhadas } from './alinhar';

const r = (id: string, x: number, y: number) => ({ id, x, y, largura: 180, altura: 60 });

describe('posicoesAlinhadas', () => {
  it('em coluna, separa os que estavam lado a lado', () => {
    const p = posicoesAlinhadas([r('a', 0, 0), r('b', 300, 10), r('c', 600, 20)], 'coluna');
    expect(p).toEqual({ a: { x: 0, y: 0 }, b: { x: 0, y: 84 }, c: { x: 0, y: 168 } });
  });

  it('em linha, idem no outro eixo', () => {
    const p = posicoesAlinhadas([r('b', 20, 200), r('a', 0, 0)], 'linha');
    expect(p).toEqual({ a: { x: 0, y: 0 }, b: { x: 204, y: 0 } });
  });

  it('quem já cabe fica onde está no eixo livre', () => {
    const p = posicoesAlinhadas([r('a', 0, 0), r('b', 50, 400)], 'coluna');
    expect(p.b).toEqual({ x: 0, y: 400 });
  });
});
