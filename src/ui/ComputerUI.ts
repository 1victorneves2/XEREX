import './computer.css';
import './computer-touch.css';
import { Desktop, type DesktopDeps, type DesktopHooks } from '../computer/Desktop';
import { IS_TOUCH } from './touch/device';
import { Sfx } from './Sfx';

/**
 * Telas pequenas (celular em pé ou deitado) usam o layout compacto mesmo sem toque:
 * monitor em tela cheia, janelas maximizadas e barra de tarefas com atalhos.
 */
const SMALL_SCREEN = '(max-width: 760px), (max-height: 520px)';

/**
 * Camada HTML que representa a tela do computador quando o jogador o usa.
 * Mantém a mesma área de trabalho entre aberturas (janelas e estado persistem).
 */
export class ComputerUI {
  readonly desktop: Desktop;
  private root: HTMLDivElement;
  private isOpen = false;

  constructor(container: HTMLElement, deps: DesktopDeps, hooks: DesktopHooks) {
    this.root = document.createElement('div');
    this.root.className = 'computer-ui';
    const frame = document.createElement('div');
    frame.className = 'computer-frame';
    this.root.appendChild(frame);
    container.appendChild(this.root);
    this.desktop = new Desktop(frame, deps, hooks);

    // Modo compacto: aparelhos de toque sempre; no PC, só com a janela pequena
    const small = window.matchMedia?.(SMALL_SCREEN);
    const applyCompact = () => this.root.classList.toggle('compact', IS_TOUCH || !!small?.matches);
    applyCompact();
    small?.addEventListener?.('change', applyCompact);
  }

  get opened(): boolean {
    return this.isOpen;
  }

  open(): void {
    if (this.isOpen) return;
    this.isOpen = true;
    this.root.classList.add('visible');
    this.desktop.activate();
    Sfx.boot();
  }

  close(): void {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.root.classList.remove('visible');
    this.desktop.deactivate();
  }
}
