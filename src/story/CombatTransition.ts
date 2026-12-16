import type { EventBus } from '../core/EventBus';
import { CHARACTERS } from './Characters';

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/**
 * Transição da investigação para a arena digital (fim do Ato 4 → Ato 5).
 * Flash branco, cartão de título da batalha e a chamada da arena.
 */
export class CombatTransition {
  private root: HTMLDivElement;
  private bus: EventBus;

  constructor(container: HTMLElement, bus: EventBus) {
    this.bus = bus;
    this.root = document.createElement('div');
    this.root.className = 'ct';
    container.appendChild(this.root);
  }

  /** Tela branca que cobre tudo enquanto a câmera entra no monitor. */
  async whiteout(): Promise<void> {
    this.root.classList.add('white');
    await sleep(900);
  }

  /** Tira o branco da tela (volta do flash). */
  clear(): void {
    this.root.className = 'ct';
    this.root.innerHTML = '';
  }

  /** Cartão da batalha com os controles. Ao confirmar, a arena começa (`arena:enter`). */
  async showTitleCard(training = false): Promise<void> {
    const team = (id: keyof typeof CHARACTERS) => `<span class="ct-fighter" style="--c:${CHARACTERS[id].color}"><i>${CHARACTERS[id].avatar}</i>${CHARACTERS[id].name}</span>`;
    this.root.innerHTML = `
      <div class="ct-grid"></div>
      <div class="ct-card">
        <p class="ct-act">${training ? 'MODO TREINO' : 'ATO 5'}</p>
        <h1 class="ct-title" data-text="A BATALHA DOS 28 GB">A BATALHA DOS 28 GB</h1>
        <div class="ct-vs">
          <div class="ct-team">${team('elgato')}${team('grok')}</div>
          <b class="ct-x">VS</b>
          <div class="ct-team">${team('craude')}${team('sherex')}${team('gringo')}</div>
        </div>
        <p class="ct-goal">Destrua o núcleo de tokens e recupere os 28 GB.</p>
        <div class="ct-next">
          <ul class="ct-keys">
            <li><kbd>A</kbd><kbd>D</kbd> mover</li>
            <li><kbd>Espaço</kbd> pular (2×)</li>
            <li><kbd>J</kbd> ataque</li>
            <li><kbd>K</kbd> Modo Insano</li>
            <li><kbd>L</kbd> esquiva</li>
            ${training ? '' : '<li><kbd>G</kbd> combo com o Grok</li>'}
            <li><kbd>Esc</kbd> pausa</li>
          </ul>
          <button type="button" class="ct-replay ct-fight">LUTAR! <small>Enter</small></button>
        </div>
      </div>`;
    this.root.classList.remove('white');
    this.root.classList.add('card');
    await sleep(2600);
    this.root.classList.add('show-next');
    const btn = this.root.querySelector<HTMLButtonElement>('.ct-fight')!;
    btn.focus();
    await new Promise<void>((resolve) => {
      const go = () => {
        window.removeEventListener('keydown', onKey);
        resolve();
      };
      const onKey = (e: KeyboardEvent) => {
        if (e.code === 'Enter' || e.code === 'Space') {
          e.preventDefault();
          go();
        }
      };
      btn.addEventListener('click', go, { once: true });
      window.addEventListener('keydown', onKey);
    });
    this.root.classList.add('leaving');
    this.bus.emit('arena:enter');
    await sleep(700);
    this.root.className = 'ct';
    this.root.innerHTML = '';
  }
}
