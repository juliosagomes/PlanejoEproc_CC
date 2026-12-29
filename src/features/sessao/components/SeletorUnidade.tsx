import { useState } from 'react';
import { Icon } from '@/components/Icon';
import { ItemMenu, MenuSuspenso, SeparadorMenu, TituloMenu } from '@/components/MenuSuspenso';
import { contarPlanosDaUnidade, nomeDaUnidade } from '@/infra/storage';
import { cn } from '@/utils/cn';
import { LOTACAO_DISPONIVEL } from '@/infra/sync/config';
import { useSessaoStore } from '../store';
import { ApagarUnidadeModal } from './ApagarUnidadeModal';
import { NomeUnidadeModal } from './NomeUnidadeModal';

type Dialogo = 'nova' | 'renomear' | 'apagar' | null;

/**
 * Qual unidade do modo local está aberta, e a troca (decisoes.md#D-56). Quem
 * tem uma só continua vendo "Modo local".
 */
export function SeletorUnidade({ unidadeId, onSair }: { unidadeId: string | null; onSair: () => void }) {
  const registro = useSessaoStore((s) => s.unidades);
  const entrarUnidade = useSessaoStore((s) => s.entrarUnidade);
  const criarUnidade = useSessaoStore((s) => s.criarUnidade);
  const renomear = useSessaoStore((s) => s.renomearUnidadeLocal);
  const excluir = useSessaoStore((s) => s.excluirUnidadeLocal);
  const [dialogo, setDialogo] = useState<Dialogo>(null);

  const varias = registro.itens.length > 0;
  const nome = nomeDaUnidade(unidadeId, registro);
  const rotulo = varias || registro.nomePrincipal ? nome : 'Modo local';
  const ids = [null, ...registro.itens.map((u) => u.id)];
  const nomes = ids.map((id) => nomeDaUnidade(id, registro));
  const fechar = () => setDialogo(null);

  return (
    <>
      <MenuSuspenso
        className="btn btn-sm seletor-unidade"
        largura={300}
        title={varias ? `Unidade: ${nome}. Trocar de unidade` : 'Planos guardados só neste navegador'}
        gatilho={
          <>
            {varias ? <Icon.Predio /> : <Icon.Cadeado />}
            <span className="truncate">{rotulo}</span>
            <Icon.ChevronDown />
          </>
        }
      >
        {varias ? (
          <>
            <TituloMenu>Unidades</TituloMenu>
            <div className="max-h-[45vh] overflow-auto scroll">
              {ids.map((id, i) => (
                <LinhaUnidade
                  key={id ?? 'principal'}
                  id={id}
                  nome={nomes[i] ?? ''}
                  aberta={id === unidadeId}
                  onAbrir={() => id !== unidadeId && entrarUnidade(id)}
                />
              ))}
            </div>
          </>
        ) : (
          <div className="px-2.5 py-1.5 text-[11.5px] text-texto-3 leading-snug" role="presentation">
            Os planos ficam só neste navegador. Nenhuma conexão é usada.
          </div>
        )}
        <SeparadorMenu />
        <ItemMenu
          icone={<Icon.Plus />}
          rotulo="Nova unidade…"
          descricao={varias ? undefined : 'Para separar planos de outra vara, com setores e painel próprios'}
          onSelect={() => setDialogo('nova')}
        />
        {varias && (
          <ItemMenu
            icone={<Icon.Pencil />}
            rotulo={`Renomear "${nome}"…`}
            onSelect={() => setDialogo('renomear')}
          />
        )}
        {unidadeId !== null && (
          <ItemMenu
            icone={<Icon.Trash />}
            rotulo={`Apagar "${nome}"…`}
            onSelect={() => setDialogo('apagar')}
          />
        )}
        <SeparadorMenu />
        <ItemMenu
          icone={<Icon.Logout />}
          rotulo={LOTACAO_DISPONIVEL ? 'Trocar de lotação' : 'Voltar à tela de entrada'}
          onSelect={onSair}
        />
      </MenuSuspenso>

      {dialogo === 'nova' && (
        <NomeUnidadeModal
          titulo="Nova unidade"
          explicacao="Começa vazia, com planos, setores, painel, mapas e catálogo próprios."
          confirmar="Criar unidade"
          inicial=""
          ocupados={nomes}
          onFechar={fechar}
          onConfirmar={(n) => {
            fechar();
            criarUnidade(n);
          }}
        />
      )}
      {dialogo === 'renomear' && (
        <NomeUnidadeModal
          titulo="Renomear unidade"
          explicacao="Muda só o nome aqui no PlanejoEproc. Nada muda no Eproc."
          confirmar="Renomear"
          inicial={nome}
          ocupados={nomes.filter((n) => n !== nome)}
          onFechar={fechar}
          onConfirmar={(n) => {
            renomear(unidadeId, n);
            fechar();
          }}
        />
      )}
      {dialogo === 'apagar' && unidadeId !== null && (
        <ApagarUnidadeModal
          id={unidadeId}
          nome={nome}
          onFechar={fechar}
          onApagar={() => {
            fechar();
            excluir(unidadeId);
          }}
        />
      )}
    </>
  );
}

interface LinhaUnidadeProps {
  id: string | null;
  nome: string;
  aberta: boolean;
  onAbrir: () => void;
}

/** Montada só com o menu aberto, então a contagem é lida na hora. */
function LinhaUnidade({ id, nome, aberta, onAbrir }: LinhaUnidadeProps) {
  const total = contarPlanosDaUnidade(id);
  return (
    <div className="flex items-center">
      <div className="flex-1 min-w-0">
        <ItemMenu
          icone={
            <span
              className={cn('block w-1.5 h-1.5 mt-1 rounded-full', aberta ? 'bg-destaque' : 'bg-transparent')}
              aria-hidden
            />
          }
          rotulo={
            <>
              {nome}
              {aberta && <span className="sr-only"> (aberta)</span>}
            </>
          }
          descricao={total === 1 ? '1 plano' : `${total} planos`}
          onSelect={onAbrir}
        />
      </div>
      {!aberta && (
        <button
          type="button"
          role="menuitem"
          className="btn btn-sm btn-icon btn-ghost flex-shrink-0"
          title="Abrir em outra aba do navegador"
          aria-label={`Abrir ${nome} em outra aba do navegador`}
          onClick={() => window.open(`${window.location.pathname}#unidade=${id ?? 'principal'}`, '_blank')}
        >
          <Icon.Share />
        </button>
      )}
    </div>
  );
}
