// Gera prints e vídeos a partir do espelho, no Chrome do próprio computador.
//
// Uso (na raiz do repositório, com o espelho já compilado ou rodando):
//   npm run build:espelho
//   npm i --no-save playwright           # só a biblioteca; usa o Chrome que já está instalado
//   node espelho/gravar.mjs               # prints em espelho/saida/
//   node espelho/gravar.mjs --video       # também grava espelho/saida/video-*.webm
//
// Usa o Chrome instalado (channel: 'chrome'), sem baixar navegador. Os prints
// saem em 1280x800, o tamanho que a Chrome Web Store pede, com escala 1 —
// nada é redimensionado depois, então não há como sair esticado.
//
// Cada cena é uma função curta abaixo. Para um vídeo novo, copie uma cena e
// troque os passos; `devagar()` dá o ritmo de quem está mostrando a tela.

import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = resolve(fileURLToPath(new URL('.', import.meta.url)), '..');
const dist = join(raiz, 'dist-espelho');
const saida = join(raiz, 'espelho', 'saida');
const comVideo = process.argv.includes('--video');
const LARGURA = 1280;
const ALTURA = 800;

let chromium;
try {
  ({ chromium } = await import('playwright'));
} catch {
  console.error('Falta o Playwright. Rode antes: npm i --no-save playwright');
  process.exit(1);
}

// Servidor estático mínimo para dist-espelho (o mesmo build publicado).
const TIPOS = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.woff': 'font/woff', '.png': 'image/png', '.svg': 'image/svg+xml', '.json': 'application/json' };
const servidor = createServer(async (req, res) => {
  const caminho = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const arquivo = join(dist, caminho === '/' ? 'index.html' : caminho);
  if (!arquivo.startsWith(dist)) return res.writeHead(403).end();
  try {
    const corpo = await readFile(arquivo);
    res.writeHead(200, { 'content-type': TIPOS[extname(arquivo)] ?? 'application/octet-stream' }).end(corpo);
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise((r) => servidor.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${servidor.address().port}`;

const navegador = await chromium.launch({ channel: 'chrome' });
await mkdir(saida, { recursive: true });

async function novaPagina({ video = false } = {}) {
  const contexto = await navegador.newContext({
    viewport: { width: LARGURA, height: ALTURA },
    deviceScaleFactor: 1,
    locale: 'pt-BR',
    timezoneId: 'America/Sao_Paulo',
    ...(video ? { recordVideo: { dir: saida, size: { width: LARGURA, height: ALTURA } } } : {}),
  });
  const pagina = await contexto.newPage();
  return { contexto, pagina };
}

const devagar = (pagina, ms = 900) => pagina.waitForTimeout(ms);

/** Abre o editor já no modo local, com o plano de demonstração. */
async function abrirPlano(pagina, extra = '') {
  await pagina.goto(`${base}/editor.html?zerar=1&tema=claro&entrar=local${extra}`);
  await pagina.getByText('Vara Cível', { exact: false }).first().waitFor();
  await devagar(pagina, 600); // o ReactFlow ajusta o enquadramento
}

const selecionar = (pagina, id) =>
  pagina.evaluate((id) => window.__espelho.canvas.getState().setSelectedId(id), id);

const PRINTS = {
  'captura-1-fluxo': async (p) => {
    await abrirPlano(p);
  },
  'captura-2-regra-atp': async (p) => {
    await abrirPlano(p);
    await selecionar(p, 'e-a1a2');
    await devagar(p, 400);
  },
  'captura-3-checklist': async (p) => {
    await abrirPlano(p);
    await p.getByRole('button', { name: 'Checklist', exact: true }).click();
    await devagar(p, 400);
  },
  'captura-4-painel': async (p) => {
    await abrirPlano(p);
    await p.getByRole('button', { name: 'Painel da unidade' }).click();
    await devagar(p, 400);
  },
  'captura-5-mapa': async (p) => {
    await abrirPlano(p);
    await p.getByRole('button', { name: 'Mapas descritivos' }).click();
    await devagar(p, 400);
  },
  'popup': async (p) => {
    await p.setViewportSize({ width: 380, height: 520 });
    await p.goto(`${base}/popup.html`);
    await devagar(p, 600);
  },
};

/** Cena curta de vídeo: entrar no modo local, abrir uma regra de ATP, ver o checklist. */
async function cenaCurta(p) {
  await p.goto(`${base}/editor.html?zerar=1&tema=claro`);
  await devagar(p, 1200);
  await p.getByText('Abrir modo local').click();
  await p.getByText('Vara Cível', { exact: false }).first().waitFor();
  await devagar(p, 1500);
  await selecionar(p, 'e-a1a2');
  await devagar(p, 2500);
  await selecionar(p, null);
  await p.getByRole('button', { name: 'Checklist', exact: true }).click();
  await devagar(p, 2500);
}

const somente = process.argv.slice(2).filter((a) => !a.startsWith('--'));
for (const [nome, cena] of Object.entries(PRINTS)) {
  if (somente.length && !somente.includes(nome)) continue;
  const { contexto, pagina } = await novaPagina();
  try {
    await cena(pagina);
    await pagina.screenshot({ path: join(saida, `${nome}.png`) });
    console.log('ok ', nome);
  } catch (e) {
    console.error('erro', nome, e.message);
  } finally {
    await contexto.close();
  }
}

if (comVideo) {
  const { contexto, pagina } = await novaPagina({ video: true });
  try {
    await cenaCurta(pagina);
  } finally {
    await contexto.close(); // o vídeo só é gravado no disco ao fechar
  }
  console.log('ok  vídeo:', await pagina.video().path());
}

await navegador.close();
servidor.close();
