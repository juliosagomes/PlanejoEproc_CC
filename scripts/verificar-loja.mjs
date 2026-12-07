#!/usr/bin/env node
/**
 * Confere que o build da LOJA não leva o código que escreve no Eproc
 * (decisoes.md#D-49).
 *
 * A ficha da loja, a política de privacidade e a divulgação dizem que o app só
 * lê o Eproc. Isso só continua verdadeiro se o coletor escritor não estiver no
 * bundle — e ele sai de lá porque `ESCRITA_DISPONIVEL` é uma constante trocada
 * na compilação. Este script é a prova, rodada depois de `npm run build`.
 *
 * Uso: `node scripts/verificar-loja.mjs [pasta]` (padrão: dist-ext).
 * Com `--com-escrita`, inverte: confere que um build `build:escrita` TEM o código
 * (para o caso de a chave deixar de funcionar e ninguém perceber).
 */
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';

const args = process.argv.slice(2);
const comEscrita = args.includes('--com-escrita');
const pasta = args.find((a) => !a.startsWith('--')) ?? 'dist-ext';

/** Textos que só existem no coletor escritor e na sua ponte. */
const MARCAS = ['__planejoProgressoCriacao', 'sbmCadastrarLocalizadorOrgao', 'frmLocalizadorOrgaoCadastro'];

async function arquivosJs(dir) {
  const achados = [];
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const caminho = join(dir, e.name);
    if (e.isDirectory()) achados.push(...(await arquivosJs(caminho)));
    else if (e.name.endsWith('.js') || e.name.endsWith('.html')) achados.push(caminho);
  }
  return achados;
}

let arquivos;
try {
  arquivos = await arquivosJs(pasta);
} catch {
  console.error(`Não achei a pasta "${pasta}". Rode o build antes.`);
  process.exit(2);
}

const achadas = new Map();
for (const arquivo of arquivos) {
  const texto = await readFile(arquivo, 'utf8');
  for (const marca of MARCAS) {
    if (texto.includes(marca)) achadas.set(marca, [...(achadas.get(marca) ?? []), arquivo]);
  }
}

if (comEscrita) {
  const faltam = MARCAS.filter((m) => !achadas.has(m));
  if (faltam.length > 0) {
    console.error(`O build com escrita não tem: ${faltam.join(', ')}. A chave não está ligando o código.`);
    process.exit(1);
  }
  console.log(`OK: o build com escrita tem o coletor escritor (${pasta}).`);
} else {
  if (achadas.size > 0) {
    console.error('O build da loja leva código que escreve no Eproc:');
    for (const [marca, onde] of achadas) console.error(`  ${marca}: ${onde.join(', ')}`);
    console.error('A ficha e a política da loja dizem "só leitura". Confira ESCRITA_DISPONIVEL (src/infra/eproc/escrita.ts).');
    process.exit(1);
  }
  console.log(`OK: o build da loja não tem o coletor escritor (${pasta}).`);
}
