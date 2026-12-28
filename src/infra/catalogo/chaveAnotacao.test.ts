import { describe, expect, it } from 'vitest';
import { chaveAnotacao, chaveAnotacaoAntiga, nomeDaChave } from './chaveAnotacao';

/* ============================================================================
 * A chave da anotação (decisoes.md#D-25).
 *
 * O casamento entre jeitos diferentes de escrever o mesmo localizador é de quem
 * busca (`storeAnotacoes.test.ts`); aqui, só o que a chave junta e separa.
 * ========================================================================== */

describe('chaveAnotacao', () => {
  it('localizador entra com o nome exato: emoji e pontuação separam', () => {
    const a = chaveAnotacao('Localizador', '🔔 TRIAGEM 🔔');
    expect(chaveAnotacao('Localizador', ' 🔔  TRIAGEM 🔔')).toBe(a);
    expect(chaveAnotacao('Localizador', 'TRIAGEM')).not.toBe(a);
    expect(nomeDaChave(a)).toBe('🔔 TRIAGEM 🔔');
  });

  it('a chave antiga continua sabendo achar o que já foi escrito', () => {
    const a = chaveAnotacaoAntiga('📝 Minutar (Secretaria)');
    expect(a).toBe('Localizador|MINUTAR SECRETARIA');
    expect(chaveAnotacaoAntiga('CITACAO DJE')).toBe(chaveAnotacaoAntiga('Citação DJE'));
    expect(nomeDaChave(a)).toBeNull();
  });

  it('os outros tipos normalizam caixa e espaço, mas preservam a pontuação', () => {
    expect(chaveAnotacao('Modelo', '  Despacho   citação ')).toBe(
      chaveAnotacao('Modelo', 'DESPACHO CITAÇÃO'),
    );
    // Aqui a régua do localizador colapsaria os dois, e nomes de modelo se
    // distinguem por pontuação com frequência demais para isso.
    expect(chaveAnotacao('Modelo', 'Despacho - citação')).not.toBe(
      chaveAnotacao('Modelo', 'Despacho citação'),
    );
  });

  it('o mesmo nome em tipos diferentes são anotações diferentes', () => {
    expect(chaveAnotacao('Modelo', 'Intimação')).not.toBe(
      chaveAnotacao('Texto padrão', 'Intimação'),
    );
  });
});
