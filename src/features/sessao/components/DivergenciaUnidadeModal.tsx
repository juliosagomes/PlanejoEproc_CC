import { mesmoNomeDeUnidade } from '@/domain';
import { useUnidadeStore } from '@/features/catalogo/storeUnidade';
import { nomeDaUnidade, unidadeLigadaAoEproc } from '@/infra/storage';
import { useSessaoStore } from '../store';
import { Janela } from './Janela';

/**
 * A aba do Eproc estava noutra unidade (decisoes.md#D-56). O que foi lido
 * ainda não foi gravado em lugar nenhum: a pessoa diz onde.
 */
export function DivergenciaUnidadeModal({ unidadeAberta }: { unidadeAberta: string | null }) {
  const divergencia = useUnidadeStore((s) => s.divergencia);
  const aceitar = useUnidadeStore((s) => s.aceitarDivergencia);
  const descartar = useUnidadeStore((s) => s.resetMensagens);
  const registro = useSessaoStore((s) => s.unidades);
  const entrarUnidade = useSessaoStore((s) => s.entrarUnidade);
  const criarUnidade = useSessaoStore((s) => s.criarUnidade);
  if (!divergencia) return null;

  const { esperada, catalogo } = divergencia;
  const lida = catalogo.unidade;
  const nomeLida = lida.nome ?? lida.sigla;
  const ligada = unidadeLigadaAoEproc(lida.host, lida.sigla);
  const outra = ligada === undefined || ligada === unidadeAberta ? undefined : ligada;

  const guardarNaOutra = () => {
    if (outra !== undefined) entrarUnidade(outra);
    else {
      const nomes = [null, ...registro.itens.map((u) => u.id)].map((id) => nomeDaUnidade(id, registro));
      let nome = nomeLida;
      for (let i = 2; nomes.some((n) => mesmoNomeDeUnidade(n, nome)); i++) nome = `${nomeLida} (${i})`;
      if (!criarUnidade(nome)) return;
    }
    aceitar();
  };

  return (
    <Janela
      titulo="O Eproc está em outra unidade"
      largura={520}
      onFechar={descartar}
      onConfirmar={guardarNaOutra}
      acoes={
        <>
          <button type="button" className="btn btn-ghost" onClick={descartar}>
            Não guardar
          </button>
          <button type="button" className="btn" onClick={aceitar}>
            Guardar aqui mesmo
          </button>
          <button type="submit" className="btn btn-primary" autoFocus>
            {outra !== undefined ? `Guardar em "${nomeDaUnidade(outra, registro)}"` : 'Criar unidade e guardar'}
          </button>
        </>
      }
    >
      <p className="m-0">
        Li <b className="text-texto">{nomeLida}</b>, mas "{nomeDaUnidade(unidadeAberta, registro)}" usa o catálogo de{' '}
        <b className="text-texto">{esperada.nome ?? esperada.sigla}</b>. Nada foi gravado ainda.
      </p>
      <p className="m-0">
        "Guardar aqui mesmo" troca o catálogo da unidade aberta: as sugestões passam a vir de {nomeLida}. Os
        planos não mudam.
      </p>
    </Janela>
  );
}
