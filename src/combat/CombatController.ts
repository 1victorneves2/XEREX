import type { Engine } from '@babylonjs/core/Engines/engine';
import { ArenaScene } from './ArenaScene';
import { CombatInput } from './CombatInput';
import { CombatHUD, type HeroStatus } from './CombatHUD';
import { Effects } from './Effects';
import type { Fighter, Team } from './Fighter';
import { overlap, type Box } from './HitboxSystem';
import type { Projectile } from './Projectile';
import type { CombatWorld } from './types';
import { Elgato, SPECIAL_COST, COMBO_COST } from '../characters/Elgato';
import { GrokAlly } from '../characters/Grok';
import { CombatSfx } from '../ui/Sfx';
import { IS_TOUCH } from '../ui/touch/device';
import { TouchCombatPad } from './TouchCombatPad';

/** Uma fase da batalha (inimigos, introdução e regras próprias). */
export interface Phase {
  readonly title: string;
  /** Cria os inimigos e roda a introdução. */
  start(world: CombatController): Promise<void>;
  /** Lutadores que precisam cair para vencer. */
  readonly enemies: Fighter[];
  update(dt: number, world: CombatController): void;
  /** Recoloca tudo para tentar de novo. */
  reset(world: CombatController): void;
  /** Texto e botões da vitória (ou world.advance() para a próxima fase). */
  onVictory(world: CombatController): void;
  /** Condição de vitória própria (padrão: todos os inimigos caídos). */
  isComplete?(world: CombatController): boolean;
}

export interface CombatOptions {
  /** Sem inimigos: só a arena e o Elgato (etapa 1 do combate). */
  sandbox?: boolean;
  /** Fases em sequência (Fase 1, Fase 2...). */
  phases?: Phase[];
  /** Jogar desde o início da campanha. */
  onRestartCampaign: () => void;
  /** Leva a luta ao final da história (Justiça na vitória, Traição na derrota). */
  onEnding?: (kind: EndingKind, stats: CombatStats) => void;
}

export type EndingKind = 'justica' | 'traicao';

/** Números da batalha mostrados no final. */
export interface CombatStats {
  /** Segundos de luta (somando as fases e as tentativas). */
  time: number;
  /** Quantas vezes o jogador tentou de novo. */
  retries: number;
  /** Fases vencidas. */
  phasesWon: number;
  /** Fases jogadas nesta luta (a Revanche começa direto no Gringo). */
  phasesTotal: number;
}

/**
 * Controla a luta: ciclo de atualização, revezamento dos inimigos,
 * projéteis, pausa, vitória/derrota e "tentar de novo" sem reiniciar a campanha.
 */
export class CombatController implements CombatWorld {
  readonly arena: ArenaScene;
  readonly input = new CombatInput();
  readonly hud: CombatHUD;
  readonly effects: Effects;
  readonly player: Elgato;
  readonly fighters: Fighter[] = [];
  private projectiles: Projectile[] = [];
  time = 0;
  private totalTime = 0;
  private retries = 0;
  private phasesWon = 0;
  private startIndex = 0;
  private stopTime = 0;
  private enemyTurn = 0;
  private paused = false;
  /** Fora de luta (introdução, resultado). */
  private frozen = true;
  private ended = false;
  private endTimer = -1;
  private opts: CombatOptions;
  private phase: Phase | null;
  private phases: Phase[];
  private phaseIndex = 0;
  /** Aliado de suporte (só fora do treino). */
  readonly grok: GrokAlly | null = null;
  /** Botões na tela (só no celular). */
  readonly pad: TouchCombatPad | null = null;

  constructor(engine: Engine, uiRoot: HTMLElement, opts: CombatOptions) {
    this.opts = opts;
    this.phases = opts.phases ?? [];
    this.phase = this.phases[0] ?? null;
    this.arena = new ArenaScene(engine);
    this.hud = new CombatHUD(uiRoot);
    this.hud.attach(this.arena.scene, this.arena.camera);
    this.effects = new Effects(this.arena.scene, this.hud);
    this.player = new Elgato(this.arena.scene, this.input);
    this.player.place(-7);
    this.addFighter(this.player);
    if (this.phase) {
      this.grok = new GrokAlly(this.arena.scene);
      this.grok.place(-9.5);
      this.addFighter(this.grok);
    }
    this.hud.setHero(this.heroStatus());
    if (IS_TOUCH) this.pad = new TouchCombatPad(this.hud.root, this.input, this.hud.overlayEl);

    this.arena.scene.onBeforeRenderObservable.add(() => this.tick(Math.min(0.05, engine.getDeltaTime() / 1000)));
  }

  get scene() {
    return this.arena.scene;
  }

  /** Começa a fase (ou o modo treino). */
  async begin(): Promise<void> {
    this.hud.showControls(10);
    if (this.phase) {
      this.hud.setPhase(this.phase.title);
      await this.phase.start(this);
      this.hud.setEnemies(this.phase.enemies);
    } else {
      this.hud.setPhase('TREINO');
    }
    this.hud.announce('LUTE!', 'fight');
    CombatSfx.bell();
    this.frozen = false;
  }

  // ---------- CombatWorld ----------

  opponentsOf(f: Fighter): Fighter[] {
    return this.fighters.filter((o) => o.team !== f.team && o.alive && o.targetable);
  }

  addFighter(f: Fighter): void {
    this.fighters.push(f);
  }

  removeFighter(f: Fighter): void {
    const i = this.fighters.indexOf(f);
    if (i >= 0) this.fighters.splice(i, 1);
    f.dispose();
  }

  spawnProjectile(p: Projectile): void {
    this.projectiles.push(p);
  }

  strikeProjectiles(box: Box, team: Team): void {
    for (const p of this.projectiles) {
      if (p.dead || p.team === team || !p.breakable) continue;
      if (overlap(box, p.box)) {
        p.dead = true;
        this.effects.burst(p.x, p.y, p.color, 10, 5);
        if (team === 'hero') this.player.energy = Math.min(this.player.maxEnergy, this.player.energy + 4);
        CombatSfx.hit(false);
      }
    }
  }

  enemyMayAct(): boolean {
    return this.enemyTurn <= 0 && !this.frozen;
  }

  takeEnemyTurn(seconds: number): void {
    this.enemyTurn = seconds;
  }

  comboWithAlly(): boolean {
    const g = this.grok;
    if (!g || this.frozen) return false;
    const target = this.opponentsOf(this.player)
      .filter((e) => e.essential)
      .sort((a, b) => Math.abs(a.x - this.player.x) - Math.abs(b.x - this.player.x))[0];
    if (!target) return false;
    this.player.facing = target.x >= this.player.x ? 1 : -1;
    g.combo(target, this);
    this.hitStop(0.12);
    this.arena.shake(0.35, 0.4);
    return true;
  }

  /** Pausa a luta para uma cena curta dentro da fase (sem fim de luta). */
  setCutscene(on: boolean): void {
    this.frozen = on;
    if (on) this.input.clear();
  }

  get currentPhase(): number {
    return this.phaseIndex;
  }

  /** Vai para a próxima fase sem sair da arena. */
  async advance(): Promise<void> {
    const next = this.phases[this.phaseIndex + 1];
    if (!next) return;
    this.phasesWon++;
    this.hud.hideOverlay();
    this.frozen = true;
    // Remove todos os vilões que sobraram (inclusive cópias do Craude), vivos ou caídos
    for (const f of [...this.fighters]) if (f.team !== 'hero') this.removeFighter(f);
    this.projectiles.forEach((p) => p.dispose());
    this.projectiles = [];
    this.phaseIndex++;
    this.phase = next;
    // Fôlego entre as fases
    this.player.hp = Math.min(this.player.maxHp, this.player.hp + 40);
    this.player.energy = Math.max(this.player.energy, 50);
    this.ended = false;
    this.endTimer = -1;
    this.time = 0;
    this.enemyTurn = 1;
    this.hud.setPhase(next.title);
    this.hud.setEnemies([]);
    await next.start(this);
    this.hud.setEnemies(next.enemies);
    this.hud.announce('LUTE!', 'fight');
    CombatSfx.bell();
    this.input.clear();
    this.frozen = false;
  }

  /** Começa direto numa fase (atalho de teste ?arena=gringo). */
  skipTo(index: number): void {
    this.phaseIndex = Math.max(0, Math.min(this.phases.length - 1, index));
    this.startIndex = this.phaseIndex;
    this.phase = this.phases[this.phaseIndex] ?? null;
  }

  hitStop(seconds: number): void {
    this.stopTime = Math.max(this.stopTime, seconds);
  }

  // ---------- Ciclo ----------

  private heroStatus(): HeroStatus {
    const p = this.player;
    return {
      fighter: p,
      energy: p.energy,
      maxEnergy: p.maxEnergy,
      specialCost: SPECIAL_COST,
      specialReady: p.energyReady,
      dodgeCooldown: p.dodgeCooldown,
      comboReady: this.grok ? p.energy >= COMBO_COST : null,
    };
  }

  private tick(dt: number): void {
    this.input.update(dt);
    // Sem pausa durante as cenas (introdução, troca de fase, núcleo caindo): só na luta
    if (this.input.pressed('pause') && !this.ended && (!this.frozen || this.paused)) this.togglePause();
    const status = this.heroStatus();
    this.hud.update(this.paused ? 0 : dt, status);
    this.pad?.update(status, !this.paused && !this.frozen && !this.ended && this.endTimer < 0);
    if (this.paused) return;
    this.effects.update(dt);
    if (this.stopTime > 0) {
      this.stopTime -= dt;
      return;
    }
    if (this.frozen) {
      // Introdução: só a animação de "parado"
      for (const f of this.fighters) f.update(0.0001, this);
      return;
    }
    this.time += dt;
    this.totalTime += dt;
    this.enemyTurn -= dt;

    for (const f of [...this.fighters]) f.update(dt, this);
    for (const p of this.projectiles) {
      p.update(dt);
      if (p.dead) continue;
      for (const f of this.fighters) {
        if (f.team === p.team || !f.alive || !f.targetable) continue;
        if (overlap(p.box, f.hurtbox)) {
          const landed = f.takeHit({ damage: p.damage, knockX: p.knockX * Math.sign(p.vx || 1), knockY: 2, stun: 0.3 }, this);
          if (landed || f.state === 'dodge') {
            if (landed) p.dead = true;
          }
        }
      }
    }
    this.projectiles = this.projectiles.filter((p) => {
      if (p.dead) p.dispose();
      return !p.dead;
    });

    this.phase?.update(dt, this);
    this.followCamera();
    this.checkEnd(dt);
  }

  private followCamera(): void {
    const enemies = this.phase?.enemies.filter((e) => e.alive) ?? [];
    const xs = [this.player.x, this.player.x, ...enemies.map((e) => e.x)];
    this.arena.follow(xs.reduce((a, b) => a + b, 0) / xs.length, this.player.x);
  }

  private checkEnd(dt: number): void {
    if (this.ended) return;
    if (this.endTimer >= 0) {
      this.endTimer -= dt;
      if (this.endTimer < 0) this.finish();
      return;
    }
    if (!this.player.alive) {
      this.hud.announce('K.O.', 'ko');
      this.endTimer = 1.4;
    } else if (this.phase && (this.phase.isComplete ? this.phase.isComplete(this) : this.phase.enemies.every((e) => !e.alive))) {
      this.hud.announce('K.O.', 'ko');
      this.endTimer = 1.6;
    }
  }

  private finish(): void {
    this.ended = true;
    this.frozen = true;
    if (!this.player.alive) {
      const actions = [{ label: '↻ Tentar de novo', primary: true, run: () => this.retry() }];
      if (this.opts.onEnding && this.phase) actions.push({ label: 'Desistir (final Traição)', primary: false, run: () => this.endGame('traicao') });
      else actions.push({ label: 'Voltar ao início', primary: false, run: () => this.opts.onRestartCampaign() });
      this.hud.showResult(
        'lose',
        'DERROTA',
        'O Gringo está quase conseguindo os 28 GB. O Grok ainda segura o portal aberto: tente de novo! Se desistir, a transferência termina.',
        actions,
      );
    } else {
      this.phase?.onVictory(this);
    }
  }

  /** Recomeça a fase atual sem reiniciar a campanha. */
  retry(): void {
    this.retries++;
    this.hud.hideOverlay();
    this.projectiles.forEach((p) => p.dispose());
    this.projectiles = [];
    this.player.reset(-7);
    this.player.energy = 0;
    this.grok?.reset(-9.5);
    this.phase?.reset(this);
    this.hud.setEnemies(this.phase?.enemies ?? []);
    this.ended = false;
    this.endTimer = -1;
    this.paused = false;
    this.time = 0;
    this.enemyTurn = 1;
    this.input.clear();
    this.hud.announce('LUTE!', 'fight');
    CombatSfx.bell();
    this.frozen = false;
  }

  private togglePause(): void {
    this.paused = !this.paused;
    if (this.paused) {
      this.hud.showPause(
        () => this.togglePause(),
        () => {
          this.paused = false;
          this.retry();
        },
      );
    } else {
      this.hud.hideOverlay();
      this.input.clear();
    }
  }

  /** Mostra uma tela de resultado personalizada (usada pelas fases). */
  showResult(...args: Parameters<CombatHUD['showResult']>): void {
    this.hud.showResult(...args);
  }

  restartCampaign(): void {
    this.opts.onRestartCampaign();
  }

  get stats(): CombatStats {
    return { time: this.totalTime, retries: this.retries, phasesWon: this.phasesWon + (this.ended && this.player.alive ? 1 : 0), phasesTotal: this.phases.length - this.startIndex };
  }

  /** Há um final da história conectado (fora do modo treino). */
  get hasEnding(): boolean {
    return !!this.opts.onEnding;
  }

  /** Encerra a batalha e segue para o final da história. */
  endGame(kind: EndingKind): void {
    this.hud.hideOverlay();
    this.frozen = true;
    this.ended = true;
    this.opts.onEnding?.(kind, this.stats);
  }

  /** Desmonta a arena (cena, HUD e teclado) ao voltar para o quarto. */
  dispose(): void {
    this.paused = true;
    this.input.dispose();
    this.pad?.dispose();
    this.hud.dispose();
    document.body.classList.remove('arena-glitch');
    this.arena.scene.dispose();
  }
}
