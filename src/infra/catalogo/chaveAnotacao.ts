import type { TipoRecurso } from '@/domain';
import { chaveExata, semDecoracao } from '@/infra/eproc/nomeLocalizador';

/** O que separa a chave exata da antiga, que nunca começa por pontuação. */
const PREFIXO_EXATO = 'Localizador|=';

/**
 * Chave de uma anotação: tipo do recurso + nome.
 *
 * Para **localizador**, o nome entra inteiro (`chaveExata`). A chave antiga era
 * sem emoji nem pontuação, e o que se escrevia em "TRIAGEM" aparecia também em
 * "🔔 TRIAGEM 🔔", que é outro localizador. Casar `📝 Minutar` com `Minutar`
 * continua valendo, mas na busca (`buscarAnotacao`), que sabe quais nomes a
 * unidade tem (decisoes.md#D-50).
 *
 * Para os outros três, `semDecoracao` seria agressiva demais — nomes de modelo
 * e texto padrão se distinguem por pontuação e acento com frequência ("Despacho
 * - citação" × "Despacho citação"). Basta normalizar caixa e espaço em branco.
 */
export function chaveAnotacao(tipo: TipoRecurso, nome: string): string {
  if (tipo === 'Localizador') return `${PREFIXO_EXATO}${chaveExata(nome)}`;
  return `${tipo}|${nome.replace(/\s+/g, ' ').trim().toLocaleUpperCase('pt-BR')}`;
}

/** A chave que as versões até a 0.16 gravavam para localizador. Só leitura. */
export function chaveAnotacaoAntiga(nome: string): string {
  return `Localizador|${semDecoracao(nome)}`;
}

/** O nome guardado numa chave exata de localizador; `null` para as outras chaves. */
export function nomeDaChave(chave: string): string | null {
  return chave.startsWith(PREFIXO_EXATO) ? chave.slice(PREFIXO_EXATO.length) : null;
}
