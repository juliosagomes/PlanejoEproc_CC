import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath, URL } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const raiz = (rel: string) => fileURLToPath(new URL(rel, import.meta.url));
const versao = (JSON.parse(readFileSync(raiz('./package.json'), 'utf8')) as { version: string }).version;

/**
 * Capturas da loja (ESPELHO_LOJA=1): troca o nome e o e-mail do rodapé da barra
 * lateral por marcadores e, se existir `espelho/marca-loja/BrandMark.tsx`, usa
 * essa marca no lugar de `src/components/BrandMark.tsx`. Só no build do espelho;
 * o código da extensão não muda.
 */
const LOJA = process.env.ESPELHO_LOJA === '1';
const NOME = process.env.ESPELHO_NOME ?? '[nome do autor]';
const EMAIL = process.env.ESPELHO_EMAIL ?? '[e-mail de contato]';
const marcaLoja = raiz('./espelho/marca-loja/BrandMark.tsx');
const marcadoresLoja = {
  name: 'marcadores-loja',
  enforce: 'pre' as const,
  transform(code: string, id: string) {
    if (!LOJA || !id.endsWith('Sidebar.tsx')) return null;
    return code.replace('Júlio Henrique de Sá Gomes', NOME).replace('julio.sa@tjmg.jus.br', EMAIL);
  },
};
const aliasLoja =
  LOJA && existsSync(marcaLoja) ? [{ find: '@/components/BrandMark', replacement: marcaLoja }] : [];

/**
 * Espelho da extensão (espelho/LEIA-ME.md): editor e popup como páginas comuns,
 * com `chrome.*` falso e o plano de demonstração. Não é alvo de distribuição
 * (decisoes.md#D-15 continua valendo): serve para capturas e vídeos.
 *
 *   npm run espelho        → servidor de dev em http://localhost:5174/
 *   npm run build:espelho  → dist-espelho/, estático, abre de qualquer servidor
 *
 * Separado do `vite.config.ts` de propósito: o build da extensão não muda.
 */
export default defineConfig({
  root: raiz('./espelho'),
  plugins: [marcadoresLoja, react()],
  resolve: { alias: [...aliasLoja, { find: '@', replacement: raiz('./src') }] },
  define: { __VERSAO_ESPELHO__: JSON.stringify(versao) },
  base: './',
  publicDir: false,
  server: { port: 5174, fs: { allow: [raiz('.')] } },
  build: {
    outDir: raiz('./dist-espelho'),
    emptyOutDir: true,
    rollupOptions: {
      input: {
        index: raiz('./espelho/index.html'),
        editor: raiz('./espelho/editor.html'),
        popup: raiz('./espelho/popup.html'),
      },
    },
    chunkSizeWarningLimit: 3000,
  },
});
