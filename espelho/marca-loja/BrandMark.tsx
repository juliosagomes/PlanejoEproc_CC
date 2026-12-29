import type { SVGProps } from 'react';

/**
 * Marca v1 da identidade (planejo/identidade, 26/12/2026), só para as capturas
 * da loja (ESPELHO_LOJA=1, ver vite.espelho.config.ts). Substitui
 * `src/components/BrandMark.tsx` no build do espelho; a extensão não muda.
 *
 * Símbolo v1: canto de 12% do lado, gradiente 135° de #3f96d9 para #466cc8,
 * nós de raio 13% com centros a 31,25% e 68,75%, aresta de 11%. O glifo ocupa
 * o quadrado inteiro (as margens já estão nas coordenadas), como no ícone.
 */
if (typeof document !== 'undefined' && !document.getElementById('marca-loja-v1')) {
  const estilo = document.createElement('style');
  estilo.id = 'marca-loja-v1';
  estilo.textContent =
    '.brand-mark{border-radius:12%!important;background:linear-gradient(135deg,#3f96d9,#466cc8)!important;color:#fff!important}' +
    '.brand-mark>svg{width:100%!important;height:100%!important}';
  document.head.appendChild(estilo);
}

export function GlifoMarca(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden {...props}>
      <path d="M7.5 7.5 16.5 16.5" stroke="currentColor" strokeWidth="2.64" strokeLinecap="round" />
      <circle cx="7.5" cy="7.5" r="3.12" fill="currentColor" />
      <circle cx="16.5" cy="16.5" r="3.12" fill="currentColor" />
    </svg>
  );
}

interface BrandMarkProps {
  tamanho?: number;
}

export function BrandMark({ tamanho = 26 }: BrandMarkProps) {
  return (
    <span className="brand-mark" style={{ width: tamanho, height: tamanho }}>
      <GlifoMarca width={tamanho} height={tamanho} />
    </span>
  );
}
