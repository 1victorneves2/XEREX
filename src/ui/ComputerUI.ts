import './computer.css';
import { Desktop, type DesktopDeps, type DesktopHooks } from '../computer/Desktop';
import { Sfx } from './Sfx';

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
