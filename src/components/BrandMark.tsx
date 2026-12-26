import type { SVGProps } from 'react';

/**
 * A marca do app: o mesmo desenho do ícone da extensão.
 *
 * A geometria é portada de `scripts/gen-icons.mjs` — dois nós ligados por uma
 * aresta, no quadrado com gradiente diagonal. Antes daqui o cabeçalho e a tela
 * de entrada mostravam as letras "eP", que não batiam com o ícone que o usuário
 * vê na barra do Chrome nem com o da aba. Uma marca só, em todo lugar.
 *
 * As coordenadas vêm do espaço [-1, 1] do gerador, mapeado para o viewBox 24:
 * `x24 = 12 + 12·x`. Mudou o glifo lá? Refaça a conta aqui, ou as duas versões
 * divergem em silêncio. O viewBox 24 é o quadrado inteiro: desenhe o glifo do
 * tamanho da marca, não menor, senão o cabeçalho mostra outra proporção que a
 * do ícone da barra do Chrome. Identidade completa em `docs/marca/`.
 */
export function GlifoMarca(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden {...props}>
      <path
        d="M7.5 7.5 16.5 16.5"
        stroke="currentColor"
        strokeWidth="2.64"
        strokeLinecap="round"
      />
      <circle cx="7.5" cy="7.5" r="3.12" fill="currentColor" />
      <circle cx="16.5" cy="16.5" r="3.12" fill="currentColor" />
    </svg>
  );
}

interface BrandMarkProps {
  /** Lado do quadrado, em px. 26 no cabeçalho, 30 na tela de entrada. */
  tamanho?: number;
}

export function BrandMark({ tamanho = 26 }: BrandMarkProps) {
  return (
    <span className="brand-mark" style={{ width: tamanho, height: tamanho }}>
      <GlifoMarca width={tamanho} height={tamanho} />
    </span>
  );
}
