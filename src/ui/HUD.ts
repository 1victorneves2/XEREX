import type { EventBus } from '../core/EventBus';

/**
 * HUD minimalista em HTML/CSS sobre o canvas:
 * - mira central
 * - indicação de interação "[E] ..."
 * - tela de início/pausa (clique para travar o mouse)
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
        <button class="hud-play" type="button">Clique para jogar</button>
        <ul class="hud-keys">
          <li><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> mover</li>
          <li><kbd>Mouse</kbd> olhar</li>
          <li><kbd>E</kbd> interagir</li>
          <li><kbd>Esc</kbd> pausar</li>
        </ul>
      </div>`;
    this.root.append(this.crosshair, this.prompt, this.toastEl, this.overlay);
    container.appendChild(this.root);

    this.overlay.addEventListener('click', onStart);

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

  setPaused(paused: boolean): void {
    this.overlay.classList.toggle('visible', paused);
    this.crosshair.classList.toggle('hidden', paused);
    if (paused) this.setPrompt(null);
    const btn = this.overlay.querySelector('.hud-play');
    if (btn && paused && this.overlay.dataset.started) btn.textContent = 'Continuar';
    if (!paused) this.overlay.dataset.started = '1';
  }

  /** Mostra/oculta a indicação de interação. */
  setPrompt(label: string | null): void {
    if (label) {
      this.prompt.innerHTML = `<kbd>E</kbd> ${label}`;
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
