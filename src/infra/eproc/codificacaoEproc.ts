/**
 * Como o navegador envia um formulário do Eproc (decisoes.md#D-49).
 *
 * O Eproc serve as telas em **windows-1252**, e o navegador codifica o envio
 * com o mesmo conjunto: acento vai como byte (`ç` → `%E7`), e o que não cabe — o
 * emoji, por exemplo — vira referência numérica (`📝` → `&#128221;`) antes do
 * percent-encoding. Foi medido em 06/12/2026: um localizador cadastrado com
 * `ZZ-PLANEJO-TESTE ção 📝` voltou idêntico na listagem.
 *
 * Quem envia por `fetch` precisa fazer o mesmo à mão, porque `URLSearchParams`
 * codifica em UTF-8 e o Eproc leria `Ã§Ã£o`. **O coletor escritor tem uma cópia
 * destas funções dentro dele** — ele é injetado na página e não importa nada —,
 * e `criarLocalizadores.test.ts` confere que as duas dão o mesmo resultado.
 */

/** Pontos de código de windows-1252 que não coincidem com o Unicode (0x80–0x9F). */
const ESPECIAIS_1252: Readonly<Record<number, number>> = {
  0x20ac: 0x80, 0x201a: 0x82, 0x0192: 0x83, 0x201e: 0x84, 0x2026: 0x85, 0x2020: 0x86,
  0x2021: 0x87, 0x02c6: 0x88, 0x2030: 0x89, 0x0160: 0x8a, 0x2039: 0x8b, 0x0152: 0x8c,
  0x017d: 0x8e, 0x2018: 0x91, 0x2019: 0x92, 0x201c: 0x93, 0x201d: 0x94, 0x2022: 0x95,
  0x2013: 0x96, 0x2014: 0x97, 0x02dc: 0x98, 0x2122: 0x99, 0x0161: 0x9a, 0x203a: 0x9b,
  0x0153: 0x9c, 0x017e: 0x9e, 0x0178: 0x9f,
};

/** O byte de windows-1252 para um ponto de código, ou `null` se não existe. */
export function byteWindows1252(cp: number): number | null {
  if (cp < 0x80) return cp;
  if (cp >= 0xa0 && cp <= 0xff) return cp;
  return ESPECIAIS_1252[cp] ?? null;
}

/** O texto como o Eproc o guarda: o que não cabe em windows-1252 vira `&#N;`. */
export function comoGravadoNoEproc(texto: string): string {
  let saida = '';
  for (const ch of texto) {
    const cp = ch.codePointAt(0) as number;
    saida += byteWindows1252(cp) === null ? `&#${cp};` : ch;
  }
  return saida;
}

/**
 * Tamanho que vale para o `maxlength` do Eproc: depois de codificado. Um emoji
 * conta nove caracteres (`&#128221;`), não um.
 */
export function tamanhoNoEproc(texto: string): number {
  return comoGravadoNoEproc(texto).length;
}

/**
 * Valor de um campo em `application/x-www-form-urlencoded`, na codificação do
 * Eproc: espaço vira `+`, quebra de linha vira CRLF, e só `A-Za-z0-9*-._` passa
 * sem percent-encoding.
 */
export function codificarCampo(texto: string): string {
  let saida = '';
  const normalizado = texto.replace(/\r\n|\r|\n/g, '\r\n');
  for (const ch of normalizado) {
    const cp = ch.codePointAt(0) as number;
    const byte = byteWindows1252(cp);
    const bytes = byte !== null ? [byte] : Array.from(`&#${cp};`, (c) => c.charCodeAt(0));
    for (const b of bytes) {
      if (
        (b >= 0x30 && b <= 0x39) ||
        (b >= 0x41 && b <= 0x5a) ||
        (b >= 0x61 && b <= 0x7a) ||
        b === 0x2a || b === 0x2d || b === 0x2e || b === 0x5f
      ) {
        saida += String.fromCharCode(b);
      } else if (b === 0x20) {
        saida += '+';
      } else {
        saida += `%${b.toString(16).toUpperCase().padStart(2, '0')}`;
      }
    }
  }
  return saida;
}

/** `nome=valor&nome=valor`, na ordem dada. */
export function codificarFormulario(pares: ReadonlyArray<readonly [string, string]>): string {
  return pares.map(([n, v]) => `${codificarCampo(n)}=${codificarCampo(v)}`).join('&');
}
