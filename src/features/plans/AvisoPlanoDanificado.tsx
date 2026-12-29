import { Icon } from '@/components/Icon';
import { useJanela } from '@/components/useJanela';
import { lerCopiaDanificada, type PlanoDanificado } from '@/infra/storage';
import { downloadTexto, hojeIso, safeFileName } from '@/utils/download';

interface AvisoPlanoDanificadoProps {
  danificados: readonly PlanoDanificado[];
  onDispensar: () => void;
}

/**
 * Um plano gravado que não pôde ser lido abre como quadro vazio, igual a uma
 * instalação nova. Este aviso diz o que houve e entrega a cópia guardada, com o
 * texto original.
 *
 * Fechar só tira o aviso: a cópia continua no navegador.
 */
export function AvisoPlanoDanificado({ danificados, onDispensar }: AvisoPlanoDanificadoProps) {
  const aberto = danificados.length > 0;
  // Sem Esc: é o único lugar que entrega a cópia, e uma tecla não pode levá-lo.
  const janelaRef = useJanela(aberto, undefined);
  if (!aberto) return null;

  const varios = danificados.length > 1;
  const baixar = (d: PlanoDanificado) => {
    const texto = lerCopiaDanificada(d.copiaKey);
    if (texto === null) {
      window.alert('A cópia não está mais guardada neste navegador.');
      return;
    }
    downloadTexto(`${safeFileName(d.nome || 'plano', 'plano')}-danificado-${hojeIso()}.json`, texto);
  };

  return (
    <>
      <div className="scrim no-print" />
      <div
        ref={janelaRef}
        className="modal"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="titulo-plano-danificado"
        style={{ width: 'min(480px, 92vw)' }}
      >
        <div className="px-5 pt-4 pb-3" style={{ borderBottom: '1px solid var(--borda)' }}>
          <div id="titulo-plano-danificado" className="text-[14.5px] font-semibold">
            {varios ? `Não consegui ler ${danificados.length} planos` : 'Não consegui ler um plano'}
          </div>
        </div>
        <div className="px-5 py-4 flex flex-col gap-3 overflow-auto text-[13px] leading-relaxed">
          <p className="m-0">
            {varios ? 'Os dados gravados estão danificados' : 'O que estava gravado está danificado'}, e por isso o
            quadro abre vazio. Guardei uma cópia do conteúdo original neste navegador. Baixe-a antes de
            continuar: com ela, dá para tentar recuperar o plano.
          </p>
          <ul className="flex flex-col gap-2 m-0 p-0 list-none">
            {danificados.map((d) => (
              <li key={d.copiaKey} className="flex items-center gap-3">
                <span className="flex-1 min-w-0 truncate font-medium">{d.nome || 'Plano sem nome'}</span>
                <button type="button" className="btn btn-sm" onClick={() => baixar(d)}>
                  <Icon.Download /> Baixar a cópia
                </button>
              </li>
            ))}
          </ul>
        </div>
        <div className="px-5 py-3 flex justify-end" style={{ borderTop: '1px solid var(--borda)' }}>
          <button type="button" className="btn btn-primary" onClick={onDispensar}>
            Entendi
          </button>
        </div>
      </div>
    </>
  );
}
