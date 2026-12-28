import { useMemo } from 'react';
import type { CatalogoUnidade } from '@/domain';
import { reguaDeNomes, type MesmoLocalizador } from '@/infra/eproc/nomeLocalizador';
import { useUnidadeStore } from './storeUnidade';

/** Uma régua por catálogo: a lista da unidade só muda quando ela é sincronizada. */
const reguas = new WeakMap<CatalogoUnidade, MesmoLocalizador>();
const semCatalogo = reguaDeNomes([]);

/** Os localizadores que a regra escreve: origens, destinos e os dos filtros. */
function citadosNasRegras(catalogo: CatalogoUnidade): string[] {
  return (catalogo.regrasAtp ?? []).flatMap((r) => [...r.origens, ...r.destinos, ...(r.filtroContem ?? [])]);
}

/** A régua de "mesmo localizador" da unidade (decisoes.md#D-50). */
export function reguaDaUnidade(catalogo: CatalogoUnidade | null): MesmoLocalizador {
  if (!catalogo) return semCatalogo;
  let regua = reguas.get(catalogo);
  if (!regua) {
    regua = reguaDeNomes(
      catalogo.localizadores.map((l) => l.sigla),
      citadosNasRegras(catalogo),
    );
    reguas.set(catalogo, regua);
  }
  return regua;
}

export function useReguaDaUnidade(): MesmoLocalizador {
  const catalogo = useUnidadeStore((s) => s.catalogo);
  return useMemo(() => reguaDaUnidade(catalogo), [catalogo]);
}
