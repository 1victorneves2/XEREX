import type { Engine } from '@babylonjs/core/Engines/engine';
import { ArenaScene } from './ArenaScene';
import { CombatInput } from './CombatInput';
import { CombatHUD, type HeroStatus } from './CombatHUD';
import { Effects } from './Effects';
import type { Fighter, Team } from './Fighter';
import { overlap, type Box } from './HitboxSystem';
import type { Projectile } from './Projectile';
import type { CombatWorld } from './types';
import { Elgato, SPECIAL_COST } from '../characters/Elgato';
import { CombatSfx } from '../ui/Sfx';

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
  /** Texto e botões da vitória. */
  onVictory(world: CombatController): void;
}

export interface CombatOptions {
  /** Sem inimigos: só a arena e o Elgato (etapa 1 do combate). */
  sandbox?: boolean;
  phase?: Phase;
  /** Jogar desde o início da campanha. */
  onRestartCampaign: () => void;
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
  private stopTime = 0;
  private enemyTurn = 0;
  private paused = false;
  /** Fora de luta (introdução, resultado). */
  private frozen = true;
  private ended = false;
  private endTimer = -1;
  private opts: CombatOptions;
  private phase: Phase | null;

  constructor(engine: Engine, uiRoot: HTMLElement, opts: CombatOptions) {
    this.opts = opts;
    this.phase = opts.phase ?? null;
    this.arena = new ArenaScene(engine);
    this.hud = new CombatHUD(uiRoot);
    this.hud.attach(this.arena.scene, this.arena.camera);
    this.effects = new Effects(this.arena.scene, this.hud);
    this.player = new Elgato(this.arena.scene, this.input);
    this.player.place(-7);
    this.addFighter(this.player);
    this.hud.setHero(this.heroStatus());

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
    return this.fighters.filter((o) => o.team !== f.team && o.alive);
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
    };
  }

  private tick(dt: number): void {
    this.input.update(dt);
    if (this.input.pressed('pause') && !this.ended) this.togglePause();
    this.hud.update(this.paused ? 0 : dt, this.heroStatus());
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
    this.enemyTurn -= dt;

    for (const f of [...this.fighters]) f.update(dt, this);
    for (const p of this.projectiles) {
      p.update(dt);
      if (p.dead) continue;
      for (const f of this.fighters) {
        if (f.team === p.team || !f.alive) continue;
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
    this.arena.follow(xs.reduce((a, b) => a + b, 0) / xs.length);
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
    } else if (this.phase && this.phase.enemies.every((e) => !e.alive)) {
      this.hud.announce('K.O.', 'ko');
      this.endTimer = 1.6;
    }
  }

  private finish(): void {
    this.ended = true;
    this.frozen = true;
    if (!this.player.alive) {
      this.hud.showResult('lose', 'DERROTA', 'O Gringo está quase conseguindo os 28 GB. O Grok ainda segura o portal aberto: tente de novo!', [
        { label: '↻ Tentar de novo', primary: true, run: () => this.retry() },
        { label: 'Voltar ao início', run: () => this.opts.onRestartCampaign() },
      ]);
    } else {
      this.phase?.onVictory(this);
    }
  }

  /** Recomeça a fase atual sem reiniciar a campanha. */
  retry(): void {
    this.hud.hideOverlay();
    this.projectiles.forEach((p) => p.dispose());
    this.projectiles = [];
    this.player.reset(-7);
    this.player.energy = 0;
    this.phase?.reset(this);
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
}
