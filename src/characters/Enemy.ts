import type { Scene } from '@babylonjs/core/scene';
import type { Color3 } from '@babylonjs/core/Maths/math.color';
import { Fighter, type Rig } from '../combat/Fighter';
import type { CombatWorld } from '../combat/types';

/** Base dos inimigos: utilidades de IA simples (distância, aproximar, falas). */
export abstract class Enemy extends Fighter {
  /** Tempo até poder atacar de novo. */
  protected cooldown = 1;
  protected lines: Record<string, string[]> = {};
  private saidAt = -99;

  constructor(scene: Scene, name: string, color: Color3, maxHp: number, rig: Rig) {
    super(scene, name, color, 'villain', maxHp, rig);
  }

  protected target(world: CombatWorld): Fighter {
    return world.player;
  }

  protected dx(world: CombatWorld): number {
    return this.target(world).x - this.x;
  }

  protected face(world: CombatWorld): void {
    const d = this.dx(world);
    if (Math.abs(d) > 0.05) this.facing = d > 0 ? 1 : -1;
  }

  /** Anda em direção a `x` (ou se afasta, com velocidade negativa). */
  protected walk(dirX: number, speed: number, dt: number): void {
    const target = Math.sign(dirX) * speed;
    const dv = target - this.vx;
    this.vx += Math.sign(dv) * Math.min(Math.abs(dv), 40 * dt);
    if (this.grounded) this.setState(Math.abs(this.vx) > 0.4 ? 'run' : 'idle');
  }

  protected stop(dt: number): void {
    this.walk(0, 0, dt);
  }

  /** Fala uma das falas do grupo (com intervalo mínimo entre falas). */
  talk(world: CombatWorld, group: string, force = false): void {
    const list = this.lines[group];
    if (!list?.length) return;
    if (!force && world.time - this.saidAt < 3.5) return;
    this.saidAt = world.time;
    world.hud.say(this, list[Math.floor(Math.random() * list.length)]);
  }

  /** Pula para alcançar o jogador numa plataforma. */
  protected chaseUp(world: CombatWorld): void {
    const p = this.target(world);
    if (this.grounded && p.grounded && p.y - this.y > 1.5 && Math.abs(this.dx(world)) < 2.6) {
      this.vy = 13.6;
      this.grounded = false;
      this.setState('jump');
    }
    // Desce se o jogador estiver embaixo
    if (this.grounded && this.y > 1.5 && p.y < 0.5 && Math.abs(this.dx(world)) < 3) {
      this.dropping = true;
      this.grounded = false;
      this.vy = -2;
    }
  }

  reset(x: number): void {
    super.reset(x);
    this.cooldown = 1.2;
  }

  protected onHurt(_damage: number, world: CombatWorld): void {
    this.cooldown = Math.max(this.cooldown, 0.35);
    if (this.hp / this.maxHp < 0.3) this.talk(world, 'low');
    else if (Math.random() < 0.3) this.talk(world, 'hurt');
  }
}
