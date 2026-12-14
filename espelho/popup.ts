/**
 * Popup do espelho: o mesmo `src/extension/popup/main.tsx`, conversando com o
 * mesmo `background.ts` da extensão, carregado nesta página. As mensagens do
 * popup chegam ao worker pelo `runtime.sendMessage` falso.
 */
import './instalar';
import '@/extension/background';
import '@/extension/popup/main';
