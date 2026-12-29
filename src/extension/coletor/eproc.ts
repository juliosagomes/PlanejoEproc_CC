import type { ColetaUnidade, FonteBruta } from '@/infra/eproc/tipos';

/* ============================================================================
 * COLETOR — roda DENTRO da aba do Eproc, injetado por
 * `chrome.scripting.executeScript({ func: coletarUnidadeNaAba })`.
 *
 * ┌─────────────────────────────────────────────────────────────────────────┐
 * │ REGRA INEGOCIÁVEL: tudo vive DENTRO da função.                          │
 * │                                                                         │
 * │ O `executeScript` serializa a função com `Function.prototype.toString()` │
 * │ e a re-avalia na outra página. Nada do escopo de módulo existe lá:       │
 * │ qualquer helper no topo do arquivo, constante importada ou variável      │
 * │ externa vira `ReferenceError` **na aba do Eproc**, onde você não está    │
 * │ olhando. Só `import type` é permitido — a compilação o apaga.           │
 * │                                                                         │
 * │ Por `func` e não `files`: o Rollup emite ESM, e `files` exige script     │
 * │ clássico. Com `func` o formato do bundle deixa de importar.             │
 * └─────────────────────────────────────────────────────────────────────────┘
 *
 * O que ele faz, e por que só isso: rede com o cookie da sessão e leitura do
 * DOM — as duas coisas que exigem estar dentro da página. Recorta os fragmentos
 * HTML e devolve. Parsear é trabalho do lado da página, onde há testes.
 * ========================================================================== */

export async function coletarUnidadeNaAba(): Promise<ColetaUnidade> {
  const MAX_PAGINAS = 40;
  const PAUSA_MS = 120;
  const TIMEOUT_FRAME_MS = 30000;

  /**
   * Uma requisição por tipo de preferência. O tipo não vem na resposta — só
   * existe na pergunta —, então viaja em `rotulos`, paralelo aos fragmentos.
   * Os rótulos são os do glossário (`PREF_TIPOS` do domínio).
   */
  const TIPOS_PREFERENCIA: ReadonlyArray<readonly [string, string]> = [
    ['minuta_cadastrar', 'Minuta'],
    ['processo_movimento_consultar', 'Movimentação'],
    ['processo_intimacao_bloco', 'Intimação'], // a tela diz "em bloco"; o tipo é Intimação
  ];

  const host = location.host;
  const fontes: ColetaUnidade['fontes'] = {};

  const dormir = (ms: number) => new Promise((r) => setTimeout(r, ms));

  /** O Eproc serve ISO-8859-1 sem declarar; `res.text()` corrompe acento. */
  const lerHtml = async (res: Response): Promise<string> =>
    new TextDecoder('iso-8859-1').decode(await res.arrayBuffer());

  const parseDoc = (html: string): Document =>
    new DOMParser().parseFromString(html, 'text/html');

  /**
   * Base da instalação: `/eproc/`, `/eproc1g/`, `/eprocV2_prod_1grau/`… O
   * primeiro segmento do caminho é o discriminador entre as variantes.
   */
  const base = `${location.origin}/${location.pathname.split('/')[1] ?? 'eproc'}/`;

  /**
   * Nunca montar URL de ação: o `hash` das telas é de uso único e não há como
   * inventá-lo. Só seguir `<a href>` do menu, procurando também em parent/top
   * porque o Eproc usa frames.
   */
  const acharLink = (doc: Document, teste: (a: HTMLAnchorElement) => boolean) => {
    const docs: Document[] = [doc];
    for (const janela of [window.parent, window.top]) {
      try {
        if (janela && janela.document && !docs.includes(janela.document)) {
          docs.push(janela.document);
        }
      } catch {
        // frame de outra origem — ignorar
      }
    }
    for (const d of docs) {
      for (const a of Array.from(d.querySelectorAll('a[href]'))) {
        const anchor = a as HTMLAnchorElement;
        if (teste(anchor)) return anchor;
      }
    }
    return null;
  };

  const temMenu = (doc: Document): boolean =>
    !!acharLink(doc, (a) =>
      /[?&]acao=localizador_orgao_listar/.test(a.getAttribute('href') ?? ''),
    );

  /**
   * Documento com o menu completo. Se a aba estiver numa tela sem menu (ou numa
   * tela de erro), a raiz da instalação redireciona para o painel com `hash`
   * novo — é o único ponto de entrada estável que existe.
   */
  let docMenu: Document = document;
  if (!temMenu(docMenu)) {
    const res = await fetch(base, { credentials: 'same-origin' });
    docMenu = parseDoc(await lerHtml(res));
    if (!temMenu(docMenu)) {
      return {
        host,
        escopo: null,
        fontes,
        erro:
          'Não encontrei o menu do Eproc nesta aba. Confirme que você está logado ' +
          'e que a sessão não expirou, depois tente de novo.',
      };
    }
  }

  /* --- escopo: quem é o usuário e em qual unidade está --------------------- */

  const lerEscopo = (): ColetaUnidade['escopo'] => {
    for (const d of [document, docMenu]) {
      const sel = d.querySelector('#selInfraUnidades') as HTMLSelectElement | null;
      const perfil = d.querySelector('#nav-profile');
      if (!sel) continue;
      const opcoes = Array.from(sel.querySelectorAll('option'));
      const opcao =
        (sel.selectedIndex >= 0 ? opcoes[sel.selectedIndex] : null) ??
        opcoes.find((o) => o.hasAttribute('selected')) ??
        null;
      if (!opcao) continue;
      return {
        perfilTexto: perfil?.textContent ?? null,
        unidadeTexto: opcao.textContent,
        unidadeTitle: opcao.getAttribute('title'),
      };
    }
    return null;
  };

  /* --- coleta de uma grade paginada --------------------------------------- */

  const recortarTabela = (doc: Document): string | null => {
    const t = doc.querySelector('table.infraTable');
    return t ? t.outerHTML : null;
  };

  /** Linhas de dado: filhas diretas do tbody, fora as tabelas aninhadas. */
  const contarLinhas = (doc: Document): number => {
    const t = doc.querySelector('table.infraTable') as HTMLTableElement | null;
    if (!t) return 0;
    const corpo: Element = t.tBodies[0] ?? t;
    const trs = Array.from(corpo.children).filter((el) => el.tagName === 'TR');
    return Math.max(0, trs.length - 1);
  };

  /** O form de paginação não tem nome; acha-se pelos campos que ele carrega. */
  const formDePaginacao = (doc: Document): HTMLFormElement | null => {
    const campo = doc.querySelector(
      '[name="hdnInfraPaginaAtual"], #hdnInfraPaginaAtual',
    ) as HTMLInputElement | null;
    return campo?.form ?? null;
  };

  const coletarGrade = async (link: HTMLAnchorElement): Promise<FonteBruta> => {
    const primeira = await fetch(link.href, { credentials: 'same-origin' });
    if (!primeira.ok) {
      return { status: 'falhou', fragmentos: [], motivo: `HTTP ${primeira.status}` };
    }
    let html = await lerHtml(primeira);
    let doc = parseDoc(html);

    const fragmento = recortarTabela(doc);
    if (!fragmento) {
      return {
        status: 'semPermissao',
        fragmentos: [],
        motivo:
          'A tela abriu sem a grade esperada — provável desvio por falta de ' +
          'permissão do perfil, ou hash já usado.',
      };
    }

    const fragmentos = [fragmento];
    // Sobre o texto do documento, não sobre o HTML cru: no cru o casamento pega
    // a primeira ocorrência em qualquer lugar — comentário, atributo, script.
    const m = (doc.body?.textContent ?? '').match(/([\d.]+)\s*registros?/i);
    const total = m?.[1] ? Number(m[1].replace(/\./g, '')) : undefined;
    const totalAnunciado = Number.isFinite(total) ? total : undefined;

    let colhidos = contarLinhas(doc);
    let pagina = 1;

    while (
      totalAnunciado !== undefined &&
      colhidos < totalAnunciado &&
      pagina < MAX_PAGINAS
    ) {
      const form = formDePaginacao(doc);
      const action = form?.getAttribute('action');
      if (!form || !action) break;

      const corpo = new URLSearchParams();
      for (const el of Array.from(
        form.querySelectorAll('input,select,textarea'),
      ) as (HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement)[]) {
        if (!el.name) continue;
        if (el instanceof HTMLInputElement && (el.type === 'checkbox' || el.type === 'radio')) {
          if (el.checked) corpo.append(el.name, el.value);
          continue;
        }
        corpo.append(el.name, el.value);
      }
      corpo.set('hdnInfraPaginaAtual', String(pagina));

      await dormir(PAUSA_MS);
      const res = await fetch(new URL(action, base).toString(), {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8' },
        body: corpo.toString(),
      });
      if (!res.ok) break;

      html = await lerHtml(res);
      doc = parseDoc(html);
      const proximo = recortarTabela(doc);
      const linhas = contarLinhas(doc);
      // Página vazia ou repetida: a paginação não avançou e insistir viraria
      // laço infinito contra o servidor do tribunal.
      if (!proximo || linhas === 0 || fragmentos.includes(proximo)) break;

      fragmentos.push(proximo);
      colhidos += linhas;
      pagina += 1;
    }

    // Saiu do laço antes do total anunciado: avisa, para o app não trocar o
    // catálogo completo por um pedaço sem dizer nada.
    const parou = totalAnunciado !== undefined && colhidos < totalAnunciado;
    return {
      status: 'ok',
      fragmentos,
      ...(totalAnunciado !== undefined ? { totalAnunciado } : {}),
      ...(parou
        ? {
            incompleta: true,
            motivo: `Vieram ${colhidos} de ${totalAnunciado} registros: a leitura parou no meio.`,
          }
        : {}),
    };
  };

  /**
   * Coleta de grade cujo paginador é JavaScript.
   *
   * Nas telas de Modelos Padrão e Textos Padrão **todos** os controles de página
   * são `javascript:infraAcaoPaginar('+',0,'Infra',null)`: não há URL para
   * seguir, o POST do form de filtro devolve página sem grade, e trocar a
   * quantidade por página não dispara requisição nenhuma (verificado com o
   * monitor de rede). A única forma de paginar é deixar o JS da página rodar —
   * daí o iframe. É o mesmo mecanismo do Epryx, e aqui ele é necessário mesmo.
   *
   * O `localizador_orgao_listar` NÃO passa por aqui: nele o POST do form pagina
   * de verdade, e fetch é mais barato e menos frágil.
   */
  async function coletarGradePorIframe(link: HTMLAnchorElement): Promise<FonteBruta> {
    const frame = document.createElement('iframe');
    frame.style.cssText =
      'position:absolute;width:1px;height:1px;left:-9999px;top:-9999px;border:0;';

    const esperarCarga = (): Promise<void> =>
      new Promise((resolve, reject) => {
        const relogio = setTimeout(() => {
          frame.removeEventListener('load', ok);
          reject(new Error('A tela do Eproc não terminou de carregar a tempo.'));
        }, TIMEOUT_FRAME_MS);
        const ok = () => {
          clearTimeout(relogio);
          resolve();
        };
        frame.addEventListener('load', ok, { once: true });
      });

    const tabela = (): string | null => {
      const t = frame.contentDocument?.querySelector('table.infraTable');
      return t ? t.outerHTML : null;
    };
    const linhas = (): number => {
      const t = frame.contentDocument?.querySelector('table.infraTable');
      if (!t) return 0;
      const corpo: Element = (t as HTMLTableElement).tBodies[0] ?? t;
      return Math.max(
        0,
        Array.from(corpo.children).filter((el) => el.tagName === 'TR').length - 1,
      );
    };

    document.body.appendChild(frame);
    try {
      const carga = esperarCarga();
      frame.src = link.href;
      await carga;

      const primeiro = tabela();
      if (!primeiro) {
        return {
          status: 'semPermissao',
          fragmentos: [],
          motivo:
            'A tela abriu sem a grade esperada — provável desvio por falta de ' +
            'permissão do perfil.',
        };
      }

      const texto = frame.contentDocument?.body?.textContent ?? '';
      const m = texto.match(/([\d.]+)\s*registros?/i);
      const bruto = m?.[1] ? Number(m[1].replace(/\./g, '')) : NaN;
      const totalAnunciado = Number.isFinite(bruto) ? bruto : undefined;

      const fragmentos = [primeiro];
      let colhidos = linhas();
      let pagina = 1;
      let incompleto: string | undefined;

      while (
        totalAnunciado !== undefined &&
        colhidos < totalAnunciado &&
        pagina < MAX_PAGINAS
      ) {
        // A cada navegação o documento anterior morre: reler do frame, nunca
        // guardar referência de uma volta para a seguinte.
        const janela = frame.contentWindow as (Window & {
          infraAcaoPaginar?: (t: string, p: number, s: string, c: unknown) => void;
        }) | null;
        if (typeof janela?.infraAcaoPaginar !== 'function') {
          // Sintoma clássico de estar rodando no mundo isolado, que não vê
          // funções da página. Dizer isso é melhor que devolver a primeira
          // página como se fosse o total.
          incompleto =
            'Não alcancei o paginador da tela; vieram só os ' +
            `${colhidos} primeiros de ${totalAnunciado}.`;
          break;
        }

        await dormir(PAUSA_MS);
        const carga2 = esperarCarga();
        janela.infraAcaoPaginar('+', 0, 'Infra', null);
        await carga2;

        const proximo = tabela();
        const n = linhas();
        // Página vazia ou repetida significa que a paginação não avançou;
        // insistir viraria laço contra o servidor do tribunal.
        if (!proximo || n === 0 || fragmentos.includes(proximo)) {
          incompleto =
            `A paginação não avançou depois de ${colhidos} de ${totalAnunciado}.`;
          break;
        }

        fragmentos.push(proximo);
        colhidos += n;
        pagina += 1;
      }

      return {
        status: 'ok',
        fragmentos,
        ...(totalAnunciado !== undefined ? { totalAnunciado } : {}),
        ...(incompleto ? { motivo: incompleto } : {}),
      };
    } finally {
      // Essencial, não higiene: deixar o frame terminando de renderizar rouba
      // recursos da aba que o usuário está usando.
      try {
        frame.contentWindow?.stop();
      } catch {
        // frame já descartado
      }
      frame.remove();
    }
  }

  /* --- fonte 1: o <select> com os ids ------------------------------------- */

  try {
    const link = acharLink(
      docMenu,
      (a) => a.getAttribute('aria-label') === 'Lista de Processos por Localizador',
    );
    if (!link) {
      fontes.catalogoSelect = {
        status: 'semPermissao',
        fragmentos: [],
        motivo: 'Link "Lista de Processos por Localizador" ausente no menu.',
      };
    } else {
      const res = await fetch(link.href, { credentials: 'same-origin' });
      const doc = parseDoc(await lerHtml(res));
      const sel = doc.querySelector('#selLocalizador');
      fontes.catalogoSelect = sel
        ? { status: 'ok', fragmentos: [sel.outerHTML] }
        : { status: 'vazio', fragmentos: [], motivo: 'Tela sem #selLocalizador.' };
    }
  } catch (err) {
    fontes.catalogoSelect = {
      status: 'falhou',
      fragmentos: [],
      motivo: err instanceof Error ? err.message : String(err),
    };
  }

  /* --- fonte 2: a listagem do órgão (a principal) ------------------------- */

  try {
    const link = acharLink(docMenu, (a) =>
      /[?&]acao=localizador_orgao_listar/.test(a.getAttribute('href') ?? ''),
    );
    fontes.localizadoresOrgao = link
      ? await coletarGrade(link)
      : {
          status: 'semPermissao',
          fragmentos: [],
          motivo: 'Ação "Localizadores do Órgão" ausente no menu deste perfil.',
        };
  } catch (err) {
    fontes.localizadoresOrgao = {
      status: 'falhou',
      fragmentos: [],
      motivo: err instanceof Error ? err.message : String(err),
    };
  }

  /* --- fontes 3 e 4: modelos e textos padrão, por iframe ------------------ */

  for (const [fonte, acao, rotulo] of [
    ['modelos', 'modelo_padrao_listar', 'Modelos Padrão'],
    ['textosPadrao', 'texto_padrao_listar', 'Textos Padrão'],
  ] as const) {
    try {
      const link = acharLink(docMenu, (a) =>
        new RegExp(`[?&]acao=${acao}(&|$|")`).test(a.getAttribute('href') ?? ''),
      );
      fontes[fonte] = link
        ? await coletarGradePorIframe(link)
        : {
            status: 'semPermissao',
            fragmentos: [],
            motivo: `Ação "${rotulo}" ausente no menu deste perfil.`,
          };
    } catch (err) {
      fontes[fonte] = {
        status: 'falhou',
        fragmentos: [],
        motivo: err instanceof Error ? err.message : String(err),
      };
    }
  }

  /* --- fonte 5: vínculos de ação preferencial ----------------------------- */

  try {
    const link = acharLink(docMenu, (a) =>
      /[?&]acao=localizador_acao_preferencial_listar(&|$|")/.test(
        a.getAttribute('href') ?? '',
      ),
    );
    // Esta tela não pagina: devolve tudo numa resposta só, sem rodapé de "N
    // registros". `coletarGrade` colhe a primeira página e, sem total anunciado,
    // não entra no laço — que é o comportamento certo aqui. Por isso ela usa
    // fetch, e não o iframe que as grades de modelos e textos exigem.
    fontes.acoesPreferenciais = link
      ? await coletarGrade(link)
      : {
          status: 'semPermissao',
          fragmentos: [],
          motivo:
            'Ação "Ações Preferenciais por Localizador" ausente no menu deste perfil.',
        };
  } catch (err) {
    fontes.acoesPreferenciais = {
      status: 'falhou',
      fragmentos: [],
      motivo: err instanceof Error ? err.message : String(err),
    };
  }

  /* --- lista de preferências da unidade (decisoes.md#D-37) -------------- */

  // O componente novo de preferências, o da janela "Listar preferências" do
  // Relatório Geral, lista **qualquer** tipo com a mesma chave: o tipo vai no
  // `acao_request` do POST, não no `hash`. Por isso ele substitui o
  // autocompletar, cuja chave passou a ser de cada tela (D-35). Só lê: a mesma
  // janela tem editar, desativar e salvar, e nenhum deles é chamado aqui.
  //
  // Sem `columns[i][data]` o Eproc devolve só a descrição e o id; o grupo e as
  // marcas vêm porque são pedidos pelo nome.
  const COLUNAS_PREFERENCIA = [
    'Descricao',
    'SinValorPadrao',
    'SinPainelInicial',
    'SinPreferenciaIndividual',
    'DescricaoGrupoFormularioPersonalizacaoGrupo',
    'IdFormularioPersonalizacao',
  ];
  /** A URL vem dentro de HTML ou de JSON, escapada de um dos dois jeitos. */
  const desescapar = (bruto: string): string =>
    bruto.replace(/\\\//g, '/').replace(/\\u0026/g, '&').replace(/&amp;/g, '&');

  let listarPreferencias: ((acaoRequest: string) => Promise<string | null>) | null = null;
  let motivoLista = 'O Relatório Geral não está no menu deste perfil.';
  try {
    const linkRg = acharLink(docMenu, (a) =>
      /[?&]acao=relatorio_geral_listar(&|$|")/.test(a.getAttribute('href') ?? ''),
    );
    if (linkRg) {
      motivoLista = 'Não achei a lista de preferências no Relatório Geral.';
      await dormir(PAUSA_MS);
      const tela = parseDoc(await lerHtml(await fetch(linkRg.href, { credentials: 'same-origin' })));
      const urlModal = tela.getElementById('selPreferencia-list')?.getAttribute('data-url');
      if (urlModal) {
        await dormir(PAUSA_MS);
        const modal = await lerHtml(
          await fetch(new URL(desescapar(urlModal), base).href, { credentials: 'same-origin' }),
        );
        const bruto = modal.match(/controlador_ajax\.php\?acao_ajax=data_table_listar_v2[^"'\s<>]*/)?.[0];
        if (bruto) {
          const urlLista = new URL(desescapar(bruto), base).href;
          listarPreferencias = async (acaoRequest) => {
            const corpo = new URLSearchParams({
              draw: '1',
              start: '0',
              length: '1000',
              acao_request: acaoRequest,
            });
            COLUNAS_PREFERENCIA.forEach((c, i) => {
              corpo.append(`columns[${i}][data]`, c);
              corpo.append(`columns[${i}][name]`, '');
            });
            await dormir(PAUSA_MS);
            const res = await fetch(urlLista, {
              method: 'POST',
              credentials: 'same-origin',
              headers: {
                'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
                'X-Requested-With': 'XMLHttpRequest',
              },
              body: corpo.toString(),
            });
            if (!res.ok) return null;
            // Recusa chega como HTTP 200 com HTML, como no autocompletar (D-35).
            const json = await lerHtml(res);
            return json.trimStart().startsWith('{') && json.includes('"data"') ? json : null;
          };
        }
      }
    }
  } catch (err) {
    motivoLista = err instanceof Error ? err.message : String(err);
  }

  /** Lista com ao menos uma linha. `"data":[]` é vazio de verdade. */
  const temLinhas = (json: string) => /"data"\s*:\s*\[\s*\{/.test(json);

  /* --- fonte 6: preferências ---------------------------------------------- */

  try {
    if (!listarPreferencias) {
      fontes.preferencias = { status: 'semPermissao', fragmentos: [], motivo: motivoLista };
    } else {
      const fragmentos: string[] = [];
      const rotulos: string[] = [];
      let recusas = 0;
      for (const [acaoRequest, rotulo] of TIPOS_PREFERENCIA) {
        const json = await listarPreferencias(acaoRequest);
        if (json === null) {
          recusas++;
          continue;
        }
        if (!temLinhas(json)) continue;
        fragmentos.push(json);
        rotulos.push(rotulo);
      }

      fontes.preferencias =
        fragmentos.length > 0
          ? { status: 'ok', fragmentos, rotulos }
          : recusas > 0
            ? {
                status: 'falhou',
                fragmentos: [],
                motivo: 'O Eproc recusou a lista de preferências do Relatório Geral.',
              }
            : {
                status: 'vazio',
                fragmentos: [],
                motivo: 'Nenhuma preferência cadastrada nos três tipos.',
              };
    }
  } catch (err) {
    fontes.preferencias = {
      status: 'falhou',
      fragmentos: [],
      motivo: err instanceof Error ? err.message : String(err),
    };
  }

  /* --- fonte 7: consultas salvas nas telas de relatório (D-32) ------------ */

  try {
    // O rótulo é a chave de `TELAS_CONSULTA` do domínio. Na reserva, as telas
    // cujo componente é o autocompletar, com `nomeAcao` igual à ação da tela.
    const TELAS_AUTOCOMPLETAR: ReadonlyArray<readonly [string, string]> = [
      ['localizador_processos_lista', 'processosPorLocalizador'],
      ['minuta_area_trabalho', 'areaMinutas'],
      ['relatorio_sem_movimentacao_listar', 'semMovimentacao'],
    ];
    const fragmentos: string[] = [];
    const rotulos: string[] = [];
    let algumaTela = false;

    // Caminho principal (D-37): a lista do componente novo responde pelas
    // quatro telas, e traz o grupo de cada consulta. O `acao_request` é a ação
    // de listagem de cada tela.
    const TELAS_LISTA: ReadonlyArray<readonly [string, string]> = [
      ['relatorio_geral_listar', 'relatorioGeral'],
      ['localizador_processos_lista', 'processosPorLocalizador'],
      ['minuta_area_trabalho', 'areaMinutas'],
      ['relatorio_sem_movimentacao_listar', 'semMovimentacao'],
    ];
    if (listarPreferencias) {
      algumaTela = true;
      for (const [acaoRequest, tela] of TELAS_LISTA) {
        const json = await listarPreferencias(acaoRequest);
        if (json === null || !temLinhas(json)) continue;
        fragmentos.push(json);
        rotulos.push(tela);
      }
    }
    // Reserva: o caminho de antes, tela a tela, sem grupo.
    const reserva = fragmentos.length === 0;

    for (const [acao, tela] of reserva ? TELAS_AUTOCOMPLETAR : []) {
      const link = acharLink(docMenu, (a) =>
        new RegExp(`[?&]acao=${acao}(&|$|")`).test(a.getAttribute('href') ?? ''),
      );
      if (!link) continue;
      algumaTela = true;
      await dormir(PAUSA_MS);
      const html = await lerHtml(await fetch(link.href, { credentials: 'same-origin' }));
      // O hash do autocompletar é **da tela**: o de outra tela devolve uma
      // página de erro, e não a lista (medido em 03/10/2026).
      const hash = html.match(
        /acao_ajax=preferencia_auto_completar[^"'<>]*?hash=([a-f0-9]{32})/i,
      )?.[1];
      if (!hash) continue;
      await dormir(PAUSA_MS);
      const res = await fetch(
        `${base}controlador_ajax.php?acao_ajax=preferencia_auto_completar` +
          `&nomeAcao=${acao}&hash=${hash}`,
        { credentials: 'same-origin', headers: { 'X-Requested-With': 'XMLHttpRequest' } },
      );
      if (!res.ok) continue;
      const xml = await lerHtml(res);
      if (!xml.includes('<item')) continue;
      fragmentos.push(xml);
      rotulos.push(tela);
    }

    // O Relatório Geral usa o componente novo (`ui_preferencias`). A URL da
    // lista não está num link: vem no HTML da tela dentro de um JSON, com a
    // barra escapada (`ui_preferencias\/listar`). A lista é um POST de busca
    // com termo vazio — só lê.
    const linkRg = acharLink(docMenu, (a) =>
      /[?&]acao=relatorio_geral_listar(&|$|")/.test(a.getAttribute('href') ?? ''),
    );
    if (reserva && linkRg) {
      algumaTela = true;
      await dormir(PAUSA_MS);
      const html = await lerHtml(await fetch(linkRg.href, { credentials: 'same-origin' }));
      const bruto = html.match(/controlador\.php\?acao=ui_preferencias\\?\/listar[^"'\s<>]*/)?.[0];
      if (bruto) {
        const caminho = bruto
          .replace(/\\\//g, '/')
          .replace(/\\u0026/g, '&')
          .replace(/&amp;/g, '&');
        await dormir(PAUSA_MS);
        const res = await fetch(base + caminho, {
          method: 'POST',
          credentials: 'same-origin',
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
            'X-Requested-With': 'XMLHttpRequest',
          },
          body: 'q=',
        });
        if (res.ok) {
          const json = await lerHtml(res);
          if (json.trimStart().startsWith('[')) {
            fragmentos.push(json);
            rotulos.push('relatorioGeral');
          }
        }
      }
    }

    fontes.consultasSalvas =
      fragmentos.length > 0
        ? { status: 'ok', fragmentos, rotulos }
        : algumaTela
          ? {
              status: 'vazio',
              fragmentos: [],
              motivo: 'Nenhuma consulta salva nas telas de relatório deste perfil.',
            }
          : {
              status: 'semPermissao',
              fragmentos: [],
              motivo: 'Nenhuma das telas de relatório está no menu deste perfil.',
            };
  } catch (err) {
    fontes.consultasSalvas = {
      status: 'falhou',
      fragmentos: [],
      motivo: err instanceof Error ? err.message : String(err),
    };
  }

  return { host, escopo: lerEscopo(), fontes };
}
