import { ehAtalho } from './atalhos';

type NoDoPlano = Parameters<typeof ehAtalho>[0] & { data: { sistema?: boolean } };

/**
 * O nó é um localizador que **alguém precisa cadastrar no Eproc**.
 *
 * Localizador de sistema fica de fora: é padrão do Eproc e nunca é tarefa
 * (decisoes.md#D-23). Atalho também: representa outro localizador, que já está
 * na lista (D-30). É a regra do checklist e a de "criar na unidade" (D-49) — num
 * lugar só, para os dois não discordarem do que "falta criar".
 */
export function ehLocalizadorACriar(n: NoDoPlano): boolean {
  return !n.data.sistema && !ehAtalho(n);
}
