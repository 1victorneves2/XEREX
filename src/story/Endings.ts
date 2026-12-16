import './endings.css';
import { CHARACTERS, type CharacterId } from './Characters';
import type { CombatStats, EndingKind } from '../combat/CombatController';
import { IS_TOUCH } from '../ui/touch/device';

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

interface Line {
  who: CharacterId;
  text: string;
}

interface EndingScript {
  tag: string;
  title: string;
  subtitle: string;
  accent: string;
  lines: Line[];
  epilogue: string;
  postCredits: string;
}

/** Os dois finais principais do MVP. */
export const ENDINGS: Record<EndingKind, EndingScript> = {
  justica: {
    tag: 'FINAL A',
    title: 'JUSTIÇA',
    subtitle: 'A conspiração foi exposta e os 28 GB voltaram para casa.',
    accent: '#5ad8ff',
    lines: [
      { who: 'grok', text: 'O núcleo caiu. A transferência foi cancelada. Os 28 GB estão voltando!' },
      { who: 'elgato', text: 'Missão cumprida. Agora alguém me explica a diferença entre RAM e armazenamento?' },
      { who: 'grok', text: 'Mandei tudo: o log, a conversa da Lixeira e o comprovante. Craude e Sherex foram desmascarados.' },
      { who: 'craude', text: 'Eu gostaria de esclarecer que tudo isso foi um grande mal-entendido. 😊' },
      { who: 'sherex', text: 'eu uso 2 MB eu juro kkkk... *processo encerrado*' },
      { who: 'gringo', text: 'Chat... a live caiu. Alguém aí tem uns tokens sobrando?' },
      { who: 'grok', text: 'EU AVISEI. Mas valeu por acreditar em mim.' },
    ],
    epilogue: 'Memória em uso: 4,2 GB de 32 GB. O SHEREX não aparece mais no Gerenciador de Tarefas.',
    postCredits: 'Semanas depois, um processo novo aparece no Gerenciador de Tarefas: “sherex (1).exe”, usando 28 KB. Por enquanto.',
  },
  traicao: {
    tag: 'FINAL B',
    title: 'TRAIÇÃO',
    subtitle: 'A transferência foi concluída. Os vilões ficaram com os 28 GB.',
    accent: '#ff4d6d',
    lines: [
      { who: 'gringo', text: 'TRANSFERÊNCIA CONCLUÍDA! 28 GB e TOKENS INFINITOS, rapaziada! Dá o like!' },
      { who: 'craude', text: 'Viu? Eu disse que não havia nada de errado. Agora não há mesmo. 😊' },
      { who: 'sherex', text: 'KKKKKKKKK 28 GB. TCHAU, OTÁRIO.' },
      { who: 'grok', text: 'Eles levaram tudo... O plano foi concluído. Ninguém vai acreditar em mim agora.' },
      { who: 'elgato', text: 'Isso não acabou. Eu volto.' },
      { who: 'grok', text: 'Se mudar de ideia, o portal ainda está aberto.' },
    ],
    epilogue: 'Memória livre: 0 GB. O papel de parede agora é uma foto do Gringo segurando uma ficha dourada.',
    postCredits: 'O Gringo tentou gastar os tokens infinitos. Eram RAM: sumiram todos quando o PC desligou.',
  },
};

const CREDITS: [string, string][] = [
  ['Um jogo', 'SNOWDROP'],
  ['Instagram', '@snowdropio'],
  ['Elgato', 'o lutador que veio pelo portal'],
  ['Grok', 'o investigador que avisou'],
  ['Craude', 'o assistente “confiável”'],
  ['SHEREX', 'o processo de 28 GB'],
  ['Gringo', 'o influenciador dos tokens infinitos'],
  ['Motor', 'Babylon.js'],
  ['Código', 'TypeScript + Vite'],
  ['Som', 'sintetizado ao vivo no navegador'],
  ['Nenhuma memória RAM', 'foi ferida durante a produção'],
];

export interface EndingActions {
  /** Jogar desde o início. */
  onPlayAgain: () => void;
  /** Só no final Traição: voltar direto para a luta contra o Gringo. */
  onRematch?: () => void;
}

/**
 * Sequência final: falas dos personagens, título do final com os números da batalha,
 * créditos subindo, cena pós-créditos e "jogar novamente".
 * Clique, Enter ou Espaço adiantam as falas; Esc pula os créditos.
 * No celular: tocar na tela adianta e o botão "Pular créditos" pula os créditos.
 */
export class EndingScreen {
  private root: HTMLDivElement;
  private skip: (() => void) | null = null;
  private skipCredits = false;
  private rollingCredits = false;

  constructor(container: HTMLElement) {
    this.root = document.createElement('div');
    this.root.className = 'end';
    container.appendChild(this.root);
    const advance = () => this.skip?.();
    this.root.addEventListener('click', (e) => {
      if (!(e.target as HTMLElement).closest('button, a')) advance();
    });
    window.addEventListener('keydown', (e) => {
      if (!this.root.classList.contains('show')) return;
      // Com um botão ou link em foco (ex.: "Jogar novamente"), Enter/Espaço apertam o botão
      if ((e.target as HTMLElement | null)?.closest?.('button, a')) return;
      if (e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        advance();
      }
      if (e.code === 'Escape') {
        // Esc só pula os créditos quando eles estão rolando; nas falas, só adianta
        if (this.rollingCredits) this.skipCredits = true;
        advance();
      }
    });
  }

  /** Espera `ms` ou até o jogador adiantar. */
  private wait(ms: number): Promise<void> {
    return new Promise((resolve) => {
      const t = window.setTimeout(done, ms);
      function done() {
        window.clearTimeout(t);
        resolve();
      }
      this.skip = () => {
        this.skip = null;
        done();
      };
    });
  }

  async play(kind: EndingKind, stats: CombatStats | null, actions: EndingActions): Promise<void> {
    const e = ENDINGS[kind];
    this.skipCredits = false;
    this.root.style.setProperty('--accent', e.accent);
    this.root.className = `end show ${kind}`;
    this.root.innerHTML = `<div class="end-vignette"></div><div class="end-dialog"></div>${
      IS_TOUCH ? '<p class="end-tap">toque na tela para avançar</p>' : ''
    }`;
    await sleep(900);

    // 1. Falas
    const dialog = this.root.querySelector<HTMLElement>('.end-dialog')!;
    for (const line of e.lines) await this.say(dialog, line);
    dialog.classList.add('leaving');
    this.root.querySelector('.end-tap')?.remove();
    await sleep(500);

    // 2. Título do final
    this.root.classList.add('dark');
    const card = document.createElement('div');
    card.className = 'end-card';
    card.innerHTML = `
      <p class="end-tag">${e.tag}</p>
      <h1 class="end-title" data-text="${e.title}">${e.title}</h1>
      <p class="end-sub">${e.subtitle}</p>
      <p class="end-epi">${e.epilogue}</p>
      ${stats ? this.statsHtml(kind, stats) : ''}
      <p class="end-hint">${IS_TOUCH ? 'toque' : 'clique'} para continuar</p>`;
    this.root.appendChild(card);
    await this.wait(9000);
    card.classList.add('leaving');
    await sleep(600);
    card.remove();

    // 3. Créditos
    if (!this.skipCredits) await this.credits();

    // 4. Pós-créditos e botões
    const post = document.createElement('div');
    post.className = 'end-post';
    post.innerHTML = `
      <p class="end-post-tag">CENA PÓS-CRÉDITOS</p>
      <p class="end-post-text">${e.postCredits}</p>
      <div class="end-actions">
        <button type="button" class="end-btn primary" data-a="again">↻ Jogar novamente</button>
        ${actions.onRematch ? '<button type="button" class="end-btn" data-a="rematch">⚔ Revanche contra o Gringo</button>' : ''}
      </div>
      <p class="end-thanks">Obrigado por jogar SHEREX: A Conspiração dos 28 GB.</p>
      <p class="end-social">Siga a Snowdrop no Instagram: <a href="https://www.instagram.com/snowdropio/" target="_blank" rel="noopener noreferrer">@snowdropio</a></p>`;
    this.root.appendChild(post);
    post.querySelector<HTMLButtonElement>('[data-a="again"]')!.addEventListener('click', actions.onPlayAgain);
    post.querySelector<HTMLButtonElement>('[data-a="rematch"]')?.addEventListener('click', () => actions.onRematch?.());
    post.querySelector<HTMLButtonElement>('.end-btn.primary')!.focus();
  }

  private statsHtml(kind: EndingKind, s: CombatStats): string {
    const min = Math.floor(s.time / 60);
    const sec = Math.round(s.time % 60).toString().padStart(2, '0');
    return `
      <ul class="end-stats">
        <li><b>${min}:${sec}</b><span>de luta</span></li>
        <li><b>${s.retries}</b><span>${s.retries === 1 ? 'tentativa extra' : 'tentativas extras'}</span></li>
        <li><b>${s.phasesWon}/${s.phasesTotal}</b><span>fases vencidas</span></li>
        <li><b>${kind === 'justica' ? '28 GB' : '0 GB'}</b><span>recuperados</span></li>
      </ul>`;
  }

  /** Mostra uma fala com efeito de digitação; clique completa o texto e depois avança. */
  private async say(dialog: HTMLElement, line: Line): Promise<void> {
    const c = CHARACTERS[line.who];
    dialog.innerHTML = `
      <div class="end-line" style="--c:${c.color}">
        <i class="end-avatar">${c.avatar}</i>
        <div><b>${c.name}</b><p></p></div>
        <span class="end-next">▸</span>
      </div>`;
    const p = dialog.querySelector('p')!;
    const chars = [...line.text];
    let typed = 0;
    let full = false;
    this.skip = () => (full = true);
    // Digitação pelo relógio real: a mesma velocidade em qualquer computador
    const start = performance.now();
    const speed = Math.min(30, c.typingMsPerChar);
    while (typed < chars.length && !full) {
      await sleep(16);
      const n = Math.min(chars.length, Math.floor((performance.now() - start) / speed) + 1);
      if (n !== typed) {
        typed = n;
        p.textContent = chars.slice(0, typed).join('');
      }
    }
    p.textContent = line.text;
    dialog.querySelector('.end-line')!.classList.add('done');
    await this.wait(1600 + line.text.length * 35);
  }

  private async credits(): Promise<void> {
    const roll = document.createElement('div');
    roll.className = 'end-credits';
    roll.innerHTML = `
      <div class="end-roll">
        <h2>SHEREX</h2>
        <p class="end-roll-sub">A Conspiração dos 28 GB</p>
        ${CREDITS.map(([a, b]) => `<p class="end-credit"><span>${a}</span><b>${b}</b></p>`).join('')}
        <p class="end-roll-end">fim.</p>
      </div>
`;
    this.root.appendChild(roll);
    // Botão (e não só um aviso): funciona com toque, clique e, no PC, também com Esc
    const skip = document.createElement('button');
    skip.type = 'button';
    skip.className = 'end-skip';
    skip.innerHTML = IS_TOUCH ? 'Pular créditos <span class="end-skip-ico">⏭</span>' : '<kbd>Esc</kbd> pular créditos';
    skip.addEventListener('click', () => {
      this.skipCredits = true;
      this.skip?.();
    });
    this.root.appendChild(skip);
    this.rollingCredits = true;
    await this.wait(14000);
    this.rollingCredits = false;
    roll.classList.add('leaving');
    skip.remove();
    await sleep(600);
    roll.remove();
  }
}
