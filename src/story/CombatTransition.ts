import type { EventBus } from '../core/EventBus';
import { CHARACTERS } from './Characters';

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/**
 * Transição da investigação para a arena digital (fim do Ato 4 → Ato 5).
 * Flash branco, cartão de título da batalha e a chamada da arena.
 * Até o Marco 6 existir, o cartão termina com "Continua…" e a opção de jogar de novo.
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

  /** Cartão da batalha. Resolve quando a sequência termina. */
  async showTitleCard(): Promise<void> {
    const team = (id: keyof typeof CHARACTERS) => `<span class="ct-fighter" style="--c:${CHARACTERS[id].color}"><i>${CHARACTERS[id].avatar}</i>${CHARACTERS[id].name}</span>`;
    this.root.innerHTML = `
      <div class="ct-grid"></div>
      <div class="ct-card">
        <p class="ct-act">ATO 5</p>
        <h1 class="ct-title" data-text="A BATALHA DOS 28 GB">A BATALHA DOS 28 GB</h1>
        <div class="ct-vs">
          <div class="ct-team">${team('elgato')}${team('grok')}</div>
          <b class="ct-x">VS</b>
          <div class="ct-team">${team('craude')}${team('xerex')}${team('gringo')}</div>
        </div>
        <p class="ct-goal">Destrua o núcleo de tokens e recupere os 28 GB.</p>
        <div class="ct-next">
          <p>A arena digital chega no próximo marco. Continua…</p>
          <button type="button" class="ct-replay">↻ Jogar de novo</button>
        </div>
      </div>`;
    this.root.querySelector('.ct-replay')!.addEventListener('click', () => location.reload());
    this.root.classList.remove('white');
    this.root.classList.add('card');
    await sleep(3200);
    this.root.classList.add('show-next');
    this.bus.emit('arena:enter');
  }
}
