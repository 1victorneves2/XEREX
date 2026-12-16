/** Ações do combate (seção 19 do documento mestre). */
export type CombatAction = 'left' | 'right' | 'down' | 'jump' | 'attack' | 'special' | 'dodge' | 'combo' | 'pause';

const BINDINGS: Record<string, CombatAction> = {
  KeyA: 'left',
  ArrowLeft: 'left',
  KeyD: 'right',
  ArrowRight: 'right',
  Space: 'jump',
  KeyW: 'jump',
  ArrowUp: 'jump',
  KeyJ: 'attack',
  KeyK: 'special',
  KeyL: 'dodge',
  KeyG: 'combo',
  KeyS: 'down',
  ArrowDown: 'down',
  Escape: 'pause',
};

/**
 * Entrada da luta (teclado e botões de toque): estado "segurando" e "apertou neste quadro".
 * Os toques ficam guardados por alguns quadros (buffer), para o golpe
 * não se perder se o jogador apertar um pouco antes da hora.
 */
export class CombatInput {
  private down = new Set<CombatAction>();
  /** Ações seguradas pelos botões na tela (celular). */
  private virtual = new Set<CombatAction>();
  private buffered = new Map<CombatAction, number>();
  private onKeyDown = (e: KeyboardEvent) => {
    const a = BINDINGS[e.code];
    if (!a) return;
    e.preventDefault();
    if (!this.down.has(a)) this.buffered.set(a, 0.15);
    this.down.add(a);
  };
  private onKeyUp = (e: KeyboardEvent) => {
    const a = BINDINGS[e.code];
    if (a) this.down.delete(a);
  };
  private onBlur = () => {
    this.down.clear();
    this.virtual.clear();
  };
  enabled = true;

  constructor() {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
  }

  held(a: CombatAction): boolean {
    return this.enabled && (this.down.has(a) || this.virtual.has(a));
  }

  /** Botão virtual apertado (controles de toque): mesmo estado e buffer do teclado. */
  press(a: CombatAction): void {
    if (!this.down.has(a) && !this.virtual.has(a)) this.buffered.set(a, 0.15);
    this.virtual.add(a);
  }

  /** Botão virtual solto. */
  release(a: CombatAction): void {
    this.virtual.delete(a);
  }

  /** Solta todos os botões virtuais (o pad sumiu ou a tela perdeu o foco). */
  releaseAll(): void {
    this.virtual.clear();
  }

  /** Consome um toque recente da ação (true uma única vez por toque). */
  pressed(a: CombatAction): boolean {
    if (!this.enabled || !this.buffered.has(a)) return false;
    this.buffered.delete(a);
    return true;
  }

  /** Direção horizontal: -1, 0 ou 1. */
  axis(): number {
    return (this.held('right') ? 1 : 0) - (this.held('left') ? 1 : 0);
  }

  /** Envelhece o buffer; chamado uma vez por quadro. */
  update(dt: number): void {
    for (const [a, t] of this.buffered) {
      if (t - dt <= 0) this.buffered.delete(a);
      else this.buffered.set(a, t - dt);
    }
  }

  clear(): void {
    this.buffered.clear();
  }

  dispose(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
  }
}
