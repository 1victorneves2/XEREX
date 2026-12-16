import type { EventBus } from '../core/EventBus';
import { IS_TOUCH } from './touch/device';

const PLAY_TEXT = IS_TOUCH ? 'Toque para jogar' : 'Clique para jogar';

/** Legenda de controles da tela de início/pausa (teclado ou toque). */
const KEYS_HTML = IS_TOUCH
  ? `<ul class="hud-keys hud-keys-touch">
      <li><span class="hud-ico hud-ico-stick" aria-hidden="true"></span> joystick: andar</li>
      <li><span class="hud-ico hud-ico-drag" aria-hidden="true"></span> arraste: olhar</li>
      <li><span class="hud-ico hud-ico-use" aria-hidden="true"></span> Usar: interagir</li>
      <li><span class="hud-ico hud-ico-pause" aria-hidden="true"></span> pausar</li>
    </ul>
    <p class="hud-rotate">Gire o celular para jogar melhor 🔄</p>`
  : `<ul class="hud-keys">
      <li><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> mover</li>
      <li><kbd>Mouse</kbd> olhar</li>
      <li><kbd>E</kbd> interagir</li>
      <li><kbd>Esc</kbd> pausar</li>
    </ul>`;

/**
 * HUD minimalista em HTML/CSS sobre o canvas:
 * - mira central
 * - indicação de interação "[E] ..."
 * - tela de início/pausa (clique para travar o mouse; no celular, toque para jogar)
 * - mensagens curtas (toast)
 */
export class HUD {
  private root: HTMLDivElement;
  private crosshair: HTMLDivElement;
  private prompt: HTMLDivElement;
  private overlay: HTMLDivElement;
  private toastEl: HTMLDivElement;
  private toastTimer = 0;
  /** Enquanto true, liberar o mouse não abre a tela de pausa (ex.: usando o computador). */
  private pauseSuppressed = false;
  private paused = true;
  private pausedAt = 0;
  private pauseListeners: ((paused: boolean) => void)[] = [];

  constructor(container: HTMLElement, bus: EventBus, onStart: () => void) {
    this.root = el('div', 'hud');
    this.crosshair = el('div', 'hud-crosshair');
    this.prompt = el('div', 'hud-prompt');
    this.toastEl = el('div', 'hud-toast');
    this.overlay = el('div', 'hud-overlay');
    this.overlay.innerHTML = `
      <div class="hud-card">
        <p class="eyebrow hud-brand">Snowdrop apresenta</p>
        <h1 class="glitch-title" data-text="SHEREX">SHEREX</h1>
        <p class="hud-sub">A Conspiração dos <b>28 GB</b></p>
        <button class="hud-play" type="button">${PLAY_TEXT}</button>
        ${KEYS_HTML}
      </div>`;
    this.root.append(this.crosshair, this.prompt, this.toastEl, this.overlay);
    container.appendChild(this.root);

    this.overlay.addEventListener('click', () => {
      // No celular ignora o toque que acabou de abrir a pausa (click "fantasma")
      if (IS_TOUCH && performance.now() - this.pausedAt < 450) return;
      onStart();
    });

    bus.on('pointer:locked', () => this.setPaused(false));
    bus.on('pointer:released', () => {
      if (!this.pauseSuppressed) this.setPaused(true);
    });
    bus.on('toast', ({ text, durationMs }) => this.toast(text, durationMs));
    this.setPaused(true);
  }

  /** Modo "usando o computador": sem mira, sem aviso de interação, sem pausa automática. */
  setComputerMode(active: boolean): void {
    this.pauseSuppressed = active;
    this.crosshair.classList.toggle('hidden', active);
    if (active) {
      this.setPrompt(null);
      this.overlay.classList.remove('visible');
    }
  }

  setVisible(visible: boolean): void {
    this.root.style.display = visible ? '' : 'none';
  }

  /** true enquanto a tela de início/pausa está aberta. */
  get isPaused(): boolean {
    return this.paused;
  }

  /** Avisa quando a tela de início/pausa abre ou fecha. */
  onPauseChange(fn: (paused: boolean) => void): void {
    this.pauseListeners.push(fn);
  }

  setPaused(paused: boolean): void {
    const changed = paused !== this.paused;
    this.paused = paused;
    if (paused && changed) this.pausedAt = performance.now();
    this.overlay.classList.toggle('visible', paused);
    this.crosshair.classList.toggle('hidden', paused);
    if (paused) this.setPrompt(null);
    const btn = this.overlay.querySelector('.hud-play');
    if (btn && paused && this.overlay.dataset.started) btn.textContent = 'Continuar';
    if (!paused) this.overlay.dataset.started = '1';
    if (changed) for (const fn of this.pauseListeners) fn(paused);
  }

  /** Mostra/oculta a indicação de interação. */
  setPrompt(label: string | null): void {
    if (label) {
      // No celular a ação é o botão "Usar", então a tecla não aparece
      this.prompt.innerHTML = IS_TOUCH ? label : `<kbd>E</kbd> ${label}`;
      this.prompt.classList.add('visible');
      this.crosshair.classList.add('focus');
    } else {
      this.prompt.classList.remove('visible');
      this.crosshair.classList.remove('focus');
    }
  }

  toast(text: string, durationMs = 2600): void {
    this.toastEl.textContent = text;
    this.toastEl.classList.add('visible');
    window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => this.toastEl.classList.remove('visible'), durationMs);
  }
}

function el(tag: 'div', cls: string): HTMLDivElement {
  const e = document.createElement(tag);
  e.className = cls;
  return e;
}
