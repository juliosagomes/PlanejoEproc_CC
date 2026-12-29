import { describe, expect, it } from 'vitest';
import type { CatalogoUnidade, LocalizadorUnidade } from '@/domain';
import { itensParaCriar, planejarCriacao } from './planejar';

function no(id: string, nome: string, extra: Record<string, unknown> = {}) {
  return { id, data: { nome, ja_criado: false, flags: [], ...extra } };
}

function catalogo(siglas: string[]): CatalogoUnidade {
  const localizadores: LocalizadorUnidade[] = siglas.map((s) => ({ sigla: s, nome: s, sistema: false }));
  return {
    version: 1,
    unidade: { chave: 'h::x::U', host: 'h', login: 'x', sigla: 'U' },
    coletadoEm: '2026-12-06T00:00:00Z',
    localizadores,
    fontes: {},
  } as unknown as CatalogoUnidade;
}

const estados = (p: ReturnType<typeof planejarCriacao>) =>
  p.itens.map((i) => `${i.item.chave}:${i.estado}`);

describe('planejarCriacao', () => {
  it('separa o que vai criar do que já existe, sem ligar para acento, caixa nem emoji', () => {
    const p = planejarCriacao(
      [no('1', 'Novo Um'), no('2', '📝 Citação DJE'), no('3', 'minutar')],
      catalogo(['Citacao dje', 'Minutar']),
    );
    expect(estados(p)).toEqual(['NOVO UM:criar', 'CITACAO DJE:jaExiste', 'MINUTAR:jaExiste']);
  });

  it('localizador de sistema e atalho nunca entram, a mesma regra do checklist', () => {
    const p = planejarCriacao(
      [
        no('1', 'Padrão do Eproc', { sistema: true }),
        no('2', 'Alvo'),
        no('3', '', { atalhoPara: '2' }),
        no('4', 'Outro plano', { atalhoOutroPlano: { planoId: 'p', planoNome: 'P', nodeId: 'n', nodeNome: 'N' } }),
      ],
      catalogo([]),
    );
    expect(estados(p)).toEqual(['ALVO:criar']);
  });

  it('cópias do mesmo localizador viram um item só, com todos os nós', () => {
    const p = planejarCriacao(
      [no('1', 'Minutar B', { descricao: '' }), no('2', 'Minutar B', { descricao: 'para a secretaria' })],
      catalogo([]),
    );
    expect(p.itens).toHaveLength(1);
    expect(p.itens[0]?.nodeIds).toEqual(['1', '2']);
    expect(p.itens[0]?.item.descricao).toBe('para a secretaria');
  });

  it('nomes que a régua acha iguais mas se escrevem diferente ficam bloqueados', () => {
    const p = planejarCriacao([no('1', 'Minutar B'), no('2', 'MINUTAR b')], catalogo([]));
    expect(p.itens[0]?.estado).toBe('bloqueado');
    expect(p.itens[0]?.motivo).toMatch(/nomes parecidos/);
  });

  it('nome vazio, com apóstrofo ou grande demais fica bloqueado, e emoji conta mais de um', () => {
    const p = planejarCriacao(
      [no('1', '   '), no('2', "D'Ávila"), no('3', `${'x'.repeat(112)}📝`), no('4', 'x'.repeat(120))],
      catalogo([]),
    );
    const por = Object.fromEntries(p.itens.map((i) => [i.nodeIds[0], i]));
    expect(por['1']?.motivo).toMatch(/sem nome/);
    expect(por['2']?.motivo).toMatch(/apóstrofo/);
    expect(por['3']?.motivo).toMatch(/120 caracteres/);
    expect(por['4']?.estado).toBe('criar');
  });

  it('marcado como criado, mas a unidade não tem: avisa e não envia', () => {
    const p = planejarCriacao([no('1', 'Fantasma', { ja_criado: true })], catalogo(['Outro']));
    expect(p.itens[0]?.estado).toBe('jaMarcado');
    expect(itensParaCriar(p, new Set(['FANTASMA']))).toEqual([]);
  });

  it('sem catálogo da unidade não há o que comparar: tudo bloqueado', () => {
    const p = planejarCriacao([no('1', 'Novo')], null);
    expect(p.semCatalogo).toBe(true);
    expect(p.itens[0]?.estado).toBe('bloqueado');
    expect(p.itens[0]?.motivo).toMatch(/Sincronize/);
  });

  it('só segue para a aba o que está marcado para criar', () => {
    const p = planejarCriacao([no('1', 'A'), no('2', 'B'), no('3', 'Existe')], catalogo(['Existe']));
    expect(itensParaCriar(p, new Set(['A', 'B', 'EXISTE'])).map((i) => i.chave)).toEqual(['A', 'B']);
    expect(itensParaCriar(p, new Set(['B'])).map((i) => i.chave)).toEqual(['B']);
  });
});
