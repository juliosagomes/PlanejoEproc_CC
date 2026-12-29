import { beforeEach, describe, expect, it, vi } from 'vitest';
import { criarPlano, excluirPlano, excluirTodosPlanos, listEnvios, planoVazio, registrarEnvio, setEscopo } from '@/infra/storage';
import { LIMITE_ENVIOS } from './envios';

const versao = (n: number) => ({ ...planoVazio(), planoNome: `v${n}` });

beforeEach(() => {
  localStorage.clear();
  setEscopo({ tipo: 'local' });
  vi.useFakeTimers();
  return () => vi.useRealTimers();
});

const enviar = (id: string, n: number) => {
  vi.setSystemTime(new Date(2026, 0, n + 1));
  registrarEnvio(id, versao(n));
};

describe('cópias enviadas (D-57)', () => {
  it('guarda as últimas de cada plano, da mais recente para a mais antiga', () => {
    for (let i = 1; i <= LIMITE_ENVIOS + 2; i++) enviar('a', i);
    enviar('b', 1);
    expect(listEnvios('a').map((e) => e.plano.planoNome)).toEqual(['v5', 'v4', 'v3']);
    expect(listEnvios('b')).toHaveLength(1);
  });

  it('salvar de novo a mesma versão não ocupa outro lugar', () => {
    enviar('a', 1);
    enviar('a', 2);
    vi.setSystemTime(new Date(2026, 5, 1));
    registrarEnvio('a', { ...versao(1), exportedAt: '2026-06-01' });
    expect(listEnvios('a').map((e) => e.plano.planoNome)).toEqual(['v1', 'v2']);
  });

  it('excluir o plano leva as cópias dele', () => {
    const { id } = criarPlano('X');
    enviar(id, 1);
    enviar('outro', 1);
    excluirPlano(id);
    expect(listEnvios(id)).toEqual([]);
    expect(listEnvios('outro')).toHaveLength(1);
    excluirTodosPlanos();
    expect(localStorage.getItem('planejoeproc:envios')).toBeNull();
  });

  it('valor corrompido não impede comparar nem salvar', () => {
    localStorage.setItem('planejoeproc:envios', '{ruim');
    expect(listEnvios('a')).toEqual([]);
    enviar('a', 1);
    expect(listEnvios('a')).toHaveLength(1);
  });
});
