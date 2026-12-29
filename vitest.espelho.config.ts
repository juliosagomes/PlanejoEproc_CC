import { defineConfig } from 'vitest/config';
import base from './vitest.config';

/** Teste de fumaça do espelho (espelho/LEIA-ME.md); fora do `npm test` da extensão. */
export default defineConfig({
  ...base,
  define: { __VERSAO_ESPELHO__: JSON.stringify('teste') },
  test: { ...base.test, include: ['espelho/**/*.test.{ts,tsx}'] },
});
