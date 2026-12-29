import { parentesco, type Plano } from '@/domain';
import { PlanoBundleSchema, PlanoSchema } from '@/infra/storage';

/** Planos de um arquivo, avulso ou pacote. `null` se não é do PlanejoEproc. */
export function lerPlanosDoArquivo(texto: string): Plano[] | null {
  let json: unknown;
  try {
    json = JSON.parse(texto);
  } catch {
    return null;
  }
  const pacote = PlanoBundleSchema.safeParse(json);
  if (pacote.success) return pacote.data.plans;
  const avulso = PlanoSchema.safeParse(json);
  return avulso.success ? [avulso.data] : null;
}

export interface Par {
  proposta: Plano;
  planoId: string;
  hoje: Plano;
}

/**
 * Liga cada plano do arquivo ao daqui de que ele saiu, pelo desenho em comum.
 * Empate acontece com plano duplicado, que nasce com os mesmos ids: vale o que
 * está aberto e, depois, o de mesmo nome. O par do plano aberto vem primeiro.
 */
export function parearPlanos(
  doArquivo: readonly Plano[],
  daqui: readonly { id: string; plano: Plano }[],
  ativoId: string | null,
): Par[] {
  const pares = doArquivo.flatMap((proposta): Par[] => {
    const nome = proposta.planoNome.trim();
    const melhor = daqui
      .map((d) => ({ ...d, grau: parentesco(d.plano, proposta) }))
      .filter((d) => d.grau > 0)
      .sort(
        (a, b) =>
          b.grau - a.grau ||
          Number(b.id === ativoId) - Number(a.id === ativoId) ||
          Number(b.plano.planoNome.trim() === nome) - Number(a.plano.planoNome.trim() === nome),
      )[0];
    return melhor ? [{ proposta, planoId: melhor.id, hoje: melhor.plano }] : [];
  });
  return pares.sort((a, b) => Number(b.planoId === ativoId) - Number(a.planoId === ativoId));
}
