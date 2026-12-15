/**
 * Barramento de eventos simples e tipado.
 * Permite que sistemas (interação, computador, história, HUD) conversem
 * sem depender diretamente uns dos outros.
 */
import type { StoryFlag } from '../story/StoryState';

export interface GameEvents {
  /** O jogador interagiu com algo. `id` identifica o objeto. */
  interact: { id: string };
  /** Pede ao HUD para exibir uma mensagem curta. */
  toast: { text: string; durationMs?: number };
  /** O jogo começou a capturar o mouse (pointer lock ativo). */
  'pointer:locked': void;
  /** O jogador liberou o mouse (Esc). */
  'pointer:released': void;
  /** A interface do computador foi aberta / fechada. */
  'computer:open': void;
  'computer:close': void;
  /** Uma etapa da história foi alcançada (ver StoryState). */
  'story:flag': { flag: StoryFlag };
  /** O jogador atravessou o portal: a arena digital (Marco 6) começa aqui. */
  'arena:enter': void;
}

type Handler<T> = (payload: T) => void;

export class EventBus {
  private handlers = new Map<keyof GameEvents, Set<Handler<any>>>();

  on<K extends keyof GameEvents>(event: K, handler: Handler<GameEvents[K]>): () => void {
    let set = this.handlers.get(event);
    if (!set) {
      set = new Set();
      this.handlers.set(event, set);
    }
    set.add(handler);
    return () => set!.delete(handler);
  }

  emit<K extends keyof GameEvents>(
    event: K,
    ...payload: GameEvents[K] extends void ? [] : [GameEvents[K]]
  ): void {
    this.handlers.get(event)?.forEach((h) => h(payload[0]));
  }
}
