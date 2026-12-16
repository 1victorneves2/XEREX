import './touch-combat.css';
import type { CombatAction } from './CombatInput';

/** Botões da luta no celular: ícone e nome curto (usados no pad, na pausa e no cartão de título). */
export type PadButton = Exclude<CombatAction, 'pause'> | 'move' | 'pause';

const svg = (body: string) => `<svg viewBox="0 0 24 24" aria-hidden="true">${body}</svg>`;

export const PAD_ICONS: Record<PadButton, string> = {
  left: svg('<path d="M15.5 4.5 7 12l8.5 7.5z" fill="currentColor"/>'),
  right: svg('<path d="M8.5 4.5 17 12l-8.5 7.5z" fill="currentColor"/>'),
  move: svg('<path d="M9.5 6 3 12l6.5 6zM14.5 6 21 12l-6.5 6z" fill="currentColor"/>'),
  down: svg('<path d="M4.5 8.5 12 17l7.5-8.5z" fill="currentColor"/>'),
  jump: svg('<path d="m5 12.5 7-7 7 7M5 19l7-7 7 7" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>'),
  attack: svg('<path d="m12 1.8 2.3 6.4 6.6-1.4-4.6 5 4.6 5.1-6.6-1.4L12 22l-2.3-6.5-6.6 1.4 4.6-5.1-4.6-5 6.6 1.4z" fill="currentColor"/>'),
  special: svg('<path d="M13.5 1.5 4 13.5h6.6L9.5 22.5 20 9.6h-6.7z" fill="currentColor"/>'),
  dodge: svg('<path d="M2.5 7.5h8M1.5 12h9M2.5 16.5h8" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><path d="M13 4.5 21 12l-8 7.5z" fill="currentColor"/>'),
  combo: svg('<path d="M12 2.5 14 9l6.5-1.2L16 12l4.5 4.2L14 15l-2 6.5L10 15l-6.5 1.2L8 12 3.5 7.8 10 9z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><text x="12" y="15.4" text-anchor="middle" font-size="9" font-weight="700" fill="currentColor" font-family="Chakra Petch, sans-serif">G</text>'),
  pause: svg('<path d="M7 5h3.4v14H7zM13.6 5H17v14h-3.4z" fill="currentColor"/>'),
};

export const PAD_LABELS: Record<PadButton, string> = {
  left: 'Esquerda',
  right: 'Direita',
  move: 'Mover',
  down: 'Descer',
  jump: 'Pular',
  attack: 'Ataque',
  special: 'Insano',
  dodge: 'Esquiva',
  combo: 'Combo',
  pause: 'Pausa',
};

/** Ícone pequeno de um botão de toque (no lugar de <kbd> nas dicas). */
export function padChip(b: PadButton): string {
  return `<span class="tp-chip tpc-${b}">${PAD_ICONS[b]}</span>`;
}
