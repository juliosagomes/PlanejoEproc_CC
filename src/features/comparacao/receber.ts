import { envioDeOrigem, type ComparacaoGuardada, type Plano, type PropostaGuardada } from '@/domain';
import { getAtivoId, listEnvios, listPlanos, loadPlano } from '@/infra/storage';
import { safeFileName } from '@/utils/download';
import { lerPlanosDoArquivo, parearPlanos } from './parear';

/* Da escolha dos arquivos até as propostas de cada plano (decisoes.md#D-60). */

export interface Recebido {
  planoId: string;
  hoje: Plano;
  propostas: PropostaGuardada[];
}

const PALAVRAS_DE_ARQUIVO = /(^|[\s_.-])(propostas?|sugest(ão|ões|ao|oes)|c[óo]pia|planejoeproc)(?=$|[\s_.-])/gi;

/** Quem propôs, pelo nome do arquivo: tira o nome do plano, a data e o "(1)" do navegador. */
export function autorDoArquivo(arquivo: string, planoNome: string): string {
  const doPlano = safeFileName(planoNome || 'plano', 'plano').toLowerCase();
  let nome = arquivo.replace(/\.json$/i, '');
  const i = nome.toLowerCase().indexOf(doPlano);
  if (i !== -1) nome = `${nome.slice(0, i)} ${nome.slice(i + doPlano.length)}`;
  return nome
    .replace(/\d{4}-\d{2}-\d{2}/g, ' ')
    .replace(/\(\d+\)/g, ' ')
    .replace(PALAVRAS_DE_ARQUIVO, '$1')
    .replace(/[\s_.-]+/g, ' ')
    .trim()
    .replace(/(^|\s)\p{Ll}/gu, (l) => l.toUpperCase());
}

const conteudo = ({ exportedAt: _, ...resto }: Plano) => JSON.stringify(resto);

/** O mesmo arquivo de novo não conta; outro de quem já propôs ganha um número. */
export function juntarPropostas(c: ComparacaoGuardada, novas: readonly PropostaGuardada[]): ComparacaoGuardada {
  const propostas = [...c.propostas];
  for (const p of novas) {
    if (propostas.some((x) => conteudo(x.plano) === conteudo(p.plano))) continue;
    const base = p.autor || `Proposta ${propostas.length + 1}`;
    let autor = base;
    for (let n = 2; propostas.some((x) => x.autor === autor); n++) autor = `${base} (${n})`;
    propostas.push({ ...p, autor });
  }
  return { ...c, propostas };
}

export async function lerPropostas(
  arquivos: readonly { name: string; text: () => Promise<string> }[],
): Promise<{ recebidos: Recebido[]; estranhos: string[]; semPar: string[] }> {
  const daqui = listPlanos().map((e) => ({ id: e.id, plano: loadPlano(e.id) }));
  const ativo = getAtivoId();
  const porPlano = new Map<string, Recebido>();
  const estranhos: string[] = [];
  const semPar: string[] = [];
  for (const f of arquivos) {
    const planos = lerPlanosDoArquivo(await f.text());
    if (!planos) {
      estranhos.push(f.name);
      continue;
    }
    const pares = parearPlanos(planos, daqui, ativo);
    if (pares.length === 0) semPar.push(f.name);
    for (const { planoId, hoje, proposta } of pares) {
      const r = porPlano.get(planoId) ?? { planoId, hoje, propostas: [] };
      const { exportedAt: _, ...plano } = proposta;
      const envio = envioDeOrigem(listEnvios(planoId), plano);
      r.propostas.push({
        id: crypto.randomUUID(),
        autor: autorDoArquivo(f.name, hoje.planoNome),
        plano,
        ...(envio ? { enviado: { em: envio.em, plano: envio.plano } } : {}),
      });
      porPlano.set(planoId, r);
    }
  }
  const recebidos = [...porPlano.values()].sort((a, b) => Number(b.planoId === ativo) - Number(a.planoId === ativo));
  return { recebidos, estranhos, semPar };
}

/** Pede os arquivos e avisa dos que não servem. Lista vazia quando não sobrou nenhum. */
export function escolherPropostas(): Promise<Recebido[]> {
  return new Promise((resolver) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'application/json,.json';
    input.multiple = true;
    input.oncancel = () => resolver([]);
    input.onchange = async () => {
      const { recebidos, estranhos, semPar } = await lerPropostas([...(input.files ?? [])]);
      const avisos = [
        estranhos.length > 0 && `Não é um plano do PlanejoEproc: ${estranhos.join(', ')}.`,
        semPar.length > 0 &&
          `Sem nada em comum com os planos daqui: ${semPar.join(', ')}.\n` +
            'A comparação serve para uma cópia salva de um plano seu que voltou com mudanças. ' +
            'Se for um plano novo, use "Abrir arquivo".',
      ].filter(Boolean);
      if (avisos.length > 0) window.alert(avisos.join('\n\n'));
      resolver(recebidos);
    };
    input.click();
  });
}
