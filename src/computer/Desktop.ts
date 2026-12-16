import type { StoryState } from '../story/StoryState';
import type { Chat } from '../story/Chat';
import { CHARACTERS } from '../story/Characters';
import { EVIDENCE, type EvidenceLog } from '../story/Evidence';
import { OSWindow } from './OSWindow';
import { TaskManager, TOTAL_MEMORY_GB } from './TaskManager';
import { Messenger } from './Messenger';
import { FileExplorer } from './FileExplorer';
import type { FSFile } from './FileSystem';
import type { Hints } from './Hints';
import { triggerGlitch } from '../ui/Glitch';
import { Sfx } from '../ui/Sfx';
import { IS_TOUCH } from '../ui/touch/device';

export interface DesktopDeps {
  story: StoryState;
  chat: Chat;
  evidence: EvidenceLog;
  hints: Hints;
}

export interface DesktopHooks {
  /** Jogador clicou em "Sair do computador". */
  onExit: () => void;
  /** Pede um glitch também no mundo 3D (tela, luz e RGB). */
  onWorldGlitch: (ms?: number) => void;
  /** Um arquivo foi aberto no app Arquivos. */
  onOpenFile: (file: FSFile) => void;
}

type AppId = 'taskmanager' | 'explorer' | 'messenger' | 'trash';

interface AppInfo {
  id: AppId;
  glyph: string;
  label: string;
  open: (d: Desktop) => void;
}

const APPS: AppInfo[] = [
  { id: 'taskmanager', glyph: '▤', label: 'Gerenciador de Tarefas', open: (d) => d.openTaskManager() },
  { id: 'explorer', glyph: '🗂', label: 'Arquivos', open: (d) => d.openExplorer() },
  { id: 'messenger', glyph: '💬', label: 'Mensagens', open: (d) => d.openMessenger() },
  { id: 'trash', glyph: '🗑', label: 'Lixeira', open: (d) => d.openTrash() },
];

/** No celular o jogador "se levanta" da cadeira; no PC sai do computador. */
const EXIT_LABEL = IS_TOUCH ? 'Levantar' : 'Sair do computador';

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/**
 * Área de trabalho do sistema fictício "Snowdrop OS": ícones, alerta de
 * memória, notificações, barra de tarefas com pistas, relógio e botão de sair.
 */
export class Desktop {
  readonly el: HTMLDivElement;
  private deps: DesktopDeps;
  private hooks: DesktopHooks;
  private area: HTMLDivElement;
  /** Botões de cada app: o ícone da área de trabalho e o atalho da barra (modo compacto). */
  private icons = new Map<AppId, HTMLButtonElement[]>();
  private taskManager: TaskManager | null = null;
  private explorer: FileExplorer | null = null;
  private messenger: Messenger | null = null;
  private notice: HTMLDivElement | null = null;
  private toasts!: HTMLDivElement;
  private evidenceBtn!: HTMLButtonElement;
  private clockEl!: HTMLSpanElement;
  private memEl!: HTMLSpanElement;
  private exitBtn!: HTMLButtonElement;
  private evidenceWin: OSWindow | null = null;
  private transfer: { win: OSWindow; bar: HTMLElement; label: HTMLElement } | null = null;
  private collapseTimer = 0;
  /** Durante o colapso o jogador não pode sair do computador. */
  locked = false;
  private clockTimer = 0;
  private minutes = 3 * 60 + 17; // 03:17 da madrugada

  constructor(parent: HTMLElement, deps: DesktopDeps, hooks: DesktopHooks) {
    this.deps = deps;
    this.hooks = hooks;
    this.el = document.createElement('div');
    this.el.className = 'os';
    this.area = document.createElement('div');
    this.area.className = 'os-desktop';
    this.el.appendChild(this.area);
    parent.appendChild(this.el);

    this.buildIcons();
    this.buildTaskbar();
    this.toasts = document.createElement('div');
    this.toasts.className = 'os-toasts';
    this.el.appendChild(this.toasts);
    this.showMemoryNotice();

    deps.hints.onChange(() => this.paintHints());
    deps.chat.onChange(() => this.paintBadges());
    deps.chat.onMessage((m) => this.onChatMessage(m.from));
    deps.evidence.onCollect((id) => this.onEvidence(id));
    // Arquivos liberados pela história aparecem na hora
    deps.story.onSet(() => this.explorer?.refresh());
    this.paintHints();
    this.paintBadges();
    this.paintEvidence();
  }

  /** Chamado ao abrir o computador. */
  activate(): void {
    this.paintClock();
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
    for (const app of APPS) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'os-icon';
      b.innerHTML = `<span class="os-icon-glyph">${app.glyph}<span class="os-badge"></span></span><span class="os-icon-label">${app.label}</span>`;
      b.addEventListener('click', () => app.open(this));
      this.addAppButton(app.id, b);
      icons.appendChild(b);
    }
    this.area.appendChild(icons);
  }

  private addAppButton(id: AppId, b: HTMLButtonElement): void {
    const list = this.icons.get(id) ?? [];
    list.push(b);
    this.icons.set(id, list);
  }

  /**
   * Atalhos dos apps na barra de tarefas. Só aparecem no modo compacto, onde as
   * janelas ocupam a tela inteira e escondem os ícones da área de trabalho.
   */
  private buildDock(): HTMLDivElement {
    const dock = document.createElement('div');
    dock.className = 'os-dock';
    for (const app of APPS) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'os-dock-btn';
      b.title = app.label;
      b.setAttribute('aria-label', app.label);
      b.innerHTML = `<span class="os-icon-glyph">${app.glyph}<span class="os-badge"></span></span>`;
      b.addEventListener('click', () => app.open(this));
      this.addAppButton(app.id, b);
      dock.appendChild(b);
    }
    return dock;
  }

  private buildTaskbar(): void {
    const bar = document.createElement('div');
    bar.className = 'os-taskbar';

    const start = document.createElement('span');
    start.className = 'os-start';
    start.innerHTML = '❄ <span class="os-start-txt">Snowdrop</span>';

    this.evidenceBtn = document.createElement('button');
    this.evidenceBtn.type = 'button';
    this.evidenceBtn.className = 'os-evidence';
    this.evidenceBtn.addEventListener('click', () => this.openEvidence());

    const mem = document.createElement('span');
    mem.className = 'os-tray-mem';
    mem.title = 'Memória em uso';
    this.memEl = mem;
    this.setMemory(30.1);

    this.clockEl = document.createElement('span');
    this.clockEl.className = 'os-clock';

    const exit = document.createElement('button');
    exit.type = 'button';
    exit.className = 'os-btn os-exit';
    exit.innerHTML = `<span class="os-exit-ico">⏻</span> <span class="os-exit-txt">${EXIT_LABEL}</span>`;
    exit.addEventListener('click', () => {
      if (!this.locked) this.hooks.onExit();
    });
    this.exitBtn = exit;

    const spacer = document.createElement('span');
    spacer.className = 'os-spacer';
    bar.append(start, this.buildDock(), this.evidenceBtn, spacer, mem, this.clockEl, exit);
    this.el.appendChild(bar);
  }

  private showMemoryNotice(): void {
    const n = document.createElement('div');
    n.className = 'os-notice';
    n.innerHTML = `<b>⚠ 28 GB de memória sumiram</b><span>Algum processo está prendendo 28 GB dos seus ${TOTAL_MEMORY_GB} GB. Abra o Gerenciador de Tarefas para ver o que está consumindo.</span>`;
    n.addEventListener('click', () => this.openTaskManager());
    this.el.appendChild(n);
    this.notice = n;
  }

  /** Atualiza o indicador de memória da barra de tarefas. */
  private setMemory(gb: number): void {
    const pct = Math.min(100, (gb / TOTAL_MEMORY_GB) * 100);
    this.memEl.innerHTML = `<span class="os-tray-bar"><span style="width:${pct}%"></span></span> ${gb.toFixed(1)} / ${TOTAL_MEMORY_GB} GB`;
    this.memEl.classList.toggle('critical', gb >= 31.5);
  }

  /** Avança um minuto (chamado pelo relógio enquanto o computador está aberto). */
  private tickClock(): void {
    this.minutes++;
    this.paintClock();
  }

  /** Mostra a hora atual sem avançar (abrir o computador não pula um minuto). */
  private paintClock(): void {
    const h = Math.floor(this.minutes / 60) % 24;
    const m = this.minutes % 60;
    this.clockEl.textContent = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  }

  /**
   * O jogador está mexendo nos Arquivos: a janela da frente é o app Arquivos
   * ou um arquivo aberto. A conversa dos personagens espera enquanto isso.
   */
  get readingFiles(): boolean {
    let top: HTMLElement | null = null;
    let topZ = -1;
    this.area.querySelectorAll<HTMLElement>('.os-window').forEach((w) => {
      const z = Number(w.style.zIndex) || 0;
      if (z > topZ) {
        topZ = z;
        top = w;
      }
    });
    return !!top && ((top as HTMLElement).classList.contains('fx-window') || (top as HTMLElement).classList.contains('fx-viewer'));
  }

  /** Mostra (ou tira) o aviso de que há conversa esperando o jogador voltar às Mensagens. */
  setChatWaiting(waiting: boolean): void {
    const icons = this.icons.get('messenger');
    if (!icons || icons[0].classList.contains('waiting') === waiting) return;
    icons.forEach((icon) => icon.classList.toggle('waiting', waiting));
    if (waiting)
      this.toast(
        '💬 Conversa pausada',
        `Termine nos Arquivos e ${IS_TOUCH ? 'toque' : 'clique'} em Mensagens para continuar.`,
        '#46f08a',
        () => this.openMessenger(),
        'chat',
      );
  }

  // ---------- Estado visual ----------

  private paintHints(): void {
    // Com a janela do app já aberta, o ícone não pisca: a dica continua dentro da janela.
    const open: Record<string, unknown> = { taskmanager: this.taskManager, explorer: this.explorer, messenger: this.messenger };
    for (const [id, list] of this.icons)
      for (const el of list) {
        el.classList.toggle('hint', this.deps.hints.has(`app:${id}`) && !open[id]);
        el.classList.toggle('open', !!open[id]);
      }
  }

  private paintBadges(): void {
    const n = this.messenger ? 0 : this.deps.chat.unread;
    for (const icon of this.icons.get('messenger') ?? []) {
      const badge = icon.querySelector<HTMLElement>('.os-badge');
      if (!badge) continue;
      badge.textContent = n ? String(n) : '';
      badge.classList.toggle('visible', n > 0);
    }
  }

  private paintEvidence(): void {
    const { evidence } = this.deps;
    this.evidenceBtn.innerHTML = `🔎 <span class="os-ev-txt">Pistas</span> <b>${evidence.count}/${evidence.total}</b>`;
  }

  // ---------- Apps ----------

  openTaskManager(): void {
    if (this.taskManager) return this.taskManager.focus();
    this.deps.hints.remove('app:taskmanager');
    this.notice?.remove();
    this.notice = null;
    this.deps.story.set('taskManagerOpened');
    this.taskManager = new TaskManager(this.area, {
      onSelectSherex: () => this.onSelectSherex(),
      onKillSherex: () => this.onKillSherex(),
      onKillOther: (name) =>
        this.messageBox('Gerenciador de Tarefas', `${name} não é o problema. Algo bem maior está consumindo a memória.`),
      onClose: () => {
        this.taskManager = null;
        this.paintHints();
      },
    });
    if (!this.deps.story.has('sherexFound')) this.taskManager.element.classList.add('hint-sherex');
    this.paintHints();
  }

  openExplorer(): void {
    if (this.explorer) return this.explorer.focus();
    this.deps.hints.remove('app:explorer');
    this.deps.story.set('explorerOpened');
    this.explorer = new FileExplorer(this.area, this.deps.story, this.deps.hints, {
      onOpenFile: (file) => this.hooks.onOpenFile(file),
      onClose: () => {
        this.explorer = null;
        this.paintHints();
      },
    });
    this.paintHints();
  }

  /** Lixeira: abre o app Arquivos direto na pasta Lixeira. */
  openTrash(): void {
    this.deps.hints.remove('app:trash');
    this.openExplorer();
    this.explorer?.goTo('lixeira');
  }

  openMessenger(): void {
    if (this.messenger) return this.messenger.focus();
    this.deps.hints.remove('app:messenger');
    // As notificações de conversa já não fazem sentido com as Mensagens abertas
    this.toasts.querySelectorAll('.os-toast.chat').forEach((t) => t.remove());
    this.messenger = new Messenger(this.area, this.deps.chat, () => {
      this.messenger = null;
      this.paintHints();
      this.paintBadges();
    });
    this.paintHints();
    this.paintBadges();
  }

  private openEvidence(): void {
    Sfx.click();
    // Uma janela só: clicar de novo traz a mesma para a frente
    if (this.evidenceWin) return this.evidenceWin.focus();
    const w = new OSWindow(this.area, { title: 'Pistas', icon: '🔎', width: 400, x: 40, y: 60, onClose: () => (this.evidenceWin = null) });
    w.el.classList.add('ev-window');
    this.evidenceWin = w;
    this.paintEvidenceWindow();
  }

  /** Redesenha a lista de pistas (também quando uma pista nova chega com a janela aberta). */
  private paintEvidenceWindow(): void {
    const w = this.evidenceWin;
    if (!w) return;
    w.body.innerHTML = EVIDENCE.map((e, i) => {
      const got = this.deps.evidence.has(e.id);
      return `<div class="ev-item ${got ? 'got' : ''}"><span class="ev-n">${i + 1}</span><div><b>${got ? e.title : '???'}</b><small>${got ? e.description : 'Ainda não encontrada.'}</small></div></div>`;
    }).join('');
  }

  // ---------- Eventos da história ----------

  /** Glitch 1: a tela pisca quando o jogador abre o processo SHEREX. */
  private onSelectSherex(): void {
    this.taskManager?.element.classList.remove('hint-sherex');
    if (!this.deps.story.set('sherexFound')) return;
    this.hooks.onWorldGlitch(1100);
    void triggerGlitch(this.el, 1100);
  }

  /** Tentativa de encerrar o SHEREX: o sistema impede. */
  private onKillSherex(): void {
    const first = this.deps.story.set('sherexKillAttempted');
    Sfx.error();
    if (first) {
      this.hooks.onWorldGlitch(500);
      void triggerGlitch(this.el, 500, false);
    }
    this.messageBox(
      'Erro',
      'Não foi possível finalizar <b>SHEREX</b>.<br>Acesso negado.<br><small>O processo está protegido por outro processo.</small>',
      true,
    );
  }

  /** Glitch 2: chamado quando o Craude adultera a mensagem do Grok. */
  tamperGlitch(): void {
    this.hooks.onWorldGlitch(700);
    const target = this.messenger?.element ?? this.el;
    void triggerGlitch(target, 700);
  }

  /** Glitch 3: a interface revela GRINGO_TOKEN por um instante. */
  async gringoGlitch(): Promise<void> {
    const flash = document.createElement('div');
    flash.className = 'os-gringo';
    flash.innerHTML = '<span data-text="GRINGO_TOKEN">GRINGO_TOKEN</span>';
    this.el.appendChild(flash);
    this.hooks.onWorldGlitch(1500);
    await triggerGlitch(this.el, 1500);
    flash.remove();
  }

  // ---------- Ato 4 e 5: transferência final, colapso e portal ----------

  /** O bloco 28 começa a sair; o sistema gera o comprovante em Downloads. */
  async finalTransfer(): Promise<void> {
    Sfx.alarm();
    this.hooks.onWorldGlitch(600);
    const w = new OSWindow(this.area, {
      title: 'Transferência em andamento',
      icon: '⇪',
      width: 360,
      x: Math.max(20, this.area.clientWidth - 400),
      y: Math.max(40, this.area.clientHeight - 230),
    });
    w.el.classList.add('os-transfer');
    w.body.innerHTML = `
      <div class="tr-route"><b style="color:#ff9a4d">Craude</b> + <b style="color:#ff4d6d">SHEREX</b> → <b style="color:#ffd34d">GRINGO_TOKEN</b></div>
      <div class="tr-bar"><span></span></div>
      <div class="tr-label"></div>`;
    this.transfer = { win: w, bar: w.body.querySelector('.tr-bar span')!, label: w.body.querySelector('.tr-label')! };
    this.setTransfer(27 / 28, 'bloco 28/28 · enviando…');
    await sleep(1500);
    this.deps.story.set('receiptAvailable');
    Sfx.message();
    this.toast('🧾 Comprovante gerado', 'comprovante_GRINGO.txt foi salvo em Downloads.', '#ffd34d', () => {
      this.openExplorer();
      this.explorer?.goTo('downloads');
    });
  }

  private setTransfer(fraction: number, label: string): void {
    if (!this.transfer) return;
    this.transfer.bar.style.width = `${(fraction * 100).toFixed(1)}%`;
    this.transfer.label.textContent = `${label}  ${(fraction * 100).toFixed(0)}%`;
  }

  /**
   * Os vilões fogem para dentro da transferência: a memória enche, as janelas
   * desabam e o RGB fica em alarme. A conversa com o Grok continua por cima.
   */
  async collapse(): Promise<void> {
    this.locked = true;
    this.exitBtn.disabled = true;
    this.exitBtn.querySelector('.os-exit-txt')!.textContent = IS_TOUCH ? 'Travado' : 'Sistema travado';
    this.deps.hints.set([]);
    this.openMessenger();
    this.messenger?.element.classList.add('os-survivor');
    Sfx.alarm();
    this.el.classList.add('collapsing');
    this.hooks.onWorldGlitch(1400);
    void triggerGlitch(this.el, 1400);

    // Memória subindo até o limite e a transferência quase no fim
    let gb = 30.1;
    let frac = 27 / 28;
    window.clearInterval(this.collapseTimer);
    this.collapseTimer = window.setInterval(() => {
      gb = Math.min(TOTAL_MEMORY_GB, gb + 0.07);
      frac = Math.min(0.995, frac + 0.0012);
      this.setMemory(gb);
      this.setTransfer(frac, 'bloco 28/28 · GRINGO puxando a memória');
      if (Math.random() < 0.06) {
        this.hooks.onWorldGlitch(350);
        void triggerGlitch(this.el, 350, Math.random() < 0.5);
      }
    }, 120);

    // As janelas (menos as Mensagens) desabam
    this.area.querySelectorAll<HTMLElement>('.os-window:not(.os-survivor)').forEach((w, i) => {
      w.style.setProperty('--fall-delay', `${0.4 + i * 0.25}s`);
      w.style.setProperty('--fall-rot', `${(Math.random() * 2 - 1) * 24}deg`);
      w.classList.add('falling');
    });
    await sleep(1800);
  }

  /** Grok abre o portal: um vórtice toma a tela até ficar tudo branco. */
  async portal(): Promise<void> {
    const p = document.createElement('div');
    p.className = 'os-portal';
    p.innerHTML = '<div class="os-portal-ring"></div><div class="os-portal-ring r2"></div><div class="os-portal-ring r3"></div><div class="os-portal-core"></div>';
    this.el.appendChild(p);
    Sfx.portal();
    this.hooks.onWorldGlitch(2600);
    await sleep(2600);
    window.clearInterval(this.collapseTimer);
  }

  private onChatMessage(from: string): void {
    if (this.messenger || from === 'player' || from === 'system') return;
    const c = CHARACTERS[from as keyof typeof CHARACTERS];
    const last = this.deps.chat.messages[this.deps.chat.messages.length - 1];
    Sfx.message();
    this.toast(`💬 ${c.name}`, last.text, c.color, () => this.openMessenger(), 'chat');
    this.deps.hints.add('app:messenger');
  }

  private onEvidence(id: string): void {
    const info = EVIDENCE.find((e) => e.id === id);
    if (!info) return;
    Sfx.evidence();
    this.paintEvidence();
    this.paintEvidenceWindow();
    this.evidenceBtn.classList.remove('pulse');
    void this.evidenceBtn.offsetWidth; // reinicia a animação
    this.evidenceBtn.classList.add('pulse');
    this.toast(`🔎 Pista coletada (${this.deps.evidence.count}/${this.deps.evidence.total})`, info.title, '#5ad8ff');
  }

  /** Notificação no canto da tela. */
  toast(title: string, text: string, color: string, onClick?: () => void, kind?: string): void {
    const t = document.createElement('div');
    t.className = 'os-toast';
    if (kind) t.classList.add(kind);
    t.style.setProperty('--c', color);
    t.innerHTML = '<b></b><span></span>';
    t.querySelector('b')!.textContent = title;
    t.querySelector('span')!.textContent = text.length > 90 ? text.slice(0, 88) + '…' : text;
    if (onClick) {
      t.classList.add('clickable');
      t.addEventListener('click', () => {
        t.remove();
        onClick();
      });
    }
    this.toasts.appendChild(t);
    while (this.toasts.children.length > 3) this.toasts.firstElementChild?.remove();
    window.setTimeout(() => t.classList.add('leaving'), 4200);
    window.setTimeout(() => t.remove(), 4700);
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
