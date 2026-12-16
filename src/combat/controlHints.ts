import { IS_TOUCH } from '../ui/touch/device';

/** Escolhe o texto do PC (teclas) ou do celular (botões na tela). */
export const byDevice = (pc: string, touch: string): string => (IS_TOUCH ? touch : pc);
