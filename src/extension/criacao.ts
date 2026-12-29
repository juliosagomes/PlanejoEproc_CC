import { HOSTS_COM_ESCRITA } from '@/infra/eproc/escrita';
import {
  lerProgressoCriacao,
  lerRetornoCriacao,
  type ArgsCriacao,
  type ProgressoCriacao,
  type RetornoCriacao,
} from '@/infra/eproc/tiposCriacao';
import { ehExtensao } from '@/infra/plataforma';
import {
  cancelarCriacaoNaAba,
  criarLocalizadoresNaAba,
  lerProgressoCriacaoNaAba,
} from './coletor/criarLocalizadores';
import { PADROES_EPROC } from './eprocUrls';
import { SemAbaDoEprocError } from './unidade';

/**
 * Ponte entre o editor e a aba do Eproc para **criar na unidade** (D-49).
 *
 * Fica fora de `unidade.ts` de propósito: quem importa este módulo é só o ramo
 * ligado por `ESCRITA_DISPONIVEL`, e o bundle da loja não deve carregar nada
 * que grave no Eproc, nem em código morto.
 *
 * Diferenças para a ponte de leitura, todas por segurança:
 *  - só o **frame principal** (`allFrames` repetiria a escrita por frame);
 *  - só abas de hosts em que a escrita foi levantada (`HOSTS_COM_ESCRITA`);
 *  - a aba é escolhida **uma vez** e devolvida, para o ensaio, a gravação e a
 *    releitura irem à mesma.
 */

export interface AbaDeEscrita {
  tabId: number;
  host: string;
}

function hostDaAba(url: string | undefined): string | null {
  try {
    return url ? new URL(url).host : null;
  } catch {
    return null;
  }
}

/**
 * Escolhe a aba do Eproc onde se pode criar. Várias abas do mesmo login dividem
 * a sessão (e portanto a unidade), então qualquer uma serve; prefere a que a
 * pessoa está olhando.
 */
export async function escolherAbaDeEscrita(): Promise<AbaDeEscrita> {
  if (!ehExtensao() || typeof chrome?.scripting?.executeScript !== 'function') {
    throw new Error('Criar na unidade só funciona na extensão instalada no Chrome, na sua sessão do Eproc.');
  }
  const abas = await chrome.tabs.query({ url: PADROES_EPROC });
  const candidatas = abas.filter((t) => typeof t.id === 'number');
  if (candidatas.length === 0) throw new SemAbaDoEprocError();

  const liberadas = candidatas.filter((t) => {
    const host = hostDaAba(t.url);
    return host !== null && HOSTS_COM_ESCRITA.includes(host);
  });
  const aba = liberadas.find((t) => t.active) ?? liberadas[0];
  if (!aba || typeof aba.id !== 'number') {
    throw new Error(
      `Criar na unidade só foi liberado para ${HOSTS_COM_ESCRITA.join(', ')}. ` +
        'Abra o Eproc desse endereço, faça login e tente de novo.',
    );
  }
  return { tabId: aba.id, host: hostDaAba(aba.url) as string };
}

/**
 * Roda o coletor escritor na aba. `ensaio` só lê; `gravar` envia. Enquanto
 * corre, `aoProgredir` recebe "N de M", lido da própria aba a cada 2 s.
 */
export async function executarCriacao(
  aba: AbaDeEscrita,
  args: Omit<ArgsCriacao, 'hostEsperado'>,
  aoProgredir?: (p: ProgressoCriacao) => void,
): Promise<RetornoCriacao> {
  const relogio = aoProgredir
    ? setInterval(() => {
        void chrome.scripting
          .executeScript({ target: { tabId: aba.tabId }, world: 'MAIN', func: lerProgressoCriacaoNaAba })
          .then(([r]) => {
            const p = lerProgressoCriacao(r?.result);
            if (p) aoProgredir(p);
          })
          .catch(() => undefined);
      }, 2000)
    : undefined;
  try {
    const [r] = await chrome.scripting.executeScript({
      target: { tabId: aba.tabId },
      world: 'MAIN',
      func: criarLocalizadoresNaAba,
      args: [{ ...args, hostEsperado: aba.host }],
    });
    const retorno = lerRetornoCriacao(r?.result);
    if (!retorno) {
      throw new Error(
        'A aba do Eproc não respondeu como esperado. Se você a recarregou ou fechou, ' +
          'confira a unidade antes de tentar de novo.',
      );
    }
    return retorno;
  } finally {
    if (relogio) clearInterval(relogio);
  }
}

/** Pede à aba que pare antes do próximo item. O que já foi enviado não se desfaz. */
export async function cancelarCriacao(aba: AbaDeEscrita): Promise<void> {
  await chrome.scripting.executeScript({
    target: { tabId: aba.tabId },
    world: 'MAIN',
    func: cancelarCriacaoNaAba,
  });
}
