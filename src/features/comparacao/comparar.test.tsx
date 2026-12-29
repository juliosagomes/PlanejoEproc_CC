import { act } from 'react-dom/test-utils';
import { createRoot } from 'react-dom/client';
import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { compararPlanos, type Plano } from '@/domain';
import { PlanoSchema, registrarEnvio, setEscopo } from '@/infra/storage';
import { CompararModal } from './components/CompararModal';
import { lerPlanosDoArquivo, parearPlanos } from './parear';
import { centroDoLugar, lugarDaMudanca, planoMarcado, tracosDoQuadro } from './quadro';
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
    const lados = { hoje, proposta: nova };
    const { mudancas } = compararPlanos(lados);
    const marcado = planoMarcado(lados, mudancas);
    const t = tracosDoQuadro(lados, mudancas, marcado);
    expect(marcado.edges).toHaveLength(hoje.edges.length);
    expect(t.get('e-a1a3')).toBe('sai');
    expect(t.get('e-b1b2')).toBe('muda');
    expect(t.size).toBe(3);
    for (const m of mudancas) expect(centroDoLugar(marcado, lugarDaMudanca(m))).not.toBeNull();
  });
});

describe('CompararModal', () => {
  it('usa a cópia salva como base e separa o que os dois lados mexeram', () => {
    registrarEnvio('x', lerExemplo());
    const hoje = lerExemplo();
    regraDe(hoje, 'e-b1b2').trigger = { tipo: 'P', peticaoTipoIds: ['35', '52'] };
    const fechou = vi.fn();
    const div = document.createElement('div');
    document.body.append(div);
    const root = createRoot(div);
    act(() => root.render(<CompararModal nomeArquivo="volta.json" pares={[{ planoId: 'x', hoje, proposta: proposta() }]} onFechar={fechou} />));
    expect(div.textContent).toContain('3 mudanças propostas');
    const botao = (nome: string) =>
      [...div.querySelectorAll('button')].find((b) => b.textContent?.trim() === nome) ?? expect.fail(nome);
    act(() => botao('Em lista').click());
    expect(div.textContent).toContain('Você também mexeu (1)');
    expect(div.querySelector('.tabela-mudanca')?.textContent).toContain('Na cópia salva');
    // Em lote, a que você também mexeu fica de fora e continua marcada.
    act(() => botao('Marcar todas').click());
    act(() => botao('Aceitar').click());
    expect(div.querySelector('[role="status"]')?.textContent).toContain('1 mudança não foi aceita');
    expect(div.textContent).toContain('1 selecionada');
    const confirmar = vi.spyOn(window, 'confirm').mockReturnValue(false);
    act(() => botao('Fechar').click());
    expect(fechou).not.toHaveBeenCalled();
    confirmar.mockReturnValue(true);
    const base = div.querySelector('select');
    act(() => {
      if (!base) return;
      base.value = 'hoje';
      base.dispatchEvent(new Event('change', { bubbles: true }));
    });
    expect(div.textContent).not.toContain('Você também mexeu');
    act(() => root.unmount());
  });
});
