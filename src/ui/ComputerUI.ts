import './computer.css';
import type { StoryState } from '../story/StoryState';
import { Desktop } from '../computer/Desktop';
import { Sfx } from './Sfx';

export interface ComputerUIHooks {
  onExit: () => void;
  onWorldGlitch: () => void;
}

/**
 * Camada HTML que representa a tela do computador quando o jogador o usa.
 * Mantém a mesma área de trabalho entre aberturas (janelas e estado persistem).
 */
export class ComputerUI {
  private root: HTMLDivElement;
  private desktop: Desktop;
  private isOpen = false;

  constructor(container: HTMLElement, story: StoryState, hooks: ComputerUIHooks) {
    this.root = document.createElement('div');
    this.root.className = 'computer-ui';
    const frame = document.createElement('div');
    frame.className = 'computer-frame';
    this.root.appendChild(frame);
    container.appendChild(this.root);
    this.desktop = new Desktop(frame, story, hooks);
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
