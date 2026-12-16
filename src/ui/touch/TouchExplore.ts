import './touch.css';
import type { TouchSticks } from './TouchCameraInput';

export interface TouchExploreHooks {
  /** Botão "Usar": mesma ação da tecla E. */
  onUse: () => void;
  /** Botão de pausa. */
  onPause: () => void;
}

/** Raio do joystick (px): até onde o polegar vai do centro. */
const STICK_RADIUS = 58;
/** Zona morta do joystick (fração do raio). */
const DEAD_ZONE = 0.12;

/**
 * Controles na tela para explorar o quarto no celular:
 * - metade esquerda: joystick analógico que aparece onde o dedo toca
 * - metade direita: arrastar para olhar
 * - botão "Usar" quando a mira está num objeto interativo
 * - botão de pausa no canto
 * Joystick e olhar funcionam ao mesmo tempo (cada dedo tem seu pointerId).
 */
export class TouchExplore implements TouchSticks {
  moveX = 0;
  moveY = 0;
  private lookDx = 0;
  private lookDy = 0;

  private root: HTMLDivElement;
  private stick: HTMLDivElement;
  private knob: HTMLDivElement;
  private useBtn: HTMLButtonElement;
  private useLabel: HTMLSpanElement;
  private hints: HTMLDivElement;

  private stickId: number | null = null;
  private stickCenter = { x: 0, y: 0 };
  private lookId: number | null = null;
  private lookLast = { x: 0, y: 0 };
  private visible = false;
  private hooks: TouchExploreHooks;

  constructor(container: HTMLElement, hooks: TouchExploreHooks) {
    this.hooks = hooks;
    this.root = div('tc-layer');
    this.root.innerHTML = `
      <div class="tc-hints">
        <span class="tc-hint tc-hint-move">arraste<br />para andar</span>
        <span class="tc-hint tc-hint-look">arraste<br />para olhar</span>
      </div>
      <div class="tc-stick idle"><div class="tc-knob"></div></div>
      <button class="tc-pause" type="button" aria-label="Pausar"><i></i><i></i></button>
      <button class="tc-use" type="button">
        <span class="tc-use-icon" aria-hidden="true"></span>
        <span class="tc-use-label">Usar</span>
      </button>
      <div class="tc-rotate">Gire o celular para jogar melhor 🔄</div>`;
    container.appendChild(this.root);

    this.stick = this.root.querySelector('.tc-stick')!;
    this.knob = this.root.querySelector('.tc-knob')!;
    this.useBtn = this.root.querySelector('.tc-use')!;
    this.useLabel = this.root.querySelector('.tc-use-label')!;
    this.hints = this.root.querySelector('.tc-hints')!;

    this.root.addEventListener('pointerdown', (e) => this.onDown(e));
    this.root.addEventListener('pointermove', (e) => this.onMove(e));
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
      this.root.addEventListener(type, (e) => this.onUp(e));
    }
    // Sem menu de contexto / lupa ao segurar o dedo
    this.root.addEventListener('contextmenu', (e) => e.preventDefault());

    button(this.useBtn, () => this.hooks.onUse());
    button(this.root.querySelector('.tc-pause')!, () => this.hooks.onPause());
  }

  /** Mostra/esconde todos os controles (some no computador, cutscenes, arena, pausa). */
  setVisible(visible: boolean): void {
    if (visible === this.visible) return;
    this.visible = visible;
    this.root.classList.toggle('visible', visible);
    if (!visible) this.reset();
  }

  /** Rótulo do objeto na mira (ex.: "Usar computador") ou null para esconder o botão. */
  setInteract(label: string | null): void {
    if (label) this.useLabel.textContent = label;
    this.useBtn.classList.toggle('visible', !!label);
  }

  takeLook(): { dx: number; dy: number } {
    const d = { dx: this.lookDx, dy: this.lookDy };
    this.lookDx = this.lookDy = 0;
    return d;
  }

  private reset(): void {
    this.stickId = this.lookId = null;
    this.moveX = this.moveY = 0;
    this.lookDx = this.lookDy = 0;
    this.stick.classList.add('idle');
    this.stick.style.removeProperty('left');
    this.stick.style.removeProperty('top');
    this.knob.style.transform = '';
  }

  private onDown(e: PointerEvent): void {
    if (!this.visible || e.button > 0) return;
    e.preventDefault();
    const leftSide = e.clientX < window.innerWidth / 2;
    if (leftSide && this.stickId === null) {
      this.stickId = e.pointerId;
      // Mantém a base inteira dentro da tela
      const m = STICK_RADIUS + 8;
      const x = clamp(e.clientX, m, window.innerWidth - m);
      const y = clamp(e.clientY, m, window.innerHeight - m);
      this.stickCenter = { x, y };
      this.stick.classList.remove('idle');
      this.stick.style.left = `${x}px`;
      this.stick.style.top = `${y}px`;
      this.updateStick(e.clientX, e.clientY);
      this.hints.classList.add('used-move');
    } else if (this.lookId === null) {
      this.lookId = e.pointerId;
      this.lookLast = { x: e.clientX, y: e.clientY };
      this.hints.classList.add('used-look');
    } else return;
    this.root.setPointerCapture?.(e.pointerId);
  }

  private onMove(e: PointerEvent): void {
    if (e.pointerId === this.stickId) {
      this.updateStick(e.clientX, e.clientY);
    } else if (e.pointerId === this.lookId) {
      this.lookDx += e.clientX - this.lookLast.x;
      this.lookDy += e.clientY - this.lookLast.y;
      this.lookLast = { x: e.clientX, y: e.clientY };
    }
  }

  private onUp(e: PointerEvent): void {
    if (e.pointerId === this.stickId) {
      this.stickId = null;
      this.moveX = this.moveY = 0;
      this.knob.style.transform = '';
      this.stick.classList.add('idle');
      this.stick.style.removeProperty('left');
      this.stick.style.removeProperty('top');
    } else if (e.pointerId === this.lookId) {
      this.lookId = null;
    }
  }

  private updateStick(px: number, py: number): void {
    let dx = px - this.stickCenter.x;
    let dy = py - this.stickCenter.y;
    const dist = Math.hypot(dx, dy);
    if (dist > STICK_RADIUS) {
      dx *= STICK_RADIUS / dist;
      dy *= STICK_RADIUS / dist;
    }
    this.knob.style.transform = `translate(${dx}px, ${dy}px)`;
    const mag = Math.min(1, dist / STICK_RADIUS);
    if (mag < DEAD_ZONE) {
      this.moveX = this.moveY = 0;
      return;
    }
    // Reescala para começar do zero logo após a zona morta
    const k = (mag - DEAD_ZONE) / (1 - DEAD_ZONE) / (mag * STICK_RADIUS);
    this.moveX = dx * k;
    this.moveY = -dy * k;
  }
}

/**
 * Botão de toque: age já no toque (sem esperar o click) e não vaza para o olhar.
 * O click "fantasma" que o navegador gera ao soltar o dedo é cancelado, senão ele
 * cairia na tela que acabou de abrir embaixo do dedo (pausa, computador).
 */
function button(btn: HTMLButtonElement, action: () => void): void {
  btn.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    e.preventDefault();
    action();
  });
  btn.addEventListener('touchend', (e) => e.preventDefault(), { passive: false });
  // Teclado/leitor de tela (click sem ponteiro)
  btn.addEventListener('click', (e) => {
    if (e.detail === 0) action();
  });
}

function div(cls: string): HTMLDivElement {
  const e = document.createElement('div');
  e.className = cls;
  return e;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}
