import type { CombatAction, CombatInput } from './CombatInput';
import type { HeroStatus } from './CombatHUD';
import { PAD_ICONS, PAD_LABELS, type PadButton } from './touchIcons';

type ActionButton = 'jump' | 'attack' | 'special' | 'dodge' | 'combo';
const ACTION_BUTTONS: ActionButton[] = ['combo', 'special', 'dodge', 'jump', 'attack'];
const DIRS: CombatAction[] = ['left', 'right', 'down'];

const button = (b: PadButton, tag: 'div' | 'button' = 'div') =>
  `<${tag} class="tp-btn tp-${b}" data-act="${b}" aria-label="${PAD_LABELS[b]}"${tag === 'button' ? ' type="button"' : ''}>
    <span class="tp-ring"></span>${PAD_ICONS[b]}<small>${PAD_LABELS[b]}</small>
  </${tag}>`;

/**
 * Controles na tela da luta (celular): à esquerda ◀ ▶ e ▼, à direita os botões
 * de ação (Pular, Ataque, Insano, Esquiva e Combo) e a pausa no canto.
 * Multitoque por `pointerId`: dá para andar e bater ao mesmo tempo.
 * Segurar = `held`; soltar, sair ou cancelar = solta a ação.
 */
export class TouchCombatPad {
  readonly root: HTMLDivElement;
  private input: CombatInput;
  private move: HTMLElement;
  /** Ação de cada dedo na tela. */
  private touches = new Map<number, CombatAction>();
  private active = new Set<CombatAction>();
  private els = new Map<string, HTMLElement>();
  private shown = false;
  private dodgeMax = 0.65;
  private last = '';

  constructor(container: HTMLElement, input: CombatInput, before: Element | null = null) {
    this.input = input;
    this.root = document.createElement('div');
    this.root.className = 'tp';
    this.root.innerHTML = `
      <div class="tp-move">
        ${button('left')}${button('right')}${button('down')}
      </div>
      <div class="tp-actions">${ACTION_BUTTONS.map((b) => button(b)).join('')}</div>
      ${button('pause', 'button')}`;
    container.insertBefore(this.root, before);
    for (const el of this.root.querySelectorAll<HTMLElement>('[data-act]')) this.els.set(el.dataset.act!, el);
    this.move = this.root.querySelector('.tp-move')!;

    // Direcional: um dedo só, que pode deslizar entre ◀ ▶ ▼
    this.move.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.move.setPointerCapture?.(e.pointerId);
      this.setTouch(e.pointerId, this.dirAt(e.clientX, e.clientY));
    });
    this.move.addEventListener('pointermove', (e) => {
      if (this.touches.has(e.pointerId)) this.setTouch(e.pointerId, this.dirAt(e.clientX, e.clientY));
    });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
      this.move.addEventListener(type, (e) => this.setTouch(e.pointerId, null));
    }

    // Botões de ação: cada dedo aperta um botão
    for (const b of [...ACTION_BUTTONS, 'pause' as const]) {
      const el = this.els.get(b)!;
      el.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.setTouch(e.pointerId, b);
      });
      for (const type of ['pointerup', 'pointercancel', 'pointerleave'] as const) {
        el.addEventListener(type, (e) => {
          if (this.touches.get(e.pointerId) === b) this.setTouch(e.pointerId, null);
        });
      }
    }
    this.root.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('blur', this.releaseAll);
    document.addEventListener('visibilitychange', this.releaseAll);
  }

  /** Qual direção está sob o dedo (fora dos botões, vale o lado do direcional). */
  private dirAt(x: number, y: number): CombatAction {
    const hit = document.elementFromPoint(x, y)?.closest<HTMLElement>('.tp-move [data-act]');
    const act = hit?.dataset.act as CombatAction | undefined;
    if (act && DIRS.includes(act)) return act;
    const r = this.move.getBoundingClientRect();
    return x < r.left + r.width / 2 ? 'left' : 'right';
  }

  private setTouch(id: number, act: CombatAction | null): void {
    const prev = this.touches.get(id) ?? null;
    if (prev === act) return;
    if (act) this.touches.set(id, act);
    else this.touches.delete(id);
    this.sync(act !== null);
  }

  /** Aplica no CombatInput só o que mudou (vários dedos podem segurar a mesma ação). */
  private sync(pressedSomething: boolean): void {
    const next = new Set(this.touches.values());
    for (const a of this.active) {
      if (!next.has(a)) {
        this.input.release(a);
        this.els.get(a)?.classList.remove('on');
      }
    }
    let fresh = false;
    for (const a of next) {
      if (!this.active.has(a)) {
        this.input.press(a);
        this.els.get(a)?.classList.add('on');
        fresh = true;
      }
    }
    this.active = next;
    if (fresh && pressedSomething) navigator.vibrate?.(10);
  }

  private releaseAll = (): void => {
    this.touches.clear();
    this.sync(false);
  };

  /** Mostra o pad só durante a luta (some na introdução, na pausa e nos resultados). */
  setVisible(on: boolean): void {
    if (on === this.shown) return;
    this.shown = on;
    this.root.classList.toggle('visible', on);
    if (!on) this.releaseAll();
  }

  /** Energia, recarga da esquiva e combo disponível. */
  update(h: HeroStatus, live: boolean): void {
    this.setVisible(live);
    if (!live) return;
    this.dodgeMax = Math.max(this.dodgeMax, h.dodgeCooldown);
    const energy = Math.round((h.energy / h.maxEnergy) * 100);
    const cd = Math.round((h.dodgeCooldown / this.dodgeMax) * 100);
    const key = `${energy}|${cd}|${h.specialReady}|${h.comboReady}`;
    if (key === this.last) return;
    this.last = key;
    const special = this.els.get('special')!;
    special.style.setProperty('--fill', String(Math.min(1, h.energy / h.specialCost)));
    special.classList.toggle('ready', h.specialReady);
    const dodge = this.els.get('dodge')!;
    dodge.style.setProperty('--cd', String(cd / 100));
    dodge.classList.toggle('cooling', cd > 0);
    const combo = this.els.get('combo')!;
    combo.hidden = h.comboReady === null;
    combo.style.setProperty('--fill', String(energy / 100));
    combo.classList.toggle('ready', !!h.comboReady);
  }

  dispose(): void {
    this.releaseAll();
    window.removeEventListener('blur', this.releaseAll);
    document.removeEventListener('visibilitychange', this.releaseAll);
    this.root.remove();
  }
}
