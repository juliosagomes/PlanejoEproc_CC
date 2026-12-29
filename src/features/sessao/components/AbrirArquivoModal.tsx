import { useId, useState } from 'react';
import {
  mesmoNomeDeUnidade,
  nomeSugerido,
  type OrigemArquivo,
  type Plano,
} from '@/domain';
import { cn } from '@/utils/cn';
import { nomeDaUnidade } from '@/infra/storage';
import { useSessaoStore } from '../store';
import { Janela } from './Janela';

export interface ArquivoRecebido {
  nomeArquivo: string;
  planos: Plano[];
  origem?: OrigemArquivo | undefined;
}

interface AbrirArquivoModalProps {
  arquivo: ArquivoRecebido;
  unidadeAberta: string | null;
  onFechar: () => void;
  /** Os planos entraram; a lista do cabeçalho precisa ser relida. */
  onRecebido: () => void;
}

const PRINCIPAL = 'principal';

/**
 * Um arquivo com vários planos não se mistura sozinho com os daqui
 * (decisoes.md#D-56): a pessoa diz para onde eles vão, e o padrão é à parte.
 */
export function AbrirArquivoModal({ arquivo, unidadeAberta, onFechar, onRecebido }: AbrirArquivoModalProps) {
  const registro = useSessaoStore((s) => s.unidades);
  const criarUnidade = useSessaoStore((s) => s.criarUnidade);
  const receberPlanos = useSessaoStore((s) => s.receberPlanos);
  const ids = [null, ...registro.itens.map((u) => u.id)];
  const nomes = ids.map((id) => nomeDaUnidade(id, registro));
  const sugestao = nomeSugerido(arquivo.origem, arquivo.nomeArquivo);

  const [marcados, setMarcados] = useState(() => arquivo.planos.map(() => true));
  const [destino, setDestino] = useState<'nova' | 'existente'>('nova');
  const [nome, setNome] = useState(() => {
    let livre = sugestao;
    for (let i = 2; nomes.some((n) => mesmoNomeDeUnidade(n, livre)); i++) livre = `${sugestao} (${i})`;
    return livre;
  });
  const [alvo, setAlvo] = useState(unidadeAberta ?? PRINCIPAL);
  const [erro, setErro] = useState(false);
  const campo = useId();

  const escolhidos = arquivo.planos.filter((_, i) => marcados[i]);
  const repetido = nomes.some((n) => mesmoNomeDeUnidade(n, nome));
  const valido = escolhidos.length > 0 && (destino === 'existente' || (nome.trim() !== '' && !repetido));

  const confirmar = () => {
    if (!valido) return;
    if (destino === 'nova') {
      if (!criarUnidade(nome.trim(), escolhidos)) {
        setErro(true);
        return;
      }
    } else {
      receberPlanos(alvo === PRINCIPAL ? null : alvo, escolhidos, sugestao);
    }
    onRecebido();
    onFechar();
  };

  const quantos = escolhidos.length === 1 ? '1 plano' : `${escolhidos.length} planos`;
  return (
    <Janela
      titulo={`Abrir ${arquivo.nomeArquivo}`}
      subtitulo={arquivo.origem?.nome ? `Salvo da unidade "${arquivo.origem.nome}"` : undefined}
      largura={680}
      onFechar={onFechar}
      onConfirmar={confirmar}
      acoes={
        <>
          <button type="button" className="btn btn-ghost" onClick={onFechar}>
            Cancelar
          </button>
          <button type="submit" className="btn btn-primary" disabled={!valido}>
            {destino === 'nova' ? `Abrir ${quantos}` : `Juntar ${quantos}`}
          </button>
        </>
      }
    >
      <div className="grid gap-5 sm:grid-cols-2">
        <fieldset className="border-0 p-0 m-0 min-w-0">
          <legend className="font-semibold text-texto mb-1.5">Planos no arquivo</legend>
          <div className="border border-borda rounded-lg p-1.5 max-h-[300px] overflow-auto scroll">
            {arquivo.planos.map((plano, i) => (
              <label key={i} className="flex items-center gap-2 px-1.5 py-1 cursor-pointer text-texto">
                <input
                  type="checkbox"
                  checked={marcados[i] ?? false}
                  onChange={(e) => setMarcados(marcados.map((m, j) => (j === i ? e.target.checked : m)))}
                />
                <span className="truncate">{plano.planoNome || 'Plano sem título'}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset className="border-0 p-0 m-0 min-w-0 flex flex-col gap-2">
          <legend className="font-semibold text-texto mb-1.5">Para onde vão</legend>
          <Opcao
            marcada={destino === 'nova'}
            onMarcar={() => setDestino('nova')}
            titulo="Unidade nova"
            texto="Ficam à parte, sem se misturar com os seus."
          >
            <input
              className="input"
              aria-label="Nome da unidade nova"
              maxLength={80}
              value={nome}
              onChange={(e) => setNome(e.target.value)}
              aria-invalid={repetido}
              aria-describedby={repetido ? `${campo}-erro` : undefined}
            />
            {repetido && (
              <div id={`${campo}-erro`} role="alert" className="text-aviso mt-1">
                Já existe uma unidade com esse nome.
              </div>
            )}
          </Opcao>
          <Opcao
            marcada={destino === 'existente'}
            onMarcar={() => setDestino('existente')}
            titulo={ids.length > 1 ? 'Unidade que já tenho' : 'Juntar aos meus planos'}
            texto="Entram na lista dela, e os setores do arquivo se somam aos de lá. Nome repetido ganha a origem entre parênteses."
          >
            {ids.length > 1 && (
              <select
                className="input"
                aria-label="Unidade de destino"
                value={alvo}
                onChange={(e) => setAlvo(e.target.value)}
              >
                {ids.map((id, i) => (
                  <option key={id ?? PRINCIPAL} value={id ?? PRINCIPAL}>
                    {nomes[i]}
                    {id === unidadeAberta ? ' (aberta)' : ''}
                  </option>
                ))}
              </select>
            )}
          </Opcao>
        </fieldset>
      </div>
      {erro && (
        <div role="alert" className="text-aviso">
          Não consegui gravar a unidade neste navegador. O arquivo não foi alterado; tente de novo.
        </div>
      )}
    </Janela>
  );
}

interface OpcaoProps {
  marcada: boolean;
  onMarcar: () => void;
  titulo: string;
  texto: string;
  children?: React.ReactNode;
}

function Opcao({ marcada, onMarcar, titulo, texto, children }: OpcaoProps) {
  return (
    <div
      className={cn('border rounded-lg p-2.5', marcada ? 'border-destaque bg-destaque-suave' : 'border-borda')}
    >
      <label className="flex items-start gap-2 cursor-pointer">
        <input type="radio" name="destino-arquivo" className="mt-0.5" checked={marcada} onChange={onMarcar} />
        <span>
          <span className="block font-medium text-texto">{titulo}</span>
          <span className="block text-[11.5px]">{texto}</span>
        </span>
      </label>
      {marcada && children && <div className="mt-2 pl-5">{children}</div>}
    </div>
  );
}
