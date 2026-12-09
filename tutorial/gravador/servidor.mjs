// Gravador da narração do tutorial (decisoes.md#D-51).
// Uso: node tutorial/gravador/servidor.mjs  →  http://localhost:5178
//
// Só escuta em 127.0.0.1. Lê as falas de tutorial/roteiro/*.md e grava cada
// tomada, sem tratamento, em tutorial/audio-bruto/<fala>/<data>.wav, com um
// .json ao lado (texto lido, hash do texto, pico, duração). Nenhuma tomada é
// apagada: a edição usa a mais recente de cada fala.

import { createServer } from 'node:http';
import { readFile, writeFile, mkdir, readdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const AQUI = dirname(fileURLToPath(import.meta.url));
const ROTEIRO = join(AQUI, '..', 'roteiro');
const BRUTO = join(AQUI, '..', 'audio-bruto');
const PORTA = 5178;

const ESTATICOS = {
  '/': ['index.html', 'text/html; charset=utf-8'],
  '/gravador.js': ['gravador.js', 'text/javascript; charset=utf-8'],
  '/captura-worklet.js': ['captura-worklet.js', 'text/javascript; charset=utf-8'],
};

const ID_VALIDO = /^([a-d]\d+-\d+[a-z]?|tom-da-sala)$/;
const ARQ_VALIDO = /^[\dT-]+\.wav$/;

const hashTexto = (t) => createHash('sha1').update(t).digest('hex').slice(0, 10);

/** Capítulos e falas, na ordem dos arquivos e do texto. */
async function lerRoteiro() {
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

async function tomadas(id) {
  let nomes;
  try {
    nomes = (await readdir(join(BRUTO, id))).filter((f) => ARQ_VALIDO.test(f)).sort();
  } catch {
    return [];
  }
  const lista = [];
  for (const arquivo of nomes) {
    let meta = {};
    try {
      meta = JSON.parse(await readFile(join(BRUTO, id, arquivo.replace(/\.wav$/, '.json')), 'utf-8'));
    } catch {
      /* tomada sem .json: segue sem metadados */
    }
    lista.push({ arquivo, hash: meta.hash, picoDb: meta.picoDb, fundoDb: meta.fundoDb, duracao: meta.duracao });
  }
  return lista;
}

async function corpo(req) {
  const partes = [];
  for await (const p of req) partes.push(p);
  return Buffer.concat(partes);
}

function responder(res, status, dados, tipo = 'application/json; charset=utf-8') {
  res.writeHead(status, { 'content-type': tipo, 'cache-control': 'no-store' });
  res.end(tipo.startsWith('application/json') ? JSON.stringify(dados) : dados);
}

const servidor = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://localhost:${PORTA}`);

    if (req.method === 'GET' && ESTATICOS[url.pathname]) {
      const [arq, tipo] = ESTATICOS[url.pathname];
      return responder(res, 200, await readFile(join(AQUI, arq)), tipo);
    }

    if (req.method === 'GET' && url.pathname === '/api/roteiro') {
      const capitulos = await lerRoteiro();
      for (const c of capitulos) for (const f of c.falas) f.tomadas = await tomadas(f.id);
      return responder(res, 200, { capitulos, tomDaSala: await tomadas('tom-da-sala') });
    }

    // GET /api/audio/<fala>/<arquivo>.wav
    const audio = url.pathname.match(/^\/api\/audio\/([^/]+)\/([^/]+)$/);
    if (req.method === 'GET' && audio && ID_VALIDO.test(audio[1]) && ARQ_VALIDO.test(audio[2])) {
      return responder(res, 200, await readFile(join(BRUTO, audio[1], audio[2])), 'audio/wav');
    }

    // POST /api/tomada?id=<fala>  corpo: WAV; cabeçalho x-meta: JSON em URI encoding
    if (req.method === 'POST' && url.pathname === '/api/tomada') {
      const id = url.searchParams.get('id') ?? '';
      if (!ID_VALIDO.test(id)) return responder(res, 400, { erro: 'fala inválida' });
      const wav = await corpo(req);
      if (wav.length < 44 || wav.toString('ascii', 0, 4) !== 'RIFF') return responder(res, 400, { erro: 'não é WAV' });
      const meta = JSON.parse(decodeURIComponent(String(req.headers['x-meta'] ?? '%7B%7D')));
      const carimbo = new Date().toISOString().replace(/[:.]/g, '-').replace('Z', '');
      await mkdir(join(BRUTO, id), { recursive: true });
      await writeFile(join(BRUTO, id, `${carimbo}.wav`), wav);
      await writeFile(join(BRUTO, id, `${carimbo}.json`), JSON.stringify({ id, ...meta }, null, 2));
      return responder(res, 200, { arquivo: `${carimbo}.wav` });
    }

    responder(res, 404, { erro: 'não encontrado' });
  } catch (e) {
    responder(res, 500, { erro: String(e?.message ?? e) });
  }
});

servidor.listen(PORTA, '127.0.0.1', () => {
  console.log(`Gravador em http://localhost:${PORTA}  (Ctrl+C para encerrar)`);
  console.log(`Tomadas em ${BRUTO}`);
});
