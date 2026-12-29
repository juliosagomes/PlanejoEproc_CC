import type { ColetaRegrasAtp, ColetaUnidade, ProgressoRegrasAtp } from '@/infra/eproc/tipos';
import { ehExtensao } from '@/infra/plataforma';
import { coletarUnidadeNaAba } from './coletor/eproc';
import { coletarRegrasAtpNaAba, lerProgressoRegrasAtpNaAba } from './coletor/regrasAtp';
import { PADROES_EPROC, VARIANTES_EPROC } from './eprocUrls';

/**
 * Ponte entre o editor e a aba do Eproc.
 *
 * Concentra o `chrome.*` desta feature (a fronteira do CLAUDE.md), e é chamada
 * pela store da feature — que não conhece `chrome` nenhum.
 *
 * **Por que a própria página injeta, e não o service worker.** Páginas de
 * extensão têm acesso à API `chrome.scripting` direto, então tirar o worker do
 * caminho mantém a invariante do D-13: uma única thread mexendo no storage.
 * O worker existe para trabalho de fundo por alarme; aqui o gatilho é um clique.
 */
export class SemAbaDoEprocError extends Error {
  constructor() {
    super(
      'Não achei nenhuma aba do Eproc aberta. Abra o Eproc, faça login, e clique de novo.',
    );
    this.name = 'SemAbaDoEprocError';
  }
}

/**
 * Acha uma aba do Eproc e coleta nela.
 *
 * Deliberadamente **não navega por conta própria**: abrir o Eproc numa aba nova
 * pode cair na tela de login e, pior, mexer na navegação do usuário sem ele ter
 * pedido. Se não há aba, o erro diz o que fazer.
 *
 * `allFrames: true` porque o Eproc usa frames e o menu nem sempre está no
 * principal; fica o primeiro resultado que trouxe alguma fonte.
 */
export async function coletarDaUnidade(tabEscolhida?: number): Promise<ColetaUnidade> {
  const tabId = tabEscolhida ?? (await abaDoEproc());

  const resultados = await chrome.scripting.executeScript({
    target: { tabId, allFrames: true },
    // MAIN, não o mundo isolado padrão. As telas de Modelos e Textos Padrão só
    // paginam chamando `infraAcaoPaginar`, que é uma função **da página** — e o
    // mundo isolado, por construção, não enxerga variáveis JS da página. No
    // isolado o laço aborta na primeira volta e a coleta traz só a primeira
    // página, sem erro nenhum (foi o sintoma: 25 de 180 modelos).
    //
    // O coletor não usa `chrome.*` — se um dia usar, isto deixa de funcionar.
    world: 'MAIN',
    func: coletarUnidadeNaAba,
  });

  const coletas = resultados
    .map((r) => r.result as ColetaUnidade | undefined)
    .filter((c): c is ColetaUnidade => !!c);

  const boa = coletas.find((c) => !c.erro && Object.keys(c.fontes).length > 0);
  const primeira = boa ?? coletas[0];
  if (!primeira) {
    throw new Error(
      'A aba do Eproc não respondeu à coleta. Recarregue a página do Eproc e tente de novo.',
    );
  }
  return primeira;
}

async function abaDoEproc(): Promise<number> {
  // No `npm run dev` o app roda como página comum, sem `chrome.*`. Sem esta
  // guarda o sintoma seria um "chrome is not defined" no lugar de uma
  // explicação — e a coleta é justamente o recurso que só a extensão tem.
  if (!ehExtensao() || typeof chrome?.scripting?.executeScript !== 'function') {
    throw new Error(
      'A sincronização com a unidade só funciona na extensão instalada no Chrome, ' +
        'porque depende da sua sessão do Eproc na aba.',
    );
  }

  // Funciona sem a permissão `tabs`: o filtro por endereço vale para as abas
  // cobertas pelos `host_permissions`, que são exatamente estas (D-48, revisão).
  //
  // Mas, sem `tabs`, o Chrome **ignora** o filtro `url` nas páginas para as
  // quais o usuário tirou o acesso ("Acesso ao site: ao clicar", ou bloqueio
  // da TI por política). Aí a consulta devolve abas de qualquer site, e a
  // primeira delas levaria a um "Cannot access contents of…" cru na injeção.
  // `Tab.url` só vem preenchido onde há acesso, então exigir o endereço, e
  // conferir de novo o padrão, separa a aba do Eproc de verdade das demais.
  const abas = await chrome.tabs.query({ url: PADROES_EPROC });
  const aba = abas.find((t) => typeof t.id === 'number' && ehEnderecoDoEproc(t.url));
  if (aba && typeof aba.id === 'number') return aba.id;

  if (!(await temAcessoAoEproc())) throw new SemAcessoAoEprocError();
  throw new SemAbaDoEprocError();
}

export class SemAcessoAoEprocError extends Error {
  constructor() {
    super(
      'O Chrome não deu à extensão acesso ao Eproc. Em chrome://extensions, abra ' +
        'Detalhes do PlanejoEproc e, em "Acesso ao site", escolha "Em sites ' +
        'específicos" ou "Em todos os sites" com o endereço do Eproc. Depois clique de novo.',
    );
    this.name = 'SemAcessoAoEprocError';
  }
}

/** Mesmo teste do `host_permissions` (`https://*.jus.br/<variante>/*`). */
export function ehEnderecoDoEproc(endereco: string | undefined): boolean {
  if (!endereco) return false;
  let url: URL;
  try {
    url = new URL(endereco);
  } catch {
    return false;
  }
  if (url.protocol !== 'https:') return false;
  if (url.hostname !== 'jus.br' && !url.hostname.endsWith('.jus.br')) return false;
  const primeiro = url.pathname.split('/')[1] ?? '';
  return (VARIANTES_EPROC as readonly string[]).includes(primeiro);
}

/**
 * `permissions.contains` não pede nada ao usuário; só diz se o acesso está de
 * pé. Na dúvida (API ausente ou erro), responde que sim, para cair na
 * mensagem de sempre, que manda abrir o Eproc.
 */
async function temAcessoAoEproc(): Promise<boolean> {
  if (typeof chrome?.permissions?.contains !== 'function') return true;
  try {
    return await chrome.permissions.contains({ origins: PADROES_EPROC });
  } catch {
    return true;
  }
}

/**
 * Coleta as regras de ATP (decisoes.md#D-46): a listagem sempre, e o
 * formulário das regras pedidas. Com `'todas'` leva minutos; enquanto corre,
 * `aoProgredir` recebe "N de M", lido da própria aba a cada 2 s.
 *
 * Só o frame principal: a listagem e os formulários são buscados por `fetch`,
 * e rodar em todos os frames repetiria tudo.
 *
 * `tabEscolhida` fixa a aba: depois de criar na unidade (D-49), a releitura vai
 * à mesma aba onde se gravou, e não à primeira que o Chrome listar.
 */
export async function coletarRegrasAtp(
  numeros: number[] | 'todas',
  aoProgredir?: (p: ProgressoRegrasAtp) => void,
  tabEscolhida?: number,
): Promise<ColetaRegrasAtp> {
  const tabId = tabEscolhida ?? (await abaDoEproc());
  const relogio = aoProgredir
    ? setInterval(() => {
        void chrome.scripting
          .executeScript({ target: { tabId }, world: 'MAIN', func: lerProgressoRegrasAtpNaAba })
          .then(([r]) => {
            const p = r?.result as ProgressoRegrasAtp | null | undefined;
            if (p) aoProgredir(p);
          })
          .catch(() => undefined);
      }, 2000)
    : undefined;
  try {
    const [r] = await chrome.scripting.executeScript({
      target: { tabId },
      world: 'MAIN',
      func: coletarRegrasAtpNaAba,
      args: [numeros],
    });
    const coleta = r?.result as ColetaRegrasAtp | undefined;
    if (!coleta) {
      throw new Error(
        'A aba do Eproc não respondeu à coleta das regras. Recarregue a página do Eproc e tente de novo.',
      );
    }
    return coleta;
  } finally {
    if (relogio) clearInterval(relogio);
  }
}
