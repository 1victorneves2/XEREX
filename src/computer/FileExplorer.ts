import { OSWindow } from './OSWindow';
import { FOLDERS, type FSFile, type FSFolder } from './FileSystem';
import type { StoryState } from '../story/StoryState';
import type { Hints } from './Hints';
import { Sfx } from '../ui/Sfx';

export interface ExplorerHooks {
  /** Um arquivo foi aberto (já exibido no visualizador). */
  onOpenFile: (file: FSFile) => void;
  onClose: () => void;
}

/**
 * App "Arquivos": pastas à esquerda, arquivos à direita, opção
 * "Mostrar arquivos ocultos" e visualizador de texto.
 */
export class FileExplorer {
  private win: OSWindow;
  private parent: HTMLElement;
  private story: StoryState;
  private hints: Hints;
  private hooks: ExplorerHooks;
  private current: FSFolder = FOLDERS[0];
  private showHidden: boolean;
  private sidebar!: HTMLDivElement;
  private files!: HTMLDivElement;
  private toggle!: HTMLLabelElement;
  private unsub: (() => void)[] = [];
  private seen = new Set<string>();

  constructor(parent: HTMLElement, story: StoryState, hints: Hints, hooks: ExplorerHooks) {
    this.parent = parent;
    this.story = story;
    this.hints = hints;
    this.hooks = hooks;
    this.showHidden = story.has('hiddenFilesShown');
    this.win = new OSWindow(parent, {
      title: 'Arquivos',
      icon: '🗂',
      width: 520,
      x: 130,
      y: 70,
      onClose: () => {
        this.unsub.forEach((u) => u());
        hooks.onClose();
      },
    });
    this.build();
    this.unsub.push(hints.onChange(() => this.render()));
    this.render();
  }

  get element(): HTMLElement {
    return this.win.el;
  }

  focus(): void {
    this.win.focus();
  }

  /** Abre uma pasta (ex.: a Lixeira pelo ícone da área de trabalho). */
  goTo(folderId: string): void {
    const folder = FOLDERS.find((f) => f.id === folderId);
    if (!folder) return;
    this.current = folder;
    this.hints.remove(`folder:${folder.id}`);
    this.render();
  }

  /** Atualiza a lista (ex.: um arquivo novo foi liberado pela história). */
  refresh(): void {
    this.render();
  }

  private build(): void {
    const b = this.win.body;
    b.classList.add('fx');
    this.win.el.classList.add('fx-window');
    this.sidebar = document.createElement('div');
    this.sidebar.className = 'fx-sidebar';
    this.files = document.createElement('div');
    this.files.className = 'fx-files';
    const main = document.createElement('div');
    main.className = 'fx-main';

    this.toggle = document.createElement('label');
    this.toggle.className = 'fx-toggle';
    this.toggle.innerHTML = `<input type="checkbox" ${this.showHidden ? 'checked' : ''}/> Mostrar arquivos ocultos`;
    this.toggle.querySelector('input')!.addEventListener('change', (e) => {
      this.showHidden = (e.target as HTMLInputElement).checked;
      Sfx.click();
      if (this.showHidden) {
        this.story.set('hiddenFilesShown');
        this.hints.remove('toggle:hidden');
      } else if (this.current.hidden) {
        this.current = FOLDERS[0];
      }
      this.render();
    });

    main.append(this.files, this.toggle);
    b.append(this.sidebar, main);
  }

  private visibleFiles(folder: FSFolder): FSFile[] {
    return folder.files.filter((f) => !f.requires || this.story.has(f.requires));
  }

  private render(): void {
    // Pastas
    this.sidebar.replaceChildren(
      ...FOLDERS.filter((f) => !f.hidden || this.showHidden).map((folder) => {
        const el = document.createElement('button');
        el.type = 'button';
        el.className = 'fx-folder';
        if (folder === this.current) el.classList.add('active');
        if (folder.hidden) el.classList.add('hidden-item');
        if (this.hints.has(`folder:${folder.id}`) && folder !== this.current) el.classList.add('hint');
        el.innerHTML = `<span>${folder.icon}</span> ${folder.name}`;
        el.addEventListener('click', () => {
          Sfx.click();
          this.current = folder;
          this.hints.remove(`folder:${folder.id}`);
          this.render();
        });
        return el;
      }),
    );
    this.toggle.classList.toggle('hint', this.hints.has('toggle:hidden') && !this.showHidden);

    // Arquivos da pasta atual
    const list = this.visibleFiles(this.current);
    this.files.replaceChildren(
      ...list.map((file) => {
        const el = document.createElement('button');
        el.type = 'button';
        el.className = 'fx-file';
        if (this.current.hidden) el.classList.add('hidden-item');
        if (this.hints.has(`file:${file.id}`)) el.classList.add('hint');
        const isNew = file.requires && !this.seen.has(file.id);
        el.innerHTML = `<span class="fx-icon">${file.icon}</span><span class="fx-name">${file.name}</span>${isNew ? '<span class="fx-new">novo</span>' : ''}`;
        el.addEventListener('click', () => this.open(file));
        return el;
      }),
    );
    if (list.length === 0) this.files.innerHTML = `<div class="fx-empty">${this.current.emptyText ?? 'Pasta vazia.'}</div>`;
  }

  private open(file: FSFile): void {
    Sfx.click();
    this.seen.add(file.id);
    this.hints.remove(`file:${file.id}`);
    const w = new OSWindow(this.parent, {
      title: file.name,
      icon: file.icon,
      width: 470,
      x: Math.max(20, this.parent.clientWidth / 2 - 200),
      y: 40,
    });
    w.el.classList.add('fx-viewer');
    if (file.corrupt) {
      w.el.classList.add('os-dialog', 'error');
      w.body.innerHTML = '<p>Não foi possível abrir o arquivo.<br><small>O arquivo está corrompido. (de novo)</small></p>';
    } else {
      const pre = document.createElement('pre');
      pre.textContent = file.content;
      // Destaca os trechos suspeitos
      if (file.highlight) pre.innerHTML = pre.innerHTML.replace(file.highlight, (m) => `<mark>${m}</mark>`);
      w.body.appendChild(pre);
    }
    this.render();
    this.hooks.onOpenFile(file);
  }
}
