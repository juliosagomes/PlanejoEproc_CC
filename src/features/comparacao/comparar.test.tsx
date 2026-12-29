import { act } from 'react-dom/test-utils';
import { createRoot } from 'react-dom/client';
import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { comparacaoVazia, compararPlanos, compararVarias, type Plano } from '@/domain';
import { PlanoSchema, lerComparacao, reabrirAplicadas, setEscopo } from '@/infra/storage';
import { safeFileName } from '@/utils/download';
import { CompararModal } from './components/CompararModal';
import { lerPlanosDoArquivo, parearPlanos } from './parear';
import { centroDoLugar, lugarDaMudanca, planoMarcado, tracosDoQuadro } from './quadro';
import { autorDoArquivo, juntarPropostas, type Recebido } from './receber';
import { descreverPeca, diffLinhas, linhasDoCampo } from './textos';

const lerExemplo = (): Plano => PlanoSchema.parse(JSON.parse(readFileSync('loja/exemplos/demo-vara-civel.json', 'utf8')));
const regraDe = (p: Plano, aresta: string) => {
  const s = p.edges.find((e) => e.id === aresta)?.data.subitems[0];
  if (!s?.atp) throw new Error('exemplo mudou');
  return s.atp;
};
/** Alguém acrescenta uma petição, tira o filtro de uma regra e apaga outra. */
function proposta(): Plano {
  const p = lerExemplo();
  regraDe(p, 'e-b1b2').trigger = { tipo: 'P', peticaoTipoIds: ['35', '65'] };
  delete regraDe(p, 'e-b1b3').filtros;
  return { ...p, edges: p.edges.filter((e) => e.id !== 'e-a1a3') };
}

// O jsdom não mede nada, e o ReactFlow só precisa que a classe exista.
vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });

beforeEach(() => {
  localStorage.clear();
  setEscopo({ tipo: 'local' });
});

describe('textos da comparação', () => {
  it('todo campo mudado tem o que mostrar, e a regra vira frase', () => {
    const { mudancas } = compararPlanos({ hoje: lerExemplo(), proposta: proposta() });
    expect(mudancas).toHaveLength(3);
    for (const m of mudancas) {
      const { enviado, proposta: nova } = m;
      if (enviado) expect(descreverPeca(enviado)).toMatch(/processo que estiver em/);
      if (!enviado || !nova) continue;
      for (const { campo } of m.campos) expect(linhasDoCampo(enviado, campo)).not.toEqual(linhasDoCampo(nova, campo));
    }
  });

  it('muitos itens iguais viram contagem, e a diferença continua à vista', () => {
    const l = ['a', 'b', 'c', 'd', 'e', 'f'];
    expect(diffLinhas(l, [...l, 'g']).map((x) => x.sinal + x.texto)).toEqual(['=6 itens iguais', '+g']);
    expect(diffLinhas(['a'], ['b']).map((x) => x.sinal + x.texto)).toEqual(['+b', '-a']);
  });
});

describe('ler e parear o arquivo', () => {
  it('aceita plano avulso e pacote, e recusa o resto', () => {
    const p = lerExemplo();
    expect(lerPlanosDoArquivo(JSON.stringify(p))).toHaveLength(1);
    expect(lerPlanosDoArquivo(JSON.stringify({ kind: 'planejoeproc-bundle', version: 1, plans: [p, p] }))).toHaveLength(2);
    expect(lerPlanosDoArquivo('{"a":1}')).toBeNull();
    expect(lerPlanosDoArquivo('nada')).toBeNull();
  });

  it('acha o plano pelo desenho, mesmo renomeado; no empate, o aberto', () => {
    const p = lerExemplo();
    const outro = { ...p, planoNome: 'Outro', nodes: [], edges: [] };
    const daqui = [{ id: '1', plano: outro }, { id: '2', plano: p }, { id: '3', plano: p }];
    expect(parearPlanos([{ ...p, planoNome: 'Novo nome' }], daqui, '3').map((x) => x.planoId)).toEqual(['3']);
    expect(parearPlanos([outro], daqui, '3')).toEqual([]);
  });
});

describe('quadro da comparação', () => {
  it('desenha o que entra e o que sai, e o traço é da peça inteira', () => {
    const hoje = lerExemplo();
    const nova = proposta();
    const a = nova.edges.find((e) => e.id === 'e-b1b2');
    a?.data.subitems.push({ id: 'x', categoria: 'Regra de ATP', nome: 'Outra', ja_criado: false });
    const c = compararVarias(hoje, [{ id: 'p', plano: nova }]);
    const marcado = planoMarcado(hoje, c);
    const t = tracosDoQuadro(hoje, c, marcado);
    expect(marcado.edges).toHaveLength(hoje.edges.length);
    expect(t.get('e-a1a3')).toBe('sai');
    expect(t.get('e-b1b2')).toBe('muda');
    expect(t.size).toBe(3);
    for (const m of c.itens) expect(centroDoLugar(marcado, lugarDaMudanca(m))).not.toBeNull();
  });
});

describe('receber arquivos', () => {
  it('tira o nome da pessoa do nome do arquivo', () => {
    const nome = (a: string) => autorDoArquivo(a, 'Vara Cível · Conhecimento');
    const doPlano = safeFileName('Vara Cível · Conhecimento', 'plano');
    expect(nome('proposta-ana.json')).toBe('Ana');
    expect(nome(`${doPlano}-2026-12-29-maria_clara (1).json`)).toBe('Maria Clara');
    expect(nome(`${doPlano}-2026-12-29.json`)).toBe('');
    expect(nome('Mariana proposta.json')).toBe('Mariana');
  });

  it('o mesmo arquivo não entra duas vezes, e outro da mesma pessoa ganha número', () => {
    const p = (id: string, autor: string, plano: Plano) => ({ id, autor, plano });
    const c = juntarPropostas(comparacaoVazia('x'), [p('1', 'Ana', lerExemplo()), p('2', 'Bia', lerExemplo()), p('3', 'Ana', proposta()), p('4', '', { ...proposta(), nodes: [] })]);
    expect(c.propostas.map((x) => x.autor)).toEqual(['Ana', 'Ana (2)', 'Proposta 3']);
  });
});

describe('CompararModal', () => {
  const abrir = (recebidos: Recebido[], hoje: Plano) => {
    const fechou = vi.fn();
    const aplicou = vi.fn((_id: string, _antes: Plano, depois: Plano) => depois);
    const div = document.createElement('div');
    document.body.append(div);
    const root = createRoot(div);
    act(() =>
      root.render(
        <CompararModal recebidos={recebidos} onEscolherArquivos={async () => []} onAplicar={aplicou} onFechar={fechou} />,
      ),
    );
    const botao = (nome: string | RegExp, em: ParentNode = div) => {
      const b = [...em.querySelectorAll('button')].find((x) =>
        typeof nome === 'string' ? x.textContent === nome : nome.test(x.textContent ?? ''),
      );
      if (!b) throw new Error(`sem botão ${nome}`);
      return b;
    };
    const clicar = (nome: string | RegExp, em?: ParentNode) => act(() => botao(nome, em).click());
    const painel = () => div.querySelector('.painel-mudanca') as HTMLElement;
    return { div, root, fechou, aplicou, botao, clicar, painel, hoje };
  };

  it('uma proposta: separa o que os dois lados mexeram, e as decisões continuam depois de fechar', () => {
    const enviado = { em: '2026-12-01T10:00:00.000Z', plano: lerExemplo() };
    const hoje = lerExemplo();
    regraDe(hoje, 'e-b1b2').trigger = { tipo: 'P', peticaoTipoIds: ['35', '52'] };
    const t = abrir([{ planoId: 'x', hoje, propostas: [{ id: 'p1', autor: 'Ana', plano: proposta(), enviado }] }], hoje);
    expect(t.div.textContent).toContain('3 mudanças propostas');
    t.clicar('Em lista');
    expect(t.div.textContent).toContain('Você também mexeu (1)');
    t.clicar('Marcar todas');
    t.clicar('Aceitar', t.div.querySelector('[aria-label="Mudanças selecionadas"]') as HTMLElement);
    expect(t.div.querySelector('[role="status"]')?.textContent).toContain('1 mudança não foi aceita');
    expect(t.div.textContent).toContain('1 selecionada');
    t.clicar('Fechar');
    expect(t.fechou).toHaveBeenCalled();
    act(() => t.root.unmount());
    expect(Object.values(lerComparacao('x')?.decisoes ?? {}).map((d) => d.decisao)).toEqual(['aceita', 'aceita']);
    const de = abrir([{ planoId: 'x', hoje, propostas: [] }], hoje);
    expect(de.div.textContent).toContain('2 aceitas, 1 sem decisão');
    act(() => de.root.unmount());
  });

  it('duas propostas: escolhe por campo, aplica, e a devolutiva diz o que houve com cada uma', () => {
    const hoje = lerExemplo();
    const bia = lerExemplo();
    regraDe(bia, 'e-b1b2').trigger = { tipo: 'P', peticaoTipoIds: ['35', '52'] };
    const t = abrir(
      [{ planoId: 'x', hoje, propostas: [{ id: 'p1', autor: 'Ana', plano: proposta() }, { id: 'p2', autor: 'Bia', plano: bia }] }],
      hoje,
    );
    expect(t.painel().textContent).toContain('2 versões diferentes');
    expect(t.botao('Aceitar', t.painel()).disabled).toBe(true);
    const juntar = [...t.painel().querySelectorAll('label')].find((l) => l.textContent?.startsWith('Juntar todas'));
    act(() => juntar?.querySelector('input')?.click());
    expect(t.painel().textContent).toContain('Como fica');
    t.clicar('Aceitar', t.painel());
    t.clicar('Aplicar no plano (1)');
    const depois = t.aplicou.mock.calls[0]?.[2] as Plano;
    expect(regraDe(depois, 'e-b1b2').trigger).toMatchObject({ peticaoTipoIds: ['35', '65', '52'] });
    const textos = [...t.div.querySelectorAll('pre')].map((x) => x.textContent ?? '');
    expect(textos[0]).toMatch(/Aceitas:\n- Regra de ATP[^]*Ainda sem decisão:/);
    expect(textos[1]).toMatch(/Aceitas:/);
    expect(textos[1]).not.toMatch(/Ainda sem decisão/);
    expect(t.div.textContent).toContain('2 mudanças propostas');
    t.clicar('Fechar');
    act(() => t.root.unmount());
    // Desfazer devolve o que foi aplicado, com a decisão de antes.
    reabrirAplicadas('x');
    const de = abrir([{ planoId: 'x', hoje, propostas: [] }], hoje);
    expect(de.div.textContent).toContain('1 aceita, 2 sem decisão');
    act(() => de.root.unmount());
  });
});
