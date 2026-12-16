import { OSWindow } from './OSWindow';
import { Sfx } from '../ui/Sfx';

interface Process {
  id: string;
  name: string;
  pid: number;
  cpu: number;
  /** Memória em MB. */
  memMB: number;
  description: string;
  publisher: string;
  suspicious?: boolean;
}

export const TOTAL_MEMORY_GB = 32;
const SHEREX_MB = 28 * 1024;

export interface TaskManagerHooks {
  /** Jogador selecionou o processo SHEREX. */
  onSelectSherex: () => void;
  /** Jogador tentou finalizar o SHEREX. */
  onKillSherex: () => void;
  /** Jogador tentou finalizar outro processo. */
  onKillOther: (name: string) => void;
  onClose: () => void;
}

/**
 * Gerenciador de Tarefas do sistema fictício.
 * Mostra os processos, o consumo total de memória e destaca o SHEREX (28 GB).
 */
export class TaskManager {
  private win: OSWindow;
  private hooks: TaskManagerHooks;
  private selected: Process | null = null;
  private timer = 0;
  private tbody!: HTMLTableSectionElement;
  private summary!: HTMLDivElement;
  private details!: HTMLDivElement;
  private killBtn!: HTMLButtonElement;
  private rows = new Map<string, HTMLTableRowElement>();

  private processes: Process[] = [
    { id: 'system', name: 'Snowdrop OS', pid: 4, cpu: 1, memMB: 412, description: 'Núcleo do sistema', publisher: 'Snowdrop' },
    { id: 'browser', name: 'Navegador (7 abas)', pid: 1880, cpu: 3, memMB: 1340, description: 'Navegador de internet', publisher: 'Snowdrop' },
    { id: 'craude', name: 'Craude — Assistente', pid: 2911, cpu: 2, memMB: 286, description: 'Assistente virtual “confiável”', publisher: 'Craude' },
    { id: 'audio', name: 'Serviço de áudio', pid: 640, cpu: 0, memMB: 38, description: 'Saída de som', publisher: 'Snowdrop' },
    { id: 'updater', name: 'Atualizador', pid: 1022, cpu: 0, memMB: 64, description: 'Verifica atualizações', publisher: 'Snowdrop' },
    { id: 'sherex', name: 'SHEREX', pid: 2828, cpu: 41, memMB: SHEREX_MB, description: '???', publisher: 'desconhecido', suspicious: true },
  ];

  constructor(parent: HTMLElement, hooks: TaskManagerHooks) {
    this.hooks = hooks;
    this.win = new OSWindow(parent, {
      title: 'Gerenciador de Tarefas',
      icon: '▤',
      width: 560,
      x: Math.max(20, parent.clientWidth / 2 - 280),
      y: 50,
      onClose: () => {
        window.clearInterval(this.timer);
        hooks.onClose();
      },
    });
    this.build();
    this.render();
    // Valores oscilam um pouco para parecer vivo — o SHEREX fica sempre em 28 GB.
    this.timer = window.setInterval(() => this.tick(), 1000);
  }

  get element(): HTMLElement {
    return this.win.el;
  }

  focus(): void {
    this.win.focus();
  }

  private build(): void {
    const b = this.win.body;
    b.classList.add('tm');
    this.summary = document.createElement('div');
    this.summary.className = 'tm-summary';

    const table = document.createElement('table');
    table.className = 'tm-table';
    table.innerHTML = '<thead><tr><th>Nome</th><th>PID</th><th>CPU</th><th>Memória</th></tr></thead>';
    this.tbody = document.createElement('tbody');
    table.appendChild(this.tbody);

    this.details = document.createElement('div');
    this.details.className = 'tm-details';

    const actions = document.createElement('div');
    actions.className = 'tm-actions';
    this.killBtn = document.createElement('button');
    this.killBtn.type = 'button';
    this.killBtn.className = 'os-btn danger';
    this.killBtn.textContent = 'Finalizar tarefa';
    this.killBtn.disabled = true;
    this.killBtn.addEventListener('click', () => this.kill());
    actions.appendChild(this.killBtn);

    // A tabela fica numa caixa própria: no celular deitado ela rola sozinha
    const scroll = document.createElement('div');
    scroll.className = 'tm-scroll';
    scroll.appendChild(table);

    b.append(this.summary, scroll, this.details, actions);
  }

  private render(): void {
    const usedMB = this.processes.reduce((s, p) => s + p.memMB, 0);
    const usedGB = usedMB / 1024;
    const pct = Math.min(100, (usedGB / TOTAL_MEMORY_GB) * 100);
    this.summary.innerHTML = `
      <div class="tm-summary-row"><span>Memória</span><span><b>${usedGB.toFixed(1)} GB</b> / ${TOTAL_MEMORY_GB} GB (${pct.toFixed(0)}%)</span></div>
      <div class="tm-bar"><div style="width:${pct}%"></div></div>`;

    // As linhas são criadas uma vez e só têm os valores atualizados:
    // recriá-las a cada segundo faria cliques "sumirem" no meio da atualização.
    if (this.rows.size === 0) {
      for (const p of [...this.processes].sort((a, b) => b.memMB - a.memMB)) {
        const tr = document.createElement('tr');
        tr.dataset.id = p.id;
        if (p.suspicious) tr.classList.add('suspicious');
        tr.innerHTML = '<td></td><td></td><td></td><td></td>';
        tr.addEventListener('click', () => this.select(p));
        this.tbody.appendChild(tr);
        this.rows.set(p.id, tr);
      }
    }
    for (const p of this.processes) {
      const tr = this.rows.get(p.id)!;
      tr.classList.toggle('selected', this.selected?.id === p.id);
      const cells = tr.children;
      cells[0].textContent = p.name;
      cells[1].textContent = String(p.pid);
      cells[2].textContent = `${p.cpu}%`;
      cells[3].textContent = formatMem(p.memMB);
    }

    if (this.selected) {
      const p = this.selected;
      this.details.innerHTML = `
        <div><span>Processo</span><b>${p.name}</b></div>
        <div><span>Descrição</span>${p.description}</div>
        <div><span>Editor</span>${p.publisher}</div>
        <div><span>Memória</span>${formatMem(p.memMB)}</div>`;
      this.details.classList.toggle('suspicious', !!p.suspicious);
    } else {
      this.details.innerHTML = '<div class="tm-hint">Selecione um processo para ver os detalhes.</div>';
      this.details.classList.remove('suspicious');
    }
    this.killBtn.disabled = !this.selected;
  }

  private select(p: Process): void {
    Sfx.click();
    this.selected = p;
    this.render();
    if (p.id === 'sherex') this.hooks.onSelectSherex();
  }

  private kill(): void {
    if (!this.selected) return;
    if (this.selected.id === 'sherex') this.hooks.onKillSherex();
    else this.hooks.onKillOther(this.selected.name);
  }

  private tick(): void {
    for (const p of this.processes) {
      if (p.id === 'sherex') {
        p.cpu = 35 + Math.floor(Math.random() * 14);
        continue;
      }
      p.memMB = Math.max(20, Math.round(p.memMB * (0.98 + Math.random() * 0.04)));
      p.cpu = Math.max(0, Math.min(9, p.cpu + Math.round(Math.random() * 2 - 1)));
    }
    this.render();
  }
}

function formatMem(mb: number): string {
  return mb >= 1024 ? `${(mb / 1024).toFixed(1)} GB` : `${mb} MB`;
}
