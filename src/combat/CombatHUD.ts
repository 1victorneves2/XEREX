import './combat.css';
import type { Scene } from '@babylonjs/core/scene';
import type { Camera } from '@babylonjs/core/Cameras/camera';
import { Matrix, Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { Fighter } from './Fighter';
import { CombatSfx as Sfx } from '../ui/Sfx';
import { IS_TOUCH } from '../ui/touch/device';
import { padChip } from './touchIcons';

/** O que o HUD precisa ler do jogador. */
export interface HeroStatus {
  fighter: Fighter;
  energy: number;
  maxEnergy: number;
  specialCost: number;
  specialReady: boolean;
  dodgeCooldown: number;
  /** Combo com o Grok disponível (null = Grok fora da luta). */
  comboReady: boolean | null;
}

interface Floater {
  el: HTMLElement;
  x: number;
  y: number;
  life: number;
  max: number;
  rise: number;
}

interface Bar {
  f: Fighter;
  fill: HTMLElement;
  ghost: HTMLElement;
  ghostValue: number;
  row: HTMLElement;
}

/** Dica de controles que aparece no começo da luta. */
const CONTROLS_HINT = IS_TOUCH
  ? `<span>${padChip('move')} segure para andar</span>
     <span>${padChip('jump')} pulo duplo: toque 2×</span>
     <span>${padChip('attack')} 3 golpes seguidos</span>`
  : `<span><kbd>A</kbd><kbd>D</kbd> mover</span>
     <span><kbd>Espaço</kbd> pular (2×)</span>
     <span><kbd>S</kbd> descer</span>
     <span><kbd>J</kbd> ataque</span>
     <span><kbd>K</kbd> Modo Insano</span>
     <span><kbd>L</kbd> esquiva</span>
     <span class="needs-grok"><kbd>G</kbd> combo Grok</span>
     <span><kbd>Esc</kbd> pausa</span>`;

/** Lista de controles da pausa (teclado no PC, botões no celular). */
const pauseKeys = (grok: boolean) =>
  IS_TOUCH
    ? `<li>${padChip('left')}${padChip('right')} segure para andar</li>
       <li>${padChip('jump')} pular · no ar, pulo duplo</li>
       <li>${padChip('down')} descer da plataforma</li>
       <li>${padChip('attack')} ataque (3 golpes seguidos)</li>
       <li>${padChip('special')} Modo Insano (gasta energia)</li>
       <li>${padChip('dodge')} esquiva (atravessa golpes)</li>
       ${grok ? `<li>${padChip('combo')} combo com o Grok (energia cheia)</li>` : ''}`
    : `<li><kbd>A</kbd><kbd>D</kbd> mover</li>
       <li><kbd>Espaço</kbd> pular · no ar, pulo duplo</li>
       <li><kbd>S</kbd> descer da plataforma</li>
       <li><kbd>J</kbd> ataque (3 golpes seguidos)</li>
       <li><kbd>K</kbd> Modo Insano (gasta energia)</li>
       <li><kbd>L</kbd> esquiva (atravessa golpes)</li>
       ${grok ? '<li><kbd>G</kbd> combo com o Grok (energia cheia)</li>' : ''}`;

const esc = (s: string) => s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]!);

/**
 * Interface da luta em HTML: vida e energia do Elgato, vida dos inimigos,
 * números de dano, falas sobre os personagens, anúncios ("LUTE!", "K.O."),
 * controles, pausa e tela de resultado.
 */
export class CombatHUD {
  readonly root: HTMLDivElement;
  private scene!: Scene;
  private camera!: Camera;
  private floaters: Floater[] = [];
  private layer: HTMLDivElement;
  private heroBar: Bar | null = null;
  private enemyBars: Bar[] = [];
  private enemyBox: HTMLDivElement;
  private heroBox: HTMLDivElement;
  private energyFill!: HTMLElement;
  private energyEl!: HTMLElement;
  private specialChip!: HTMLElement;
  private dodgeChip!: HTMLElement;
  private comboChip: HTMLElement | null = null;
  private announceEl: HTMLDivElement;
  private phaseEl: HTMLDivElement;
  private controlsEl: HTMLDivElement;
  private overlay: HTMLDivElement;
  private comms: HTMLDivElement;
  private commsTimer = 0;

  constructor(container: HTMLElement) {
    this.root = document.createElement('div');
    this.root.className = 'cb';
    this.root.innerHTML = `
      <div class="cb-hero"></div>
      <div class="cb-phase"></div>
      <div class="cb-enemies"></div>
      <div class="cb-layer"></div>
      <div class="cb-comms"></div>
      <div class="cb-announce"></div>
      <div class="cb-controls">${CONTROLS_HINT}</div>
      <div class="cb-overlay"></div>`;
    container.appendChild(this.root);
    const q = <T extends HTMLElement>(sel: string) => this.root.querySelector(sel) as T;
    this.heroBox = q('.cb-hero');
    this.enemyBox = q('.cb-enemies');
    this.layer = q('.cb-layer');
    this.announceEl = q('.cb-announce');
    this.phaseEl = q('.cb-phase');
    this.controlsEl = q('.cb-controls');
    this.overlay = q('.cb-overlay');
    this.comms = q('.cb-comms');
  }

  /** Camada dos cartões (pausa e resultado): o pad de toque fica abaixo dela. */
  get overlayEl(): HTMLElement {
    return this.overlay;
  }

  attach(scene: Scene, camera: Camera): void {
    this.scene = scene;
    this.camera = camera;
  }

  setHero(h: HeroStatus): void {
    const f = h.fighter;
    this.heroBox.innerHTML = `
      <div class="cb-portrait" style="--c:${f.color.toHexString()}">E</div>
      <div class="cb-hero-info">
        <b>${esc(f.name)}</b>
        <div class="cb-bar hero"><i class="ghost"></i><i class="fill"></i></div>
        <div class="cb-energy"><i class="fill"></i><span class="mark" style="left:${(h.specialCost / h.maxEnergy) * 100}%"></span></div>
        <div class="cb-skills">
          <span class="cb-chip special"><kbd>K</kbd> Modo Insano</span>
          <span class="cb-chip dodge"><kbd>L</kbd> Esquiva</span>
          ${h.comboReady === null ? '' : '<span class="cb-chip combo"><kbd>G</kbd> Combo Grok</span>'}
        </div>
      </div>`;
    this.heroBar = this.makeBar(f, this.heroBox);
    this.energyEl = this.heroBox.querySelector('.cb-energy')!;
    this.energyFill = this.energyEl.querySelector('.fill')!;
    this.specialChip = this.heroBox.querySelector('.special')!;
    this.dodgeChip = this.heroBox.querySelector('.dodge')!;
    this.comboChip = this.heroBox.querySelector('.combo');
    this.root.classList.toggle('has-grok', h.comboReady !== null);
  }

  setEnemies(list: Fighter[]): void {
    this.enemyBox.innerHTML = '';
    this.enemyBars = list.map((f) => {
      const row = document.createElement('div');
      row.className = 'cb-enemy';
      row.style.setProperty('--c', f.color.toHexString());
      row.innerHTML = `<b>${esc(f.name)}</b><div class="cb-bar"><i class="ghost"></i><i class="fill"></i></div>`;
      this.enemyBox.appendChild(row);
      return this.makeBar(f, row);
    });
  }

  private makeBar(f: Fighter, row: HTMLElement): Bar {
    return { f, row, fill: row.querySelector('.fill')!, ghost: row.querySelector('.ghost')!, ghostValue: 1 };
  }

  setPhase(title: string): void {
    // "FASE 1 — NOME": em telas estreitas só o "FASE 1" aparece (combat.css)
    const [num, ...rest] = title.split(' — ');
    this.phaseEl.innerHTML = rest.length ? `<span>${esc(num)}</span><span class="cb-phase-name"> — ${esc(rest.join(' — '))}</span>` : esc(title);
  }

  /** Mensagem grande no centro (LUTE!, K.O., MODO INSANO). */
  announce(text: string, kind: 'fight' | 'ko' | 'special' | 'info' = 'info'): void {
    const el = document.createElement('div');
    el.className = `cb-ann ${kind}`;
    el.textContent = text;
    this.announceEl.appendChild(el);
    window.setTimeout(() => el.remove(), kind === 'special' ? 900 : 1500);
  }

  /** Energia insuficiente: a barra treme. */
  flashMeter(): void {
    this.energyEl?.classList.remove('deny');
    void this.energyEl?.offsetWidth;
    this.energyEl?.classList.add('deny');
  }

  /** Número de dano subindo sobre o alvo. */
  damageNumber(x: number, y: number, dmg: number, heavy: boolean, onHero: boolean): void {
    const el = document.createElement('div');
    el.className = `cb-dmg${heavy ? ' heavy' : ''}${onHero ? ' hero' : ''}`;
    el.textContent = String(dmg);
    this.layer.appendChild(el);
    this.floaters.push({ el, x: x + (Math.random() - 0.5) * 0.4, y, life: 0.8, max: 0.8, rise: 1.2 });
  }

  /** Fala curta sobre a cabeça de um personagem. */
  say(f: Fighter, text: string, seconds = 1.8): void {
    const el = document.createElement('div');
    el.className = 'cb-say';
    el.style.setProperty('--c', f.color.toHexString());
    el.textContent = text;
    this.layer.appendChild(el);
    const fl: Floater = { el, x: f.x, y: f.headY + 0.3, life: seconds, max: seconds, rise: 0 };
    this.floaters.push(fl);
    // acompanha o personagem
    const follow = () => {
      if (fl.life <= 0) return;
      fl.x = f.x;
      fl.y = f.headY + 0.3;
      requestAnimationFrame(follow);
    };
    follow();
  }

  /** Mensagem de rádio (Grok, sistema) no canto inferior. */
  radio(who: string, color: string, text: string, seconds = 3.2): void {
    this.comms.innerHTML = `<b style="color:${color}">${esc(who)}</b> ${esc(text)}`;
    this.comms.classList.add('visible');
    window.clearTimeout(this.commsTimer);
    this.commsTimer = window.setTimeout(() => this.comms.classList.remove('visible'), seconds * 1000);
  }

  showControls(seconds = 9): void {
    this.controlsEl.classList.add('visible');
    window.setTimeout(() => this.controlsEl.classList.remove('visible'), seconds * 1000);
  }

  /** Tela de pausa com controles. */
  showPause(onResume: () => void, onRetry: () => void): void {
    this.overlay.innerHTML = `
      <div class="cb-card">
        <h2>PAUSA</h2>
        <ul class="cb-keys">${pauseKeys(this.root.classList.contains('has-grok'))}</ul>
        <div class="cb-actions">
          <button type="button" class="cb-btn primary" data-a="resume">Continuar</button>
          <button type="button" class="cb-btn" data-a="retry">Reiniciar luta</button>
        </div>
      </div>`;
    this.overlay.classList.add('visible');
    this.overlay.querySelector('[data-a=resume]')!.addEventListener('click', onResume);
    this.overlay.querySelector('[data-a=retry]')!.addEventListener('click', onRetry);
  }

  /** Tela de resultado com botões. */
  /** Clarão branco e contador "28 GB RECUPERADOS". */
  finale(total: number, onDone: () => void): void {
    const el = document.createElement('div');
    el.className = 'cb-finale';
    el.innerHTML = `<div class="flash"></div><div class="count"><b>0</b> GB<small>RECUPERADOS</small></div>`;
    this.root.appendChild(el);
    const num = el.querySelector('b')!;
    Sfx.victory();
    const start = performance.now() + 700;
    const step = () => {
      const k = Math.min(1, Math.max(0, (performance.now() - start) / 1600));
      num.textContent = String(Math.round(total * (1 - Math.pow(1 - k, 2))));
      if (k < 1) requestAnimationFrame(step);
      else
        setTimeout(() => {
          el.classList.add('leaving');
          setTimeout(() => el.remove(), 600);
          onDone();
        }, 1300);
    };
    requestAnimationFrame(step);
  }

  showResult(kind: 'win' | 'lose', title: string, text: string, actions: { label: string; primary?: boolean; run: () => void }[]): void {
    this.overlay.innerHTML = `
      <div class="cb-card ${kind}">
        <h2>${esc(title)}</h2>
        <p>${esc(text)}</p>
        <div class="cb-actions"></div>
      </div>`;
    const box = this.overlay.querySelector('.cb-actions')!;
    for (const a of actions) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `cb-btn${a.primary ? ' primary' : ''}`;
      b.textContent = a.label;
      b.addEventListener('click', a.run);
      box.appendChild(b);
    }
    this.overlay.classList.add('visible');
    (box.querySelector('.primary') as HTMLElement | null)?.focus();
  }

  hideOverlay(): void {
    this.overlay.classList.remove('visible');
    this.overlay.innerHTML = '';
  }

  update(dt: number, hero: HeroStatus): void {
    // Barras com "fantasma" (o dano recente some devagar, como em jogos de luta)
    for (const b of [this.heroBar, ...this.enemyBars]) {
      if (!b) continue;
      const v = Math.max(0, b.f.hp / b.f.maxHp);
      b.fill.style.width = `${v * 100}%`;
      b.ghostValue = v > b.ghostValue ? v : b.ghostValue - Math.min(b.ghostValue - v, dt * 0.35);
      b.ghost.style.width = `${b.ghostValue * 100}%`;
      b.row.classList.toggle('down', !b.f.alive);
      b.row.classList.toggle('low', v > 0 && v < 0.3);
    }
    if (this.energyFill) {
      this.energyFill.style.width = `${(hero.energy / hero.maxEnergy) * 100}%`;
      this.energyEl.classList.toggle('ready', hero.energy >= hero.specialCost);
      this.specialChip.classList.toggle('ready', hero.specialReady);
      this.dodgeChip.classList.toggle('cooling', hero.dodgeCooldown > 0);
      this.comboChip?.classList.toggle('ready', !!hero.comboReady);
      this.energyEl.classList.toggle('full', !!hero.comboReady);
    }

    // Projeta números e falas da cena 3D para a tela
    if (!this.scene) return;
    const engine = this.scene.getEngine();
    const rw = engine.getRenderWidth();
    const rh = engine.getRenderHeight();
    const canvas = engine.getRenderingCanvas()!;
    const sx = canvas.clientWidth / rw;
    const sy = canvas.clientHeight / rh;
    const vp = this.camera.viewport.toGlobal(rw, rh);
    const tm = this.scene.getTransformMatrix();
    for (let i = this.floaters.length - 1; i >= 0; i--) {
      const f = this.floaters[i];
      f.life -= dt;
      if (f.life <= 0) {
        f.el.remove();
        this.floaters.splice(i, 1);
        continue;
      }
      const k = 1 - f.life / f.max;
      const p = Vector3.Project(new Vector3(f.x, f.y + f.rise * k, -0.5), Matrix.IdentityReadOnly, tm, vp);
      let x = p.x * sx;
      // No celular (tela estreita) as falas não podem sair pela borda
      if (IS_TOUCH) {
        const half = f.el.offsetWidth / 2 + 6;
        x = Math.max(half, Math.min(canvas.clientWidth - half, x));
      }
      f.el.style.transform = `translate(${x}px, ${p.y * sy}px) translate(-50%, -100%)`;
      f.el.style.opacity = String(Math.min(1, f.life / 0.25));
    }
  }

  dispose(): void {
    this.root.remove();
  }
}
