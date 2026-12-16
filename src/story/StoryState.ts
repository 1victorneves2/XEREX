import type { EventBus } from '../core/EventBus';

/**
 * Marcos da campanha alcançados pelo jogador.
 * Os próximos marcos (diálogos, pistas, revelação) reagem a estas flags.
 */
export type StoryFlag =
  /** Abriu o computador pela primeira vez. */
  | 'computerOpened'
  /** Abriu o Gerenciador de Tarefas. */
  | 'taskManagerOpened'
  /** Selecionou o processo XEREX (28 GB) — dispara o glitch 1. */
  | 'xerexFound'
  /** Tentou finalizar o XEREX e foi impedido. */
  | 'xerexKillAttempted';

/** Estado da campanha em memória, durante a sessão (persistência fica fora do MVP). */
export class StoryState {
  private flags = new Set<StoryFlag>();
  private bus: EventBus;

  constructor(bus: EventBus) {
    this.bus = bus;
  }

  has(flag: StoryFlag): boolean {
    return this.flags.has(flag);
  }

  /** Marca a flag; emite `story:flag` apenas na primeira vez. Retorna true se era nova. */
  set(flag: StoryFlag): boolean {
    if (this.flags.has(flag)) return false;
    this.flags.add(flag);
    this.bus.emit('story:flag', { flag });
    return true;
  }
}
