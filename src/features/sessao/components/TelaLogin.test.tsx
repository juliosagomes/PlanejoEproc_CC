import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { MenuEntrada } from './TelaLogin';

const nada = () => {};

function render(lotacaoDisponivel: boolean): string {
  return renderToStaticMarkup(
    <MenuEntrada
      lotacoes={[]}
      lotacaoDisponivel={lotacaoDisponivel}
      entrando={false}
      onEntrarLotacao={nada}
      onEsquecer={nada}
      onIrParaCodigo={nada}
      onIrParaCriar={nada}
      onModoLocal={nada}
    />,
  );
}

describe('MenuEntrada (D-48)', () => {
  it('sem lotação, os dois botões de lotação ficam desligados e marcados "Em breve"', () => {
    const html = render(false);
    expect(html.match(/Em breve/g)).toHaveLength(2);
    expect(html.match(/disabled=""/g)).toHaveLength(2);
    // O modo local vem primeiro e é o botão principal.
    expect(html.indexOf('Abrir modo local')).toBeLessThan(html.indexOf('Entrar com código'));
    expect(html).toContain('btn btn-primary');
  });

  it('com lotação, nada fica desligado', () => {
    const html = render(true);
    expect(html).not.toContain('Em breve');
    expect(html).not.toContain('disabled=""');
  });
});
