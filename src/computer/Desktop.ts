import type { StoryState } from '../story/StoryState';
import { OSWindow } from './OSWindow';
import { TaskManager, TOTAL_MEMORY_GB } from './TaskManager';
import { triggerGlitch } from '../ui/Glitch';
import { Sfx } from '../ui/Sfx';

export interface DesktopHooks {
  /** Jogador clicou em "Sair do computador". */
  onExit: () => void;
  /** Pede um glitch também no mundo 3D (tela/luz do monitor). */
  onWorldGlitch: () => void;
}

/**
 * Área de trabalho do sistema fictício "Snowdrop OS":
 * ícones, alerta de memória, barra de tarefas com relógio e botão de sair.
 */
export class Desktop {
  readonly el: HTMLDivElement;
  private story: StoryState;
  private hooks: DesktopHooks;
  private area: HTMLDivElement;
  private taskManager: TaskManager | null = null;
  private taskIcon!: HTMLButtonElement;
  private notice: HTMLDivElement | null = null;
  private clockEl!: HTMLSpanElement;
  private clockTimer = 0;
  private minutes = 3 * 60 + 17; // 03:17 da madrugada

  constructor(parent: HTMLElement, story: StoryState, hooks: DesktopHooks) {
    this.story = story;
    this.hooks = hooks;
    this.el = document.createElement('div');
    this.el.className = 'os';
    this.area = document.createElement('div');
    this.area.className = 'os-desktop';
    this.el.appendChild(this.area);
    parent.appendChild(this.el);

    this.buildIcons();
    this.buildTaskbar();
    this.showMemoryNotice();
  }

  /** Chamado ao abrir o computador. */
  activate(): void {
    this.tickClock();
    this.clockTimer = window.setInterval(() => this.tickClock(), 20000);
  }

  /** Chamado ao fechar o computador. */
  deactivate(): void {
    window.clearInterval(this.clockTimer);
  }

  // ---------- Construção ----------

  private buildIcons(): void {
    const icons = document.createElement('div');
    icons.className = 'os-icons';
    this.taskIcon = this.icon('▤', 'Gerenciador de Tarefas', () => this.openTaskManager());
    this.taskIcon.classList.add('hint');
    icons.append(
      this.taskIcon,
      this.icon('🗑', 'Lixeira', () => this.messageBox('Lixeira', 'A lixeira está vazia.')),
    );
    this.area.appendChild(icons);
  }

  private icon(glyph: string, label: string, onOpen: () => void): HTMLButtonElement {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'os-icon';
    b.innerHTML = `<span class="os-icon-glyph">${glyph}</span><span class="os-icon-label">${label}</span>`;
    b.addEventListener('dblclick', onOpen);
    // Clique simples também abre: menos atrito no jogo
    b.addEventListener('click', onOpen);
    return b;
  }

  private buildTaskbar(): void {
    const bar = document.createElement('div');
    bar.className = 'os-taskbar';

    const start = document.createElement('span');
    start.className = 'os-start';
    start.textContent = '❄ Snowdrop';

    const mem = document.createElement('span');
    mem.className = 'os-tray-mem';
    mem.innerHTML = `<span class="os-tray-bar"><span style="width:${(30.1 / TOTAL_MEMORY_GB) * 100}%"></span></span> 30.1 / ${TOTAL_MEMORY_GB} GB`;
    mem.title = 'Memória em uso';

    this.clockEl = document.createElement('span');
    this.clockEl.className = 'os-clock';

    const exit = document.createElement('button');
    exit.type = 'button';
    exit.className = 'os-btn os-exit';
    exit.textContent = '⏻ Sair do computador';
    exit.addEventListener('click', () => this.hooks.onExit());

    const spacer = document.createElement('span');
    spacer.className = 'os-spacer';
    bar.append(start, spacer, mem, this.clockEl, exit);
    this.el.appendChild(bar);
  }

  private showMemoryNotice(): void {
    const n = document.createElement('div');
    n.className = 'os-notice';
    n.innerHTML = `<b>⚠ Memória quase esgotada</b><span>30.1 GB de ${TOTAL_MEMORY_GB} GB em uso. Abra o Gerenciador de Tarefas para ver o que está consumindo.</span>`;
    n.addEventListener('click', () => this.openTaskManager());
    this.el.appendChild(n);
    this.notice = n;
  }

  private tickClock(): void {
    const h = Math.floor(this.minutes / 60) % 24;
    const m = this.minutes % 60;
    this.clockEl.textContent = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
    this.minutes++;
  }

  // ---------- Ações ----------

  private openTaskManager(): void {
    if (this.taskManager) {
      this.taskManager.focus();
      return;
    }
    this.taskIcon.classList.remove('hint');
    this.notice?.remove();
    this.notice = null;
    this.story.set('taskManagerOpened');
    this.taskManager = new TaskManager(this.area, {
      onSelectXerex: () => this.onSelectXerex(),
      onKillXerex: () => this.onKillXerex(),
      onKillOther: (name) =>
        this.messageBox('Gerenciador de Tarefas', `${name} não é o problema. Algo bem maior está consumindo a memória.`),
      onClose: () => (this.taskManager = null),
    });
    if (!this.story.has('xerexFound')) this.taskManager.element.classList.add('hint-xerex');
  }

  /** Glitch 1: a tela pisca quando o jogador abre o processo XEREX. */
  private onSelectXerex(): void {
    this.taskManager?.element.classList.remove('hint-xerex');
    if (!this.story.set('xerexFound')) return;
    this.hooks.onWorldGlitch();
    void triggerGlitch(this.el, 1100);
  }

  /** Tentativa de encerrar o XEREX: o sistema impede. */
  private onKillXerex(): void {
    const first = this.story.set('xerexKillAttempted');
    Sfx.error();
    if (first) {
      this.hooks.onWorldGlitch();
      void triggerGlitch(this.el, 500, false);
    }
    this.messageBox(
      'Erro',
      'Não foi possível finalizar <b>XEREX</b>.<br>Acesso negado.<br><small>O processo está protegido por outro processo.</small>',
      true,
    );
  }

  private messageBox(title: string, html: string, error = false): void {
    const w = new OSWindow(this.area, {
      title,
      icon: error ? '⛔' : 'ℹ',
      width: 340,
      x: Math.max(20, this.area.clientWidth / 2 - 170),
      y: Math.max(40, this.area.clientHeight / 2 - 90),
    });
    w.el.classList.add('os-dialog');
    if (error) w.el.classList.add('error');
    w.body.innerHTML = `<p>${html}</p>`;
    const ok = document.createElement('button');
    ok.type = 'button';
    ok.className = 'os-btn';
    ok.textContent = 'OK';
    ok.addEventListener('click', () => w.close());
    w.body.appendChild(ok);
  }
}
