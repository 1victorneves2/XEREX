import type { EventBus } from '../core/EventBus';

/**
 * Marcos da campanha alcançados pelo jogador.
 * Os sistemas (diálogos, pistas, dicas) reagem a estas flags.
 */
export type StoryFlag =
  // Ato 1 — 28 GB?!
  | 'computerOpened'
  | 'taskManagerOpened'
  /** Selecionou o processo SHEREX (28 GB) — glitch 1. */
  | 'sherexFound'
  /** Tentou finalizar o SHEREX e foi impedido. */
  | 'sherexKillAttempted'
  /** Grok mandou o primeiro alerta. */
  | 'grokContacted'
  // Ato 2 — A defesa do Craude
  /** Craude adulterou a mensagem do Grok — glitch 2. */
  | 'messageTampered'
  // Ato 3 — A investigação do Grok
  | 'explorerOpened'
  | 'hiddenFilesShown'
  /** Leu o log de atividade do SHEREX (pista 2). */
  | 'activityLogRead'
  /** Abriu transferencias.dat (pista 3) — glitch 3: GRINGO_TOKEN. */
  | 'transferFileRead'
  /** Fim do Marco 4: a investigação apontou para GRINGO_TOKEN. */
  | 'investigationComplete'
  // Ato 4 — A conspiração
  /** Grok descobriu que a conversa apagada está na Lixeira. */
  | 'trashUnlocked'
  /** Leu a conversa recuperada entre Craude e Sherex (pista 4). */
  | 'recoveredChatRead'
  /** Craude e Sherex se entregaram ("Sherex... acho que ele descobriu."). */
  | 'partnershipRevealed'
  /** O bloco final começou a ser enviado e o comprovante apareceu em Downloads. */
  | 'receiptAvailable'
  /** Leu o comprovante final (pista 5). */
  | 'receiptRead'
  /** Gringo entrou na conversa. */
  | 'gringoArrived'
  // Ato 5 — A batalha dos 28 GB (transição)
  /** Os vilões fugiram para dentro da transferência e o sistema entra em colapso. */
  | 'systemCollapse'
  /** Grok abriu o portal e chamou o Elgato: fim do Marco 5. */
  | 'portalOpened';

/** Estado da campanha em memória, durante a sessão (persistência fica fora do MVP). */
export class StoryState {
  private flags = new Set<StoryFlag>();
  private waiters = new Map<StoryFlag, (() => void)[]>();
  private bus: EventBus;
  private listeners = new Set<(flag: StoryFlag) => void>();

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
    this.listeners.forEach((fn) => fn(flag));
    this.waiters.get(flag)?.forEach((resolve) => resolve());
    this.waiters.delete(flag);
    return true;
  }

  /** Avisa a cada flag nova. */
  onSet(fn: (flag: StoryFlag) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  /** Resolve quando a flag for marcada (imediatamente, se já estiver). */
  waitFor(flag: StoryFlag): Promise<void> {
    if (this.flags.has(flag)) return Promise.resolve();
    return new Promise((resolve) => {
      const list = this.waiters.get(flag) ?? [];
      list.push(resolve);
      this.waiters.set(flag, list);
    });
  }
}
