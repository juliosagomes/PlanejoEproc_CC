// Lê as falas de tutorial/roteiro/*.md. Usado pelo gravador e pelo tratamento
// do áudio (tratar.py chama `node roteiro.mjs`, que imprime o JSON).

import { readFile, readdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROTEIRO = join(dirname(fileURLToPath(import.meta.url)), '..', 'roteiro');

export const hashTexto = (t) => createHash('sha1').update(t).digest('hex').slice(0, 10);

/** Capítulos e falas, na ordem dos arquivos e do texto. */
export async function lerRoteiro() {
  const arquivos = (await readdir(ROTEIRO)).filter((f) => f.endsWith('.md') && f !== 'LEIA-ME.md').sort();
  const capitulos = [];
  for (const arq of arquivos) {
    const md = (await readFile(join(ROTEIRO, arq), 'utf-8')).replace(/\r\n/g, '\n');
    let cap = null;
    for (const parte of md.split(/^(?=#{1,3} )/m)) {
      const h = parte.match(/^(#{1,3}) (.+)$/m);
      if (!h) continue;
      const [, nivel, titulo] = h;
      if (nivel.length < 3) {
        const m = titulo.match(/^([a-d]\d+-[\w-]+) · (.+)$/);
        if (m) capitulos.push((cap = { id: m[1], titulo: m[2], falas: [] }));
        continue;
      }
      if (!cap) continue;
      const id = titulo.trim();
      const corpo = parte.slice(parte.indexOf('\n') + 1);
      const paragrafos = corpo.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
      const texto = paragrafos
        .filter((p) => !/^(Cena:|Gatilhos:|\[|>|---)/.test(p))
        .map((p) => p.replace(/\s*\n\s*/g, ' '))
        .join(' ');
      const pendencias = [...corpo.matchAll(/\[(conferir|captura):/g)].map((m) => m[1]);
      cap.falas.push({ id, texto, hash: hashTexto(texto), pendencias: [...new Set(pendencias)] });
    }
  }
  return capitulos;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  process.stdout.write(JSON.stringify(await lerRoteiro()));
}
