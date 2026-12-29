import { describe, expect, it } from 'vitest';
import {
  byteWindows1252,
  codificarCampo,
  codificarFormulario,
  comoGravadoNoEproc,
  tamanhoNoEproc,
} from './codificacaoEproc';

describe('codificação do formulário do Eproc (windows-1252)', () => {
  it('acento vai como byte, não como UTF-8', () => {
    expect(codificarCampo('ção')).toBe('%E7%E3o');
  });

  it('o que não cabe em windows-1252 vira referência numérica antes do percent-encoding', () => {
    // 📝 = U+1F4DD = 128221 → "&#128221;" → %26%23128221%3B
    expect(codificarCampo('📝')).toBe('%26%23128221%3B');
  });

  it('a faixa 0x80–0x9F de windows-1252 não vira entidade (travessão e aspas)', () => {
    expect(byteWindows1252(0x2013)).toBe(0x96);
    expect(codificarCampo('a–b')).toBe('a%96b');
    expect(codificarCampo('“x”')).toBe('%93x%94');
  });

  it('espaço vira +, e só A-Za-z0-9*-._ passam sem percent-encoding', () => {
    expect(codificarCampo('ZZ-PLANEJO TESTE_1.x*')).toBe('ZZ-PLANEJO+TESTE_1.x*');
    expect(codificarCampo('a&b=c#d;')).toBe('a%26b%3Dc%23d%3B');
  });

  it('quebra de linha vira CRLF', () => {
    expect(codificarCampo('a\nb')).toBe('a%0D%0Ab');
    expect(codificarCampo('a\r\nb')).toBe('a%0D%0Ab');
  });

  it('monta nome=valor na ordem dada', () => {
    expect(
      codificarFormulario([
        ['txtSigLocalizador', 'Citação'],
        ['selSinLocalizadorFixo', 'N'],
      ]),
    ).toBe('txtSigLocalizador=Cita%E7%E3o&selSinLocalizadorFixo=N');
  });
});

describe('tamanho que vale para o maxlength', () => {
  it('conta o texto como o Eproc o guarda: emoji vale nove', () => {
    expect(comoGravadoNoEproc('ZZ ção 📝')).toBe('ZZ ção &#128221;');
    expect(tamanhoNoEproc('📝')).toBe(9);
    expect(tamanhoNoEproc('ção')).toBe(3);
  });
});
