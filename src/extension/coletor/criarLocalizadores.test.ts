import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import FORM_NOVO from '@/infra/eproc/__fixtures__/localizadorOrgaoNovo.html?raw';
import { byteWindows1252, codificarCampo, tamanhoNoEproc } from '@/infra/eproc/codificacaoEproc';
import { semDecoracao } from '@/infra/eproc/nomeLocalizador';
import {
  LIMITES_PADRAO,
  lerRetornoCriacao,
  type ArgsCriacao,
  type ItemACriar,
  type RetornoCriacao,
} from '@/infra/eproc/tiposCriacao';
import {
  cancelarCriacaoNaAba,
  criarLocalizadoresNaAba,
  lerProgressoCriacaoNaAba,
} from './criarLocalizadores';

/* O coletor é injetado por `toString()` e re-avaliado na página: nada do escopo
   do módulo existe lá. Este helper reproduz isso — mesma armadilha dos outros
   coletores (eproc.test.ts, regrasAtp.test.ts). */
function reavaliarIsolada<T>(fn: T): T {
  // eslint-disable-next-line no-new-func
  return new Function(`"use strict"; return (${String(fn)});`)() as T;
}

/** O servidor responde em windows-1252: o que não cabe vira `?` na fixture. */
function corpoWin1252(texto: string): ArrayBuffer {
  const bytes: number[] = [];
  for (const ch of texto) bytes.push(byteWindows1252(ch.codePointAt(0) as number) ?? 0x3f);
  return new Uint8Array(bytes).buffer;
}

function decodificar(valor: string): string {
  const bytes: number[] = [];
  const v = valor.replace(/\+/g, ' ');
  for (let i = 0; i < v.length; i += 1) {
    if (v[i] === '%') {
      bytes.push(parseInt(v.slice(i + 1, i + 3), 16));
      i += 2;
    } else {
      bytes.push(v.charCodeAt(i));
    }
  }
  return new TextDecoder('windows-1252').decode(new Uint8Array(bytes));
}

function lerCorpo(corpo: string): { pares: [string, string][]; mapa: Record<string, string> } {
  const pares = corpo
    .split('&')
    .map((p) => p.split('=') as [string, string])
    .map(([n, v]) => [decodificar(n), decodificar(v ?? '')] as [string, string]);
  return { pares, mapa: Object.fromEntries(pares) };
}

const HOST = 'localhost:3000';
const URL_LISTAGEM = 'http://localhost:3000/eproc/controlador.php?acao=localizador_orgao_listar&hash=menu';
const UNIDADE_A = 'ULA 2ª V.FAM.SUC/GERENTE DE SECRETARIA';
const PERFIL = 'FULANO DE TAL (x0000000)';
const POR_PAGINA = 3;

interface Servidor {
  siglas: string[];
  unidade: string;
  /** Troca de unidade depois de N POSTs de cadastro (simula outra aba). */
  trocarDeUnidadeApos?: number;
  /** Como responde ao cadastro do N-ésimo POST. */
  respostaDoPost: (n: number, sigla: string) => 'aceita' | 'recusa' | 'rede' | 'login' | 'http500';
  /** Gravar mesmo quando "responde" erro de rede. */
  gravaNoErroDeRede?: boolean;
  /** Item aceito mas que some da lista (a releitura não o acha). */
  nuncaAparece?: Set<string>;
  posts: { url: string; corpo: string }[];
  gets: string[];
  aoPostar?: (n: number) => void;
}

function novoServidor(parcial: Partial<Servidor> = {}): Servidor {
  return {
    siglas: ['Minutar', 'Citação DJE'],
    unidade: UNIDADE_A,
    respostaDoPost: () => 'aceita',
    posts: [],
    gets: [],
    ...parcial,
  };
}

function listagemHtml(s: Servidor, pagina: number): string {
  const total = s.siglas.length;
  const linhas = s.siglas
    .slice(pagina * POR_PAGINA, pagina * POR_PAGINA + POR_PAGINA)
    .map(
      (sig) =>
        `<tr><td><input type="checkbox" class="infraCheckbox" value="x"></td><td>${sig}</td><td>${sig}</td><td></td><td>Não</td><td>01/01/2026 00:00:00</td><td>0</td><td><a href="#">acao</a></td></tr>`,
    )
    .join('');
  const th = (t: string) =>
    `<th class="infraTh"><table class="infraTableOrdenacao"><tbody><tr class="infraTrOrdenacao"><td class="infraTdRotuloOrdenacao">${t}</td></tr></tbody></table></th>`;
  return `<html><body>
    <select id="selInfraUnidades"><option value="1" selected title="2ª Vara - ${s.unidade}">${s.unidade}</option></select>
    <a id="nav-profile" href="#">${PERFIL}</a>
    ${total} registros
    <form id="frmLocalizadorOrgaoLista" method="post" action="controlador.php?acao=localizador_orgao_listar&amp;hash=p${pagina}">
      <input type="hidden" name="hdnInfraPaginaAtual" value="${pagina}">
      <input type="text" name="txtSiglaDescricaoLocalizador" value="">
      <button type="button" id="btnNovo" name="btnNovo" onclick="location.href='controlador.php?acao=localizador_orgao_cadastrar&amp;acao_origem=localizador_orgao_listar&amp;acao_retorno=localizador_orgao_listar&amp;hash=novo${s.posts.length}';">Novo</button>
    </form>
    <table class="infraTable"><tbody><tr><th></th>${th('Localizador')}${th('Nome do Localizador')}${th('Descrição do Localizador')}${th('Localizador Sistema')}${th('Data Inclusão')}${th('Total de processos')}${th('Ações')}</tr>${linhas}</tbody></table>
  </body></html>`;
}

function resposta(html: string, url: string, ok = true, status = 200): Response {
  return { ok, status, url, arrayBuffer: () => Promise.resolve(corpoWin1252(html)) } as unknown as Response;
}

function instalarServidor(s: Servidor): void {
  let nPost = 0;
  vi.stubGlobal(
    'fetch',
    vi.fn(async (entrada: string, init?: RequestInit) => {
      const url = String(entrada);
      const u = new URL(url);
      const acao = u.searchParams.get('acao');
      if (init?.method === 'POST' && acao === 'localizador_orgao_cadastrar') {
        nPost += 1;
        const corpo = String(init.body);
        s.posts.push({ url, corpo });
        s.aoPostar?.(nPost);
        const { mapa } = lerCorpo(corpo);
        const sigla = mapa.txtSigLocalizador ?? '';
        const modo = s.respostaDoPost(nPost, sigla);
        const grava = () => {
          if (!s.nuncaAparece?.has(sigla)) s.siglas.push(sigla);
        };
        if (modo === 'rede') {
          if (s.gravaNoErroDeRede) grava();
          throw new TypeError('Failed to fetch');
        }
        if (modo === 'http500') return resposta('erro', url, false, 500);
        if (modo === 'login') return resposta('<form><input type="password"></form>', url);
        if (modo === 'recusa') {
          // O comentário da fixture também fala em <form>: casa só a abertura de verdade.
          return resposta(
            FORM_NOVO.replace(
              '<form id="frmLocalizadorOrgaoCadastro" method',
              '<div class="infraMsg">Sigla já cadastrada.</div><form id="frmLocalizadorOrgaoCadastro" method',
            ),
            url,
          );
        }
        grava();
        if (s.trocarDeUnidadeApos !== undefined && nPost >= s.trocarDeUnidadeApos) s.unidade = 'OUTRA 1ª V.QUALQUER/USUARIO';
        const destino = `http://localhost:3000/eproc/controlador.php?acao=localizador_orgao_listar&acao_origem=localizador_orgao_cadastrar&id_localizador_orgao=1&id_orgao=2&id_localizador=1&hash=ok${nPost}`;
        return resposta(listagemHtml(s, 0), destino);
      }
      s.gets.push(`${init?.method ?? 'GET'} ${acao}`);
      if (acao === 'localizador_orgao_cadastrar') return resposta(FORM_NOVO, url);
      if (acao === 'localizador_orgao_listar') {
        const pagina = init?.method === 'POST' ? Number(lerCorpo(String(init.body)).mapa.hdnInfraPaginaAtual ?? 0) : 0;
        return resposta(listagemHtml(s, pagina), url);
      }
      return resposta(`<a href="controlador.php?acao=localizador_orgao_listar&hash=menu">Localizadores</a>`, url);
    }),
  );
}

function item(sigla: string, extra: Partial<ItemACriar> = {}): ItemACriar {
  return { tipo: 'localizador', chave: semDecoracao(sigla), sigla, nome: sigla, ...extra };
}

function args(itens: ItemACriar[], extra: Partial<ArgsCriacao> = {}): ArgsCriacao {
  return {
    modo: 'gravar',
    hostEsperado: HOST,
    escopoEsperado: { perfilTexto: PERFIL, unidadeTexto: UNIDADE_A, unidadeTitle: null },
    itens,
    limites: LIMITES_PADRAO,
    ...extra,
  };
}

const criar = reavaliarIsolada(criarLocalizadoresNaAba);
const status = (r: RetornoCriacao) => r.resultados.map((x) => `${x.chave}:${x.status}`);

beforeEach(() => {
  window.history.pushState({}, '', '/eproc/');
  document.body.innerHTML = `<a href="${URL_LISTAGEM}">Localizadores</a>`;
  delete (window as unknown as Record<string, unknown>).__planejoProgressoCriacao;
  delete (window as unknown as Record<string, unknown>).__planejoCancelarCriacao;
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('coletor escritor — ensaio (não grava nada)', () => {
  it('devolve o escopo cru, separa o que já existe e confere o formulário, sem nenhum POST', async () => {
    const s = novoServidor();
    instalarServidor(s);
    const r = await criar(args([item('Minutar'), item('ZZ Novo')], { modo: 'ensaio', escopoEsperado: null }));
    expect(r.erro).toBeUndefined();
    expect(r.escopo).toEqual({ perfilTexto: PERFIL, unidadeTexto: UNIDADE_A, unidadeTitle: `2ª Vara - ${UNIDADE_A}` });
    expect(r.formularioOk).toBe(true);
    expect(status(r)).toEqual(['MINUTAR:jaExistia', 'ZZ NOVO:naoTentado']);
    expect(s.posts).toHaveLength(0);
  });

  it('lê a lista inteira, de página em página, para saber o que já existe', async () => {
    const s = novoServidor({ siglas: ['A1', 'A2', 'A3', 'B1', 'B2', 'C1'] });
    instalarServidor(s);
    const r = await criar(args([item('C1'), item('A1'), item('Novo')], { modo: 'ensaio', escopoEsperado: null }));
    expect(status(r)).toEqual(['C1:jaExistia', 'A1:jaExistia', 'NOVO:naoTentado']);
  });

  it('o nome de um existente casa sem acento, caixa nem enfeite', async () => {
    instalarServidor(novoServidor({ siglas: ['📝 Citação DJE'] }));
    const r = await criar(args([item('CITACAO dje')], { modo: 'ensaio', escopoEsperado: null }));
    expect(status(r)).toEqual(['CITACAO DJE:jaExistia']);
  });
});

describe('coletor escritor — gravar', () => {
  it('cria, envia o formulário como o navegador envia e confirma lendo a lista', async () => {
    const s = novoServidor();
    instalarServidor(s);
    const r = await criar(args([item('ZZ-TESTE ção 📝', { descricao: 'linha 1\nlinha 2' })]));

    expect(r.erro).toBeUndefined();
    expect(r.interrompido).toBeUndefined();
    expect(status(r)).toEqual([`${semDecoracao('ZZ-TESTE ção 📝')}:criado`]);
    expect(s.posts).toHaveLength(1);

    const { corpo, url } = s.posts[0] as { corpo: string; url: string };
    // O formulário é o que a fixture tem, com o action dela (resolvido contra a página).
    expect(url).toContain('acao=localizador_orgao_cadastrar&acao_origem=localizador_orgao_cadastrar');
    const { pares, mapa } = lerCorpo(corpo);
    // acento e emoji: a codificação é a do módulo, byte a byte.
    expect(corpo).toContain(`txtSigLocalizador=${codificarCampo('ZZ-TESTE ção 📝')}`);
    expect(corpo).toContain('%E7%E3o');
    expect(mapa.txtSigLocalizador).toBe('ZZ-TESTE ção &#128221;');
    expect(mapa.txtNomeLocalizador).toBe('ZZ-TESTE ção &#128221;');
    expect(mapa.txtDesLocalizador).toBe('linha 1\r\nlinha 2');
    // o que o formulário trazia vai junto, e o botão Salvar também (uma vez só).
    expect(mapa.selSinLocalizadorFixo).toBe('N');
    expect(mapa.selSinLocalizadorSistema).toBe('N');
    expect(mapa.hdnInfraTipoPagina).toBe('1');
    expect(mapa.hdnIdLocalizador).toBe('000000000000000000000000000001');
    expect(pares.filter(([n]) => n === 'sbmCadastrarLocalizadorOrgao')).toEqual([
      ['sbmCadastrarLocalizadorOrgao', 'Salvar'],
    ]);
    // botão "Voltar" não é dado.
    expect(mapa.btnVoltar).toBeUndefined();
  });

  it('cria vários em sequência e reaproveita a listagem que o Eproc devolveu a cada cadastro', async () => {
    const s = novoServidor();
    instalarServidor(s);
    const r = await criar(args([item('N1'), item('N2'), item('N3')]));
    expect(status(r)).toEqual(['N1:criado', 'N2:criado', 'N3:criado']);
    expect(s.posts).toHaveLength(3);
    expect(lerProgressoCriacaoNaAba()).toEqual({ feitos: 3, total: 3 });
  });

  it('o que já existe não é reenviado, e o que se repete no lote vale uma vez', async () => {
    const s = novoServidor();
    instalarServidor(s);
    const r = await criar(args([item('Minutar'), item('Novo X'), item('NOVO x')]));
    expect(r.resultados.map((x) => x.status)).toEqual(['jaExistia', 'criado', 'jaExistia']);
    expect(s.posts).toHaveLength(1);
  });

  it('é idempotente: repetir o lote não cria de novo', async () => {
    const s = novoServidor();
    instalarServidor(s);
    await criar(args([item('Novo Y')]));
    const r = await criar(args([item('Novo Y')]));
    expect(status(r)).toEqual(['NOVO Y:jaExistia']);
    expect(s.posts).toHaveLength(1);
  });
});

describe('coletor escritor — as travas antes de gravar (zero POSTs)', () => {
  it('unidade diferente da que a prévia mostrou', async () => {
    const s = novoServidor({ unidade: 'OUTRA 1ª V.QUALQUER/USUARIO' });
    instalarServidor(s);
    const r = await criar(args([item('N1')]));
    expect(r.erro).toMatch(/outra unidade/);
    expect(status(r)).toEqual(['N1:naoTentado']);
    expect(s.posts).toHaveLength(0);
  });

  it('gravar sem a unidade de destino', async () => {
    const s = novoServidor();
    instalarServidor(s);
    const r = await criar(args([item('N1')], { escopoEsperado: null }));
    expect(r.erro).toMatch(/unidade de destino/);
    expect(s.posts).toHaveLength(0);
    expect(fetch).not.toHaveBeenCalled();
  });

  it('host não liberado: nem lê nada', async () => {
    const s = novoServidor();
    instalarServidor(s);
    const r = await criar(args([item('N1')], { hostEsperado: 'eproc2g.tjmg.jus.br' }));
    expect(r.erro).toMatch(/só foi liberada para eproc2g/);
    expect(fetch).not.toHaveBeenCalled();
  });

  it('lote acima do teto', async () => {
    const s = novoServidor();
    instalarServidor(s);
    const muitos = Array.from({ length: 51 }, (_, i) => item(`L${i}`));
    const r = await criar(args(muitos));
    expect(r.erro).toMatch(/teto é 50/);
    expect(fetch).not.toHaveBeenCalled();
  });

  it('sessão expirada na primeira leitura', async () => {
    instalarServidor(novoServidor());
    vi.stubGlobal(
      'fetch',
      vi.fn(async (u: string) => resposta('<form><input type="password"></form>', String(u))),
    );
    const r = await criar(args([item('N1')]));
    expect(r.erro).toMatch(/sessão do Eproc expirou/);
  });

  it('tela inesperada no lugar da listagem (hash gasto devolve o painel)', async () => {
    vi.stubGlobal('fetch', vi.fn(async (u: string) => resposta('<html><body>Painel do Diretor</body></html>', String(u))));
    const r = await criar(args([item('N1')]));
    expect(r.erro).toMatch(/outra tela/);
  });

  it('perfil sem o botão "Novo"', async () => {
    const s = novoServidor();
    instalarServidor(s);
    const original = globalThis.fetch;
    vi.stubGlobal(
      'fetch',
      vi.fn(async (u: string, init?: RequestInit) => {
        const res = await original(u, init);
        const html = new TextDecoder('windows-1252').decode(await res.arrayBuffer()).replace('id="btnNovo"', 'id="x"');
        return resposta(html, res.url);
      }),
    );
    const r = await criar(args([item('N1')]));
    expect(r.erro).toMatch(/não tem o botão "Novo"/);
    expect(s.posts).toHaveLength(0);
  });

  it('formulário com forma diferente da levantada', async () => {
    const s = novoServidor();
    instalarServidor(s);
    const original = globalThis.fetch;
    vi.stubGlobal(
      'fetch',
      vi.fn(async (u: string, init?: RequestInit) => {
        const res = await original(u, init);
        if (!String(u).includes('localizador_orgao_cadastrar')) return res;
        const html = new TextDecoder('windows-1252')
          .decode(await res.arrayBuffer())
          .replaceAll('txtSigLocalizador', 'txtOutro');
        return resposta(html, res.url);
      }),
    );
    const r = await criar(args([item('N1')]));
    expect(r.erro).toMatch(/forma esperada/);
    expect(r.formularioOk).toBe(false);
    expect(s.posts).toHaveLength(0);
  });
});

describe('coletor escritor — o que acontece quando dá errado', () => {
  it('o Eproc recusa um item: registra a mensagem e segue para o próximo', async () => {
    const s = novoServidor({ respostaDoPost: (n) => (n === 1 ? 'recusa' : 'aceita') });
    instalarServidor(s);
    const r = await criar(args([item('N1'), item('N2')]));
    expect(r.resultados).toEqual([
      { chave: 'N1', status: 'falhou', motivo: 'Sigla já cadastrada.' },
      { chave: 'N2', status: 'criado' },
    ]);
    expect(r.interrompido).toBeUndefined();
  });

  it('para depois de três falhas seguidas, e o resto fica "não tentado"', async () => {
    const s = novoServidor({ respostaDoPost: () => 'recusa' });
    instalarServidor(s);
    const r = await criar(args([item('N1'), item('N2'), item('N3'), item('N4'), item('N5')]));
    expect(r.resultados.map((x) => x.status)).toEqual(['falhou', 'falhou', 'falhou', 'naoTentado', 'naoTentado']);
    expect(r.interrompido).toMatch(/3 falhas seguidas/);
    expect(s.posts).toHaveLength(3);
  });

  it('falha de rede ao enviar: nunca reenvia, e a releitura decide (gravou → criado)', async () => {
    const s = novoServidor({ respostaDoPost: () => 'rede', gravaNoErroDeRede: true });
    instalarServidor(s);
    const r = await criar(args([item('N1')]));
    expect(s.posts).toHaveLength(1);
    expect(status(r)).toEqual(['N1:criado']);
  });

  it('falha de rede ao enviar e a releitura não o acha: naoConfirmado, sem reenviar', async () => {
    const s = novoServidor({ respostaDoPost: () => 'rede' });
    instalarServidor(s);
    const r = await criar(args([item('N1')]));
    expect(s.posts).toHaveLength(1);
    expect(r.resultados[0]?.status).toBe('naoConfirmado');
    expect(r.resultados[0]?.motivo).toMatch(/releitura da lista não o achou/);
  });

  it('o Eproc aceitou, mas a lista não mostra o item: naoConfirmado', async () => {
    const s = novoServidor({ nuncaAparece: new Set(['N1']) });
    instalarServidor(s);
    const r = await criar(args([item('N1')]));
    expect(r.resultados[0]?.status).toBe('naoConfirmado');
  });

  it('HTTP 500 ao enviar: naoConfirmado', async () => {
    const s = novoServidor({ respostaDoPost: () => 'http500' });
    instalarServidor(s);
    const r = await criar(args([item('N1')]));
    expect(r.resultados[0]?.status).toBe('naoConfirmado');
    expect(r.resultados[0]?.motivo).toMatch(/HTTP 500/);
  });

  it('a sessão expira no meio: para, e o item enviado fica "não confirmado"', async () => {
    const s = novoServidor({ respostaDoPost: (n) => (n === 2 ? 'login' : 'aceita') });
    instalarServidor(s);
    const r = await criar(args([item('N1'), item('N2'), item('N3')]));
    expect(r.resultados.map((x) => x.status)).toEqual(['criado', 'naoConfirmado', 'naoTentado']);
    expect(r.interrompido).toMatch(/sessão do Eproc expirou/);
  });

  it('a unidade muda no meio do lote: para antes do item seguinte', async () => {
    const s = novoServidor({ trocarDeUnidadeApos: 1 });
    instalarServidor(s);
    const r = await criar(args([item('N1'), item('N2'), item('N3')]));
    expect(r.resultados.map((x) => x.status)).toEqual(['criado', 'naoTentado', 'naoTentado']);
    expect(r.interrompido).toMatch(/unidade ou o perfil da aba mudou/);
    expect(s.posts).toHaveLength(1);
  });

  it('cancelar para antes do próximo item', async () => {
    const s = novoServidor({ aoPostar: (n) => (n === 1 ? cancelarCriacaoNaAba() : undefined) });
    instalarServidor(s);
    const r = await criar(args([item('N1'), item('N2')]));
    expect(r.resultados.map((x) => x.status)).toEqual(['criado', 'naoTentado']);
    expect(r.interrompido).toBe('Cancelado por você.');
  });

  it('nome com apóstrofo, vazio ou grande demais nem sai da aba', async () => {
    const s = novoServidor();
    instalarServidor(s);
    const longo = 'x'.repeat(120) + '📝';
    expect(tamanhoNoEproc(longo)).toBeGreaterThan(120);
    const r = await criar(
      args([item("D'Ávila"), item('   ', { chave: 'VAZIO' }), item(longo, { chave: 'LONGO' })]),
    );
    expect(r.resultados.map((x) => x.status)).toEqual(['falhou', 'falhou', 'falhou']);
    expect(r.resultados[0]?.motivo).toMatch(/apóstrofo/);
    expect(r.resultados[1]?.motivo).toMatch(/obrigatórios/);
    expect(r.resultados[2]?.motivo).toMatch(/120 caracteres/);
    expect(s.posts).toHaveLength(0);
  });
});

describe('o retorno da aba passa pelo Zod', () => {
  it('aceita o que o coletor devolve e recusa o que não tem a forma', async () => {
    instalarServidor(novoServidor());
    const r = await criar(args([item('N1')], { modo: 'ensaio', escopoEsperado: null }));
    expect(lerRetornoCriacao(JSON.parse(JSON.stringify(r)))).not.toBeNull();
    expect(lerRetornoCriacao({ resultados: [{ chave: 'a', status: 'inventado' }] })).toBeNull();
    expect(lerRetornoCriacao(null)).toBeNull();
  });
});
