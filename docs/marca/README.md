# Marca do PlanejoEproc (identidade v1)

Símbolo: quadrado com cantos de 12% do lado, gradiente a 135° de
`oklch(0.65 0.13 245)` (#3f96d9) para `oklch(0.55 0.15 265)` (#466cc8), com dois
nós brancos ligados por uma aresta. No espaço [-1, 1] do `scripts/gen-icons.mjs`:
nós de raio 0,26 centrados em ±0,375 e aresta de 0,22.

O mesmo desenho mora em três lugares, que precisam andar juntos:

- `scripts/gen-icons.mjs` (PNGs da extensão, `npm run icons`);
- `src/components/BrandMark.tsx` (`GlifoMarca`, viewBox 24 = quadrado inteiro);
- `.brand-mark` em `src/index.css` (gradiente e canto de 12%).

Os SVGs desta pasta são as versões para material de divulgação: `simbolo`,
`horizontal`, `horizontal-fundo-escuro`, `empilhada`, as monocromáticas (glifo
vazado) e `glifo-solto` (`currentColor`). O texto do logotipo está em contorno
(Inter SemiBold). Não use seta, letras "eP" nem azul chapado no lugar do símbolo.
