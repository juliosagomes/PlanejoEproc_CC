import type { EscopoBruto } from '@/infra/eproc/escopoUnidade';
import type {
  ArgsCriacao,
  ItemACriar,
  ProgressoCriacao,
  ResultadoItem,
  RetornoCriacao,
} from '@/infra/eproc/tiposCriacao';

/* ============================================================================
 * COLETOR ESCRITOR (decisoes.md#D-49) — o único código do projeto que GRAVA no
 * Eproc. Roda DENTRO da aba, injetado por `chrome.scripting.executeScript`, e
 * obedece as regras de todo coletor: tudo vive dentro da função (o
 * `executeScript` serializa com `toString()`), só `import type`, mundo MAIN.
 *
 * Como ele se protege — cada item abaixo existe porque o oposto custaria um
 * localizador errado na unidade de alguém, sem desfazer pelo app:
 *
 *  1. **Confere antes de gravar.** Host permitido, tela de localizadores, e a
 *     unidade e o perfil da aba iguais aos do ensaio (o app os leu e mostrou na
 *     prévia). Qualquer divergência encerra com zero POSTs. A unidade é lida da
 *     listagem que o servidor acabou de devolver, não da página aberta: trocar
 *     de unidade em outra aba muda a sessão, e a próxima leitura denuncia.
 *  2. **Nunca monta URL.** Segue o botão "Novo" da listagem (é um <button> com
 *     `onclick="location.href='…'"`, não um <a>), porque o hash é assinado.
 *  3. **Um formulário novo por item.** Os ids pré-gerados do formulário mudam a
 *     cada carregamento; reaproveitá-los entre dois itens seria pedir conflito.
 *  4. **Nunca repete um POST.** Erro de rede ao enviar não diz se gravou: o
 *     item fica `naoConfirmado` e a releitura final decide.
 *  5. **Confirma lendo.** O redirecionamento do Eproc (302 para a listagem, com
 *     `id_localizador` na URL) prova que aceitou; a releitura completa da lista
 *     prova que o item está lá.
 *  6. **Para quando não é mais seguro**: sessão expirada, perfil sem "Novo",
 *     unidade trocada, tela inesperada, N falhas seguidas, ou o pedido de
 *     cancelar (`window.__planejoCancelarCriacao`).
 *
 * Sem `setTimeout` para ritmo: com a aba em segundo plano o Chrome estrangula
 * os timers, e o `await` do `fetch` já espaça as requisições.
 *
 * As funções de codificação e de `semDecoracao` são CÓPIAS das de
 * `infra/eproc/` (este arquivo não pode importá-las); o teste confere que as
 * duas versões concordam.
 * ========================================================================== */

export async function criarLocalizadoresNaAba(args: ArgsCriacao): Promise<RetornoCriacao> {
  const MAX_PAGINAS = 40;
  const LIMITE_TEXTO = 120;
  const SUBMIT = 'sbmCadastrarLocalizadorOrgao';
  const CAMPOS_DO_FORM = [
    'txtNomeLocalizador',
    'txtSigLocalizador',
    'txtDesLocalizador',
    'selSinLocalizadorFixo',
  ];
  const janela = window as unknown as {
    __planejoProgressoCriacao?: ProgressoCriacao;
    __planejoCancelarCriacao?: boolean;
  };

  /** Falha que torna inseguro continuar: o lote para e conta o motivo. */
  class Parada extends Error {}

  const colapsa = (t: string | null | undefined): string => (t ?? '').replace(/\s+/g, ' ').trim();
  const base = `${location.origin}/${location.pathname.split('/')[1] ?? 'eproc'}/`;
  const resolver = (rel: string, ref?: string): string => new URL(rel, ref || base).toString();

  const lerHtml = async (res: Response): Promise<string> =>
    new TextDecoder('windows-1252').decode(await res.arrayBuffer());
  const parseDoc = (html: string): Document => new DOMParser().parseFromString(html, 'text/html');

  /* --- cópias de infra/eproc (ver o cabeçalho) ------------------------------ */

  const semDecoracao = (texto: string): string =>
    texto
      .normalize('NFKD')
      .replace(/\p{M}+/gu, '')
      .replace(/[\p{Extended_Pictographic}\u{FE0F}\u{200D}\u{1F3FB}-\u{1F3FF}]/gu, '')
      .replace(/[^\p{L}\p{N}]+/gu, ' ')
      .trim()
      .toUpperCase();

  const ESPECIAIS_1252: Record<number, number> = {
    0x20ac: 0x80, 0x201a: 0x82, 0x0192: 0x83, 0x201e: 0x84, 0x2026: 0x85, 0x2020: 0x86,
    0x2021: 0x87, 0x02c6: 0x88, 0x2030: 0x89, 0x0160: 0x8a, 0x2039: 0x8b, 0x0152: 0x8c,
    0x017d: 0x8e, 0x2018: 0x91, 0x2019: 0x92, 0x201c: 0x93, 0x201d: 0x94, 0x2022: 0x95,
    0x2013: 0x96, 0x2014: 0x97, 0x02dc: 0x98, 0x2122: 0x99, 0x0161: 0x9a, 0x203a: 0x9b,
    0x0153: 0x9c, 0x017e: 0x9e, 0x0178: 0x9f,
  };
  const byteWindows1252 = (cp: number): number | null => {
    if (cp < 0x80) return cp;
    if (cp >= 0xa0 && cp <= 0xff) return cp;
    return ESPECIAIS_1252[cp] ?? null;
  };
  const tamanhoNoEproc = (texto: string): number => {
    let n = 0;
    for (const ch of texto) {
      const cp = ch.codePointAt(0) as number;
      n += byteWindows1252(cp) === null ? `&#${cp};`.length : 1;
    }
    return n;
  };
  const codificarCampo = (texto: string): string => {
    let saida = '';
    for (const ch of texto.replace(/\r\n|\r|\n/g, '\r\n')) {
      const cp = ch.codePointAt(0) as number;
      const byte = byteWindows1252(cp);
      const bytes = byte !== null ? [byte] : Array.from(`&#${cp};`, (c) => c.charCodeAt(0));
      for (const b of bytes) {
        if (
          (b >= 0x30 && b <= 0x39) ||
          (b >= 0x41 && b <= 0x5a) ||
          (b >= 0x61 && b <= 0x7a) ||
          b === 0x2a || b === 0x2d || b === 0x2e || b === 0x5f
        ) {
          saida += String.fromCharCode(b);
        } else if (b === 0x20) {
          saida += '+';
        } else {
          saida += `%${b.toString(16).toUpperCase().padStart(2, '0')}`;
        }
      }
    }
    return saida;
  };
  const corpoUrlencoded = (pares: ReadonlyArray<readonly [string, string]>): string =>
    pares.map(([n, v]) => `${codificarCampo(n)}=${codificarCampo(v)}`).join('&');

  /* --- leitura das telas --------------------------------------------------- */

  const lerEscopo = (doc: Document): EscopoBruto | null => {
    const sel = doc.querySelector('#selInfraUnidades') as HTMLSelectElement | null;
    if (!sel) return null;
    const opcoes = Array.from(sel.querySelectorAll('option'));
    const opcao =
      (sel.selectedIndex >= 0 ? opcoes[sel.selectedIndex] : null) ??
      opcoes.find((o) => o.hasAttribute('selected')) ??
      null;
    if (!opcao) return null;
    return {
      perfilTexto: doc.querySelector('#nav-profile')?.textContent ?? null,
      unidadeTexto: opcao.textContent,
      unidadeTitle: opcao.getAttribute('title'),
    };
  };

  const mesmoEscopo = (a: EscopoBruto, b: EscopoBruto): boolean =>
    colapsa(a.perfilTexto) === colapsa(b.perfilTexto) &&
    colapsa(a.unidadeTexto) === colapsa(b.unidadeTexto);

  const temLogin = (doc: Document): boolean => !!doc.querySelector('input[type="password"]');

  const ehListagem = (doc: Document): boolean => {
    const primeira = doc.querySelector('table.infraTable')?.querySelector('tr');
    if (!primeira) return false;
    const cab = Array.from(primeira.children)
      .map((c) => colapsa(c.textContent).toUpperCase())
      .join('|');
    return cab.includes('LOCALIZADOR') && cab.includes('SISTEMA');
  };

  /** A coluna "Localizador" (a sigla) das linhas de dado, sem as tabelas aninhadas do cabeçalho. */
  const siglasDaPagina = (doc: Document): string[] => {
    const tabela = doc.querySelector('table.infraTable') as HTMLTableElement | null;
    if (!tabela) return [];
    const corpo: Element = tabela.tBodies[0] ?? tabela;
    const trs = Array.from(corpo.children).filter((e) => e.tagName === 'TR');
    const cab = trs[0];
    if (!cab) return [];
    const achada = Array.from(cab.children).findIndex(
      (c) => colapsa(c.textContent).toUpperCase() === 'LOCALIZADOR',
    );
    const col = achada >= 0 ? achada : 1;
    const siglas: string[] = [];
    for (const tr of trs.slice(1)) {
      if (!Array.from(tr.children).some((c) => c.tagName === 'TD')) continue;
      const celula = tr.children[col];
      if (celula) siglas.push(colapsa(celula.textContent));
    }
    return siglas;
  };

  const totalAnunciado = (doc: Document): number | undefined => {
    const m = (doc.body?.textContent ?? '').match(/([\d.]+)\s*registros?/i);
    const n = m?.[1] ? Number(m[1].replace(/\./g, '')) : NaN;
    return Number.isFinite(n) ? n : undefined;
  };

  /**
   * Os campos de um form como o navegador os envia. Botões ficam de fora, menos
   * o `submitter` pedido (o Salvar, que carrega o nome da ação); `sobrescrever`
   * troca o valor de campos pelo nome.
   */
  const camposDoForm = (
    form: HTMLFormElement,
    submitter?: string,
    sobrescrever: Record<string, string> = {},
  ): [string, string][] => {
    const pares: [string, string][] = [];
    let submitIncluido = false;
    for (const el of Array.from(form.elements) as HTMLInputElement[]) {
      const nome = el.getAttribute('name');
      if (!nome || el.disabled) continue;
      if (el.tagName === 'BUTTON') {
        if (nome === submitter && !submitIncluido) {
          pares.push([nome, el.value || 'Salvar']);
          submitIncluido = true;
        }
        continue;
      }
      const tipo = (el.getAttribute('type') ?? '').toLowerCase();
      if (['submit', 'button', 'image', 'reset', 'file'].includes(tipo)) continue;
      if (tipo === 'checkbox' || tipo === 'radio') {
        if (el.checked) pares.push([nome, el.value || 'on']);
        continue;
      }
      pares.push([nome, nome in sobrescrever ? (sobrescrever[nome] as string) : el.value]);
    }
    return pares;
  };

  const buscar = async (url: string, init?: RequestInit): Promise<{ doc: Document; url: string }> => {
    const res = await fetch(url, { credentials: 'same-origin', ...init });
    if (!res.ok) throw new Parada(`O Eproc respondeu HTTP ${res.status}.`);
    return { doc: parseDoc(await lerHtml(res)), url: res.url || url };
  };

  /** Login e tela errada são motivos para parar. */
  const exigirListagem = (doc: Document): void => {
    if (temLogin(doc)) throw new Parada('A sessão do Eproc expirou. Entre de novo e repita.');
    if (!ehListagem(doc)) {
      throw new Parada(
        'O Eproc devolveu outra tela no lugar dos Localizadores do Órgão. ' +
          'Confirme o perfil e se a sessão está viva.',
      );
    }
  };

  /** Todas as siglas da unidade, paginando como a coleta da unidade (D-16). */
  const lerExistentes = async (doc: Document, url: string): Promise<Set<string>> => {
    const chaves = new Set<string>();
    let atual = doc;
    let urlAtual = url;
    let colhidas = 0;
    let pagina = 0;
    const total = totalAnunciado(atual);
    for (;;) {
      const siglas = siglasDaPagina(atual);
      for (const s of siglas) chaves.add(semDecoracao(s));
      colhidas += siglas.length;
      pagina += 1;
      if (total === undefined || colhidas >= total || pagina >= MAX_PAGINAS || siglas.length === 0) break;
      const campo = atual.querySelector('[name="hdnInfraPaginaAtual"]') as HTMLInputElement | null;
      const form = campo?.form;
      const action = form?.getAttribute('action');
      if (!form || !action) break;
      const proxima = await buscar(resolver(action, urlAtual), {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: corpoUrlencoded(camposDoForm(form, undefined, { hdnInfraPaginaAtual: String(pagina) })),
      });
      exigirListagem(proxima.doc);
      atual = proxima.doc;
      urlAtual = proxima.url;
    }
    return chaves;
  };

  /** O "Novo" é um <button> com `onclick="location.href='…'"`. */
  const urlDoNovo = (doc: Document, ref: string): string | null => {
    const onclick = doc.getElementById('btnNovo')?.getAttribute('onclick') ?? '';
    const m = onclick.match(/location\.href\s*=\s*'([^']+)'/);
    return m?.[1] ? resolver(m[1], ref) : null;
  };

  const formDeCadastro = (doc: Document): HTMLFormElement | null => {
    const form = doc.getElementById('frmLocalizadorOrgaoCadastro') as HTMLFormElement | null;
    if (!form || !form.getAttribute('action')) return null;
    if (!CAMPOS_DO_FORM.every((n) => form.elements.namedItem(n))) return null;
    if (!form.querySelector(`button[name="${SUBMIT}"]`)) return null;
    return form;
  };

  /** Mensagem de recusa que o Eproc mostrou, quando houver. */
  const mensagemDe = (doc: Document): string | undefined => {
    const caixa = doc.querySelector(
      '#divInfraMsg, .infraMsg, [role="alert"], .alert-danger, .infraExcecao',
    );
    const texto = colapsa(caixa?.textContent);
    return texto ? texto.slice(0, 240) : undefined;
  };

  /* --- o lote -------------------------------------------------------------- */

  const resultados: ResultadoItem[] = args.itens.map((i) => ({ chave: i.chave, status: 'naoTentado' }));
  /** Pela posição, não pela `chave`: duas chaves iguais no lote não podem se confundir. */
  const marcar = (i: number, status: ResultadoItem['status'], motivo?: string): void => {
    const r = resultados[i];
    if (!r) return;
    r.status = status;
    if (motivo) r.motivo = motivo;
    else delete r.motivo;
  };
  /** Posição dos itens cujo POST saiu. Dali em diante o item nunca mais é reenviado. */
  const enviados = new Set<number>();
  let escopo: EscopoBruto | null = null;
  let formularioOk: boolean | undefined;

  janela.__planejoCancelarCriacao = false;
  janela.__planejoProgressoCriacao = { feitos: 0, total: args.itens.length };

  const retorno = (extra: Partial<RetornoCriacao> = {}): RetornoCriacao => ({
    escopo,
    ...(formularioOk !== undefined ? { formularioOk } : {}),
    resultados,
    ...extra,
  });

  try {
    /* Pré-condições: nada disto toca o Eproc além de ler. */
    if (args.itens.length === 0) return retorno({ erro: 'Não há nada a criar.' });
    if (args.itens.length > args.limites.maxItens) {
      return retorno({
        erro: `O lote tem ${args.itens.length} itens e o teto é ${args.limites.maxItens}. Crie em lotes menores.`,
      });
    }
    if (location.host !== args.hostEsperado) {
      return retorno({
        erro: `Esta aba é de ${location.host}, e a criação só foi liberada para ${args.hostEsperado}.`,
      });
    }
    const esperado = args.escopoEsperado;
    if (args.modo === 'gravar' && !esperado) {
      return retorno({ erro: 'Falta a unidade de destino. Refaça a prévia.' });
    }

    /* A entrada é o menu, ou a raiz da instalação — o único ponto estável. */
    const ehLinkDaListagem = (a: Element): boolean =>
      /[?&]acao=localizador_orgao_listar(&|$)/.test(a.getAttribute('href') ?? '');
    const docs: Document[] = [document];
    for (const j of [window.parent, window.top]) {
      try {
        if (j && j.document && !docs.includes(j.document)) docs.push(j.document);
      } catch {
        // frame de outra origem
      }
    }
    let link: HTMLAnchorElement | undefined;
    for (const d of docs) {
      link = Array.from(d.querySelectorAll('a[href]')).find(ehLinkDaListagem) as
        | HTMLAnchorElement
        | undefined;
      if (link) break;
    }
    if (!link) {
      const raiz = await buscar(base);
      link = Array.from(raiz.doc.querySelectorAll('a[href]')).find(ehLinkDaListagem) as
        | HTMLAnchorElement
        | undefined;
    }
    if (!link) {
      return retorno({
        erro: 'Este perfil não tem a tela "Localizadores do Órgão" no menu, então não pode criar localizadores.',
      });
    }
    const hrefListagem = link.href;

    let listagem = await buscar(hrefListagem);
    exigirListagem(listagem.doc);
    escopo = lerEscopo(listagem.doc);
    if (!escopo) {
      return retorno({
        erro: 'Não consegui identificar a unidade desta aba. Recarregue o Eproc e tente de novo.',
      });
    }
    if (esperado && !mesmoEscopo(escopo, esperado)) {
      return retorno({
        erro: 'A aba do Eproc está em outra unidade ou perfil, diferente da que a prévia mostrou. Nada foi criado.',
      });
    }

    const existentes = await lerExistentes(listagem.doc, listagem.url);

    /* Quem já existe fica de fora, e o que se repete dentro do lote vale uma vez. */
    const pendentes: { item: ItemACriar; i: number }[] = [];
    const vistos = new Set<string>();
    args.itens.forEach((item, i) => {
      const chave = semDecoracao(item.sigla);
      if (existentes.has(chave) || vistos.has(chave)) {
        marcar(i, 'jaExistia');
        return;
      }
      vistos.add(chave);
      pendentes.push({ item, i });
    });

    /* O formulário de cadastro tem de ter a forma levantada. */
    if (pendentes.length > 0) {
      const urlNovo = urlDoNovo(listagem.doc, listagem.url);
      if (!urlNovo) {
        return retorno({
          erro: 'A tela não tem o botão "Novo": este perfil não pode cadastrar localizadores.',
        });
      }
      const f = await buscar(urlNovo);
      if (temLogin(f.doc)) throw new Parada('A sessão do Eproc expirou. Entre de novo e repita.');
      formularioOk = formDeCadastro(f.doc) !== null;
      if (!formularioOk) {
        return retorno({
          erro: 'O formulário de cadastro não tem a forma esperada. O Eproc pode ter mudado; nada foi criado.',
        });
      }
    }

    if (args.modo === 'ensaio' || !esperado) return retorno();

    /* --- gravar ------------------------------------------------------------ */

    let feitos = resultados.filter((r) => r.status === 'jaExistia').length;
    let falhasSeguidas = 0;
    let interrompido: string | undefined;

    const falhar = (i: number, status: 'falhou' | 'naoConfirmado', motivo: string): void => {
      marcar(i, status, motivo);
      falhasSeguidas += 1;
    };

    const processar = async (item: ItemACriar, i: number): Promise<void> => {
      /* A tela que o servidor devolveu por último dá a unidade de agora. */
      exigirListagem(listagem.doc);
      const agora = lerEscopo(listagem.doc);
      if (!agora || !mesmoEscopo(agora, esperado)) {
        throw new Parada('A unidade ou o perfil da aba mudou durante a criação. Parei antes deste item.');
      }

      const nome = item.nome.trim();
      const sigla = item.sigla.trim();
      if (!nome || !sigla) return falhar(i, 'falhou', 'Nome e sigla são obrigatórios.');
      if (nome.includes("'") || sigla.includes("'")) {
        return falhar(i, 'falhou', 'O Eproc não aceita apóstrofo no nome nem na sigla.');
      }
      if (tamanhoNoEproc(nome) > LIMITE_TEXTO || tamanhoNoEproc(sigla) > LIMITE_TEXTO) {
        return falhar(
          i,
          'falhou',
          `Passa de ${LIMITE_TEXTO} caracteres no Eproc (emoji conta mais de um).`,
        );
      }

      const urlNovo = urlDoNovo(listagem.doc, listagem.url);
      if (!urlNovo) throw new Parada('A listagem perdeu o botão "Novo": o perfil não pode mais cadastrar.');

      // Um formulário novo por item: os ids pré-gerados mudam a cada carga.
      const pagina = await buscar(urlNovo);
      if (temLogin(pagina.doc)) throw new Parada('A sessão do Eproc expirou. Entre de novo e repita.');
      const form = formDeCadastro(pagina.doc);
      if (!form) throw new Parada('O formulário de cadastro não tem mais a forma esperada.');

      const pares = camposDoForm(form, SUBMIT, {
        txtNomeLocalizador: nome,
        txtSigLocalizador: sigla,
        txtDesLocalizador: item.descricao ?? '',
      });

      // Daqui em diante o item pode ter sido gravado: nunca mais é reenviado.
      enviados.add(i);
      let resp: { doc: Document; url: string };
      try {
        const res = await fetch(resolver(form.getAttribute('action') as string, pagina.url), {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: corpoUrlencoded(pares),
        });
        if (!res.ok) {
          return falhar(i, 'naoConfirmado', `O Eproc respondeu HTTP ${res.status} ao enviar.`);
        }
        resp = { doc: parseDoc(await lerHtml(res)), url: res.url || '' };
      } catch (e) {
        return falhar(
          i,
          'naoConfirmado',
          `Falha de rede ao enviar (${e instanceof Error ? e.message : String(e)}). A releitura decide.`,
        );
      }

      if (temLogin(resp.doc)) {
        marcar(i, 'naoConfirmado', 'A sessão expirou durante o envio. A releitura decide.');
        throw new Parada('A sessão do Eproc expirou. Entre de novo e repita.');
      }

      let urlResp: URL | null = null;
      try {
        urlResp = new URL(resp.url);
      } catch {
        urlResp = null;
      }
      const aceito =
        urlResp !== null &&
        urlResp.searchParams.get('acao') === 'localizador_orgao_listar' &&
        !!urlResp.searchParams.get('id_localizador') &&
        ehListagem(resp.doc);

      if (aceito) {
        marcar(i, 'criado');
        falhasSeguidas = 0;
        listagem = resp;
      } else if (formDeCadastro(resp.doc)) {
        falhar(i, 'falhou', mensagemDe(resp.doc) ?? 'O Eproc não aceitou o cadastro e não disse por quê.');
      } else {
        falhar(i, 'naoConfirmado', 'A resposta do Eproc não foi a esperada. A releitura decide.');
        // A listagem do próximo item só serve se for mesmo uma listagem.
        if (ehListagem(resp.doc)) listagem = resp;
      }
    };

    try {
      for (const { item, i } of pendentes) {
        if (janela.__planejoCancelarCriacao) throw new Parada('Cancelado por você.');
        if (falhasSeguidas >= args.limites.paradaAposFalhasSeguidas) {
          throw new Parada(`${falhasSeguidas} falhas seguidas: parei para você olhar a unidade.`);
        }
        janela.__planejoProgressoCriacao = { feitos, total: args.itens.length, atual: item.sigla };
        await processar(item, i);
        feitos += 1;
        janela.__planejoProgressoCriacao = { feitos, total: args.itens.length };
      }
    } catch (e) {
      if (!(e instanceof Parada)) throw e;
      interrompido = e.message;
    }

    /* --- conferir lendo ---------------------------------------------------- */

    if (enviados.size > 0) {
      let achados: Set<string> | null = null;
      try {
        const final = await buscar(hrefListagem);
        exigirListagem(final.doc);
        achados = await lerExistentes(final.doc, final.url);
      } catch {
        achados = null;
      }
      for (const { item, i } of pendentes) {
        if (!enviados.has(i)) continue;
        const r = resultados[i];
        if (!r || r.status === 'falhou') continue;
        if (!achados) {
          marcar(i, 'naoConfirmado', 'Enviado, mas não consegui reler a lista para conferir.');
        } else if (achados.has(semDecoracao(item.sigla))) {
          marcar(i, 'criado');
        } else {
          // Guarda o que já se sabia (HTTP 500, rede…) e soma o que a releitura achou.
          marcar(
            i,
            'naoConfirmado',
            `${r.motivo ? `${r.motivo} ` : 'Enviado. '}A releitura da lista não o achou: confira na unidade antes de tentar de novo.`,
          );
        }
      }
    }

    janela.__planejoProgressoCriacao = {
      feitos: resultados.filter((r) => r.status !== 'naoTentado').length,
      total: args.itens.length,
    };
    return retorno(interrompido ? { interrompido } : {});
  } catch (e) {
    const motivo = e instanceof Error ? e.message : String(e);
    // Um erro que ninguém previu depois de um envio não pode deixar o item como "não tentado".
    for (const i of enviados) {
      if (resultados[i]?.status === 'naoTentado') {
        marcar(i, 'naoConfirmado', 'Enviado; um erro interrompeu a conferência.');
      }
    }
    const comecou = resultados.some((r) => r.status !== 'naoTentado' && r.status !== 'jaExistia');
    return comecou ? retorno({ interrompido: motivo }) : retorno({ erro: motivo });
  }
}

/** O que a aba conta do andamento. Lido pelo app a cada 2 s, como o da ATP. */
export function lerProgressoCriacaoNaAba(): ProgressoCriacao | null {
  const w = window as unknown as { __planejoProgressoCriacao?: ProgressoCriacao };
  return w.__planejoProgressoCriacao ?? null;
}

/** Pede para o lote parar antes do próximo item. */
export function cancelarCriacaoNaAba(): void {
  (window as unknown as { __planejoCancelarCriacao?: boolean }).__planejoCancelarCriacao = true;
}
