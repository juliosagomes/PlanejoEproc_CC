/**
 * Chave de recurso de **escrever no Eproc** (decisoes.md#D-49).
 *
 * Ligada só nos builds de quem pediu: `npm run build:escrita` carrega
 * `.env.escrita` (`VITE_ESCRITA=1`). O build da loja (`npm run build`) sai com
 * ela desligada, e a ficha, a política de privacidade e a divulgação, que
 * prometem "só leitura", continuam verdadeiras.
 *
 * É uma **constante**, e não uma função, de propósito: o Vite troca
 * `import.meta.env.VITE_ESCRITA` na compilação, o Rollup enxerga `if (false)` e
 * apaga o ramo — inclusive o `import()` do coletor escritor. Uma chamada de
 * função entre módulos não seria inlinada, e o código de escrita iria para o
 * bundle da loja mesmo desligado. `scripts/verificar-loja.mjs` confere isso.
 */
export const ESCRITA_DISPONIVEL: boolean = import.meta.env.VITE_ESCRITA === '1';

/**
 * Hosts em que a escrita foi levantada e testada. Os padrões do manifest cobrem
 * outros tribunais (`eprocUrls.ts`), mas formulário, campos e respostas só foram
 * medidos no eproc1g do TJMG — escrever onde ninguém olhou é adivinhar.
 */
export const HOSTS_COM_ESCRITA: readonly string[] = ['eproc1g.tjmg.jus.br'];

export function hostComEscrita(host: string): boolean {
  return HOSTS_COM_ESCRITA.includes(host.trim().toLowerCase());
}
