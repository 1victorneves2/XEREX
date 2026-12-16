import { Sfx } from '../ui/Sfx';

export interface OSWindowOptions {
  title: string;
  icon?: string;
  width?: number;
  x?: number;
  y?: number;
  onClose?: () => void;
}

let zCounter = 10;

/**
 * Janela simples do sistema fictício: barra de título arrastável,
 * botão de fechar e foco ao clicar. No modo compacto (celular/tablet) o CSS
 * maximiza a janela e o arraste fica desligado.
 */
export class OSWindow {
  readonly el: HTMLDivElement;
  readonly body: HTMLDivElement;
  private onClose?: () => void;

  constructor(parent: HTMLElement, opts: OSWindowOptions) {
    this.onClose = opts.onClose;
    this.el = document.createElement('div');
    this.el.className = 'os-window';
    this.el.style.width = `${opts.width ?? 420}px`;
    this.el.style.left = `${opts.x ?? 120}px`;
    this.el.style.top = `${opts.y ?? 80}px`;

    const bar = document.createElement('div');
    bar.className = 'os-window-bar';
    bar.innerHTML = `<span class="os-window-title">${opts.icon ?? ''} ${opts.title}</span>`;
    const closeBtn = document.createElement('button');
    closeBtn.className = 'os-window-close';
    closeBtn.type = 'button';
    closeBtn.title = 'Fechar';
    closeBtn.setAttribute('aria-label', 'Fechar');
    closeBtn.textContent = '×';
    closeBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.close();
    });
    bar.appendChild(closeBtn);

    this.body = document.createElement('div');
    this.body.className = 'os-window-body';

    this.el.append(bar, this.body);
    parent.appendChild(this.el);
    this.focus();
    Sfx.open();

    this.el.addEventListener('pointerdown', () => this.focus());
    this.enableDrag(bar, parent);
  }

  focus(): void {
    this.el.style.zIndex = String(++zCounter);
  }

  close(): void {
    Sfx.close();
    this.el.remove();
    this.onClose?.();
  }

  private enableDrag(handle: HTMLElement, bounds: HTMLElement): void {
    handle.addEventListener('pointerdown', (e) => {
      if ((e.target as HTMLElement).closest('button')) return;
      // No celular as janelas ficam maximizadas: nada de arrastar
      if (this.el.closest('.compact')) return;
      const startX = e.clientX, startY = e.clientY;
      const left = this.el.offsetLeft, top = this.el.offsetTop;
      const move = (ev: PointerEvent) => {
        const maxX = bounds.clientWidth - 80;
        const maxY = bounds.clientHeight - 60;
        this.el.style.left = `${Math.min(maxX, Math.max(-this.el.offsetWidth + 80, left + ev.clientX - startX))}px`;
        this.el.style.top = `${Math.min(maxY, Math.max(0, top + ev.clientY - startY))}px`;
      };
      const up = () => {
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', up);
      };
      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', up);
    });
  }
}
