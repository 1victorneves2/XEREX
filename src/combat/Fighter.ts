import type { Scene } from '@babylonjs/core/scene';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { ARENA_HALF_WIDTH } from './ArenaScene';
import { overlap, type Box, type Hit } from './HitboxSystem';
import type { CombatWorld } from './types';

export type FighterState = 'idle' | 'run' | 'jump' | 'attack' | 'hurt' | 'dodge' | 'dead';
export type Team = 'hero' | 'villain';

/** Pose alvo do esqueleto (radianos). Os valores são suavizados a cada quadro. */
export interface Pose {
  lean: number;
  bob: number;
  head: number;
  armL: number;
  armR: number;
  /** Abertura lateral dos braços. */
  spreadL: number;
  spreadR: number;
  legL: number;
  legR: number;
  /** Esticar o braço/perna do golpe (escala). */
  reachR: number;
  reachLegR: number;
}

const NEUTRAL: Pose = { lean: 0, bob: 0, head: 0, armL: 0, armR: 0, spreadL: 0.12, spreadR: 0.12, legL: 0, legR: 0, reachR: 1, reachLegR: 1 };

/** Esqueleto simples: pivôs que a animação procedural gira. */
export interface Rig {
  /** Gira para o lado que o lutador olha. */
  root: TransformNode;
  /** Quadril: inclina e balança. */
  body: TransformNode;
  head?: TransformNode;
  armL?: TransformNode;
  armR?: TransformNode;
  legL?: TransformNode;
  legR?: TransformNode;
  /** Materiais que piscam em branco ao tomar dano. */
  flash: StandardMaterial[];
}

/** Um golpe: tempo, hitbox relativa e efeito. */
export interface Move {
  id: string;
  duration: number;
  /** Janela ativa da hitbox [início, fim] em segundos. */
  active: [number, number];
  /** Hitbox relativa: dx à frente, dy acima dos pés. */
  hitbox: { dx: number; dy: number; w: number; h: number };
  damage: number;
  knockX: number;
  knockY?: number;
  stun?: number;
  heavy?: boolean;
  /** Velocidade para frente durante o golpe. */
  lunge?: number;
  /** Acerta de novo a cada N segundos (sequências). */
  multiHit?: number;
  /** A partir daqui, outro golpe pode emendar. */
  cancelFrom?: number;
  /** Não é interrompido por dano (super armor). */
  armor?: boolean;
  pose?: (p: Pose, k: number) => void;
  /** Golpe que emenda automaticamente ao terminar. */
  next?: Move;
  onStart?: () => void;
  onHit?: (target: Fighter) => void;
}

/**
 * Base de todos os lutadores da arena: física 2D (gravidade, pulo,
 * plataformas de uma via, limites), estados, golpes com hitbox,
 * dano com invulnerabilidade e animação procedural do esqueleto.
 */
export abstract class Fighter {
  readonly name: string;
  readonly color: Color3;
  readonly team: Team;
  readonly rig: Rig;
  x = 0;
  y = 0;
  vx = 0;
  vy = 0;
  facing: 1 | -1 = 1;
  grounded = true;
  hp: number;
  readonly maxHp: number;
  state: FighterState = 'idle';
  stateTime = 0;
  /** Invulnerável enquanto > 0. */
  invuln = 0;
  /** Multiplicador de dano recebido (escudos). */
  damageScale = 1;
  width = 0.8;
  height = 1.8;
  gravity = 34;
  /** Lutadores "chefes" contam para a vitória; clones não. */
  essential = true;
  /** Inimigos não miram nem acertam (o Grok, aliado de suporte). */
  targetable = true;
  /** Não é empurrado nem atordoado (o núcleo). */
  immovable = false;
  /** Chefes: golpes leves não interrompem (só os pesados). */
  superArmor = false;
  /** Marcado pela Análise de Fraqueza do Grok: recebe mais dano enquanto > 0. */
  vulnerable = 0;
  private marker: import('@babylonjs/core/Meshes/mesh').Mesh | null = null;
  /** Quando true, atravessa a plataforma para baixo. */
  dropping = false;
  move: Move | null = null;
  private hitTargets = new Set<Fighter>();
  private lastMultiHit = 0;
  private pose: Pose = { ...NEUTRAL };
  private flashTime = 0;
  private baseEmissive: Color3[];
  private bodyBaseY: number;
  protected anim = 0;
  protected scene: Scene;

  constructor(scene: Scene, name: string, color: Color3, team: Team, maxHp: number, rig: Rig) {
    this.scene = scene;
    this.name = name;
    this.color = color;
    this.team = team;
    this.maxHp = this.hp = maxHp;
    this.rig = rig;
    this.baseEmissive = rig.flash.map((m) => m.emissiveColor.clone());
    this.bodyBaseY = rig.body.position.y;
  }

  get alive(): boolean {
    return this.state !== 'dead';
  }

  get hurtbox(): Box {
    return { x: this.x, y: this.y, w: this.width, h: this.height };
  }

  /** Ponto acima da cabeça (para números de dano e falas). */
  get headY(): number {
    return this.y + this.height + 0.25;
  }

  place(x: number, y = 0): void {
    this.x = x;
    this.y = y;
    this.vx = this.vy = 0;
    this.sync();
  }

  setState(s: FighterState): void {
    if (this.state === s) return;
    this.state = s;
    this.stateTime = 0;
    if (s !== 'attack') this.move = null;
  }

  /** Pode agir (não está atacando, tomando dano, esquivando ou derrotado). */
  get free(): boolean {
    return this.state === 'idle' || this.state === 'run' || this.state === 'jump';
  }

  startMove(m: Move): void {
    this.setState('attack');
    this.stateTime = 0;
    this.move = m;
    this.hitTargets.clear();
    this.lastMultiHit = 0;
    m.onStart?.();
  }

  /** Decide o que fazer neste quadro (IA ou controle do jogador). */
  protected abstract think(dt: number, world: CombatWorld): void;

  /** Animações próprias do personagem (cauda, brilho, partes extras). */
  protected decorate(_dt: number, _pose: Pose): void {}

  update(dt: number, world: CombatWorld): void {
    this.stateTime += dt;
    this.anim += dt;
    this.invuln = Math.max(0, this.invuln - dt);
    if (this.vulnerable > 0) {
      this.vulnerable -= dt;
      if (this.marker) {
        this.marker.setEnabled(this.vulnerable > 0 && this.alive);
        this.marker.rotation.z += dt * 4;
        this.marker.position.set(this.x, this.y + this.height + 0.5 + Math.sin(this.anim * 6) * 0.05, 0);
      }
    }

    if (this.state !== 'dead') this.think(dt, world);

    // Golpe em andamento
    if (this.state === 'attack' && this.move) {
      const m = this.move;
      if (m.lunge !== undefined) this.vx = m.lunge * this.facing;
      const t = this.stateTime;
      if (t >= m.active[0] && t <= m.active[1]) {
        if (m.multiHit && t - this.lastMultiHit >= m.multiHit) {
          this.hitTargets.clear();
          this.lastMultiHit = t;
        }
        this.resolveHits(world, m);
      }
      if (t >= m.duration) {
        if (m.next) this.startMove(m.next);
        else this.setState(this.grounded ? 'idle' : 'jump');
      }
    }
    if (this.state === 'hurt' && this.stateTime > this.hurtStun) this.setState(this.grounded ? 'idle' : 'jump');

    this.physics(dt, world);
    this.animate(dt);
  }

  private hurtStun = 0.3;

  private resolveHits(world: CombatWorld, m: Move): void {
    const box: Box = {
      x: this.x + m.hitbox.dx * this.facing,
      y: this.y + m.hitbox.dy,
      w: m.hitbox.w,
      h: m.hitbox.h,
    };
    for (const target of world.opponentsOf(this)) {
      if (this.hitTargets.has(target) || !target.alive) continue;
      if (!overlap(box, target.hurtbox)) continue;
      this.hitTargets.add(target);
      const dir = Math.sign(target.x - this.x) || this.facing;
      const landed = target.takeHit(
        { damage: m.damage, knockX: m.knockX * dir, knockY: m.knockY ?? 0, stun: m.stun ?? 0.3, heavy: m.heavy },
        world,
      );
      if (landed) {
        m.onHit?.(target);
        this.onLanded(m, target, world);
      }
    }
    world.strikeProjectiles(box, this.team);
  }

  /** O golpe acertou alguém (energia, sons...). */
  protected onLanded(_m: Move, _target: Fighter, _world: CombatWorld): void {}

  /** Recebe um golpe. Retorna false se estava invulnerável. */
  takeHit(hit: Hit, world: CombatWorld): boolean {
    if (!this.alive || this.invuln > 0) return false;
    const damage = Math.max(1, Math.round(hit.damage * this.damageScale * (this.vulnerable > 0 ? 1.6 : 1)));
    this.hp = Math.max(0, this.hp - damage);
    this.flashTime = 0.1;
    world.effects.hit(this, damage, hit.heavy ?? false);
    world.hitStop(hit.heavy ? 0.09 : 0.045);
    world.arena.shake(hit.heavy ? 0.22 : 0.08, hit.heavy ? 0.25 : 0.12);
    this.onHurt(damage, world);
    if (this.hp <= 0) {
      this.die(world, hit);
      return true;
    }
    const armored = this.immovable || (this.superArmor && !hit.heavy) || (this.state === 'attack' && this.move?.armor);
    if (!armored) {
      this.vx = hit.knockX;
      this.vy = Math.max(this.vy, hit.knockY);
      if (hit.knockY > 0) this.grounded = false;
      this.hurtStun = hit.stun;
      this.setState('hurt');
    }
    this.invuln = this.hurtInvuln;
    return true;
  }

  /** Invulnerabilidade depois de tomar dano (o jogador ganha mais). */
  protected hurtInvuln = 0.12;

  protected onHurt(_damage: number, _world: CombatWorld): void {}

  protected die(world: CombatWorld, hit: Hit): void {
    this.setState('dead');
    this.vx = hit.knockX * 1.4;
    this.vy = 7;
    this.grounded = false;
    world.effects.ko(this);
  }

  /** Análise de Fraqueza: marca o lutador (mira verde) e ele recebe mais dano. */
  markVulnerable(seconds: number): void {
    this.vulnerable = Math.max(this.vulnerable, seconds);
    if (!this.marker) {
      const m = MeshBuilder.CreateTorus(`${this.name}_mark`, { diameter: 0.7, thickness: 0.06, tessellation: 6 }, this.scene);
      const mat = new StandardMaterial(`${this.name}_mark_mat`, this.scene);
      mat.emissiveColor = new Color3(0.27, 0.94, 0.54);
      mat.disableLighting = true;
      m.material = mat;
      m.isPickable = false;
      m.rotation.x = Math.PI / 2;
      this.marker = m;
    }
    this.marker.setEnabled(true);
    this.onMarked();
  }

  protected onMarked(): void {}

  /** Interrompe o golpe atual (mesmo com super armor). */
  interrupt(stun: number): void {
    if (!this.alive || this.immovable) return;
    this.hurtStun = stun;
    this.vx = -this.facing * 3;
    this.setState('hurt');
    this.flashTime = 0.15;
  }

  /** Revive com vida cheia (tentar de novo). */
  reset(x: number): void {
    this.hp = this.maxHp;
    this.invuln = 0;
    this.vulnerable = 0;
    this.marker?.setEnabled(false);
    this.damageScale = 1;
    this.setState('idle');
    this.move = null;
    this.rig.root.setEnabled(true);
    this.place(x);
  }

  private physics(dt: number, world: CombatWorld): void {
    if (this.immovable) {
      this.vx = this.vy = 0;
      this.sync();
      return;
    }
    const prevY = this.y;
    // Integração pela média da velocidade: o pulo tem a mesma altura em qualquer FPS
    const vy0 = this.vy;
    this.vy -= this.gravity * dt;
    this.x += this.vx * dt;
    this.y += ((vy0 + this.vy) / 2) * dt;
    this.grounded = false;

    if (this.vy <= 0 && !this.dropping && this.state !== 'dead') {
      for (const p of world.arena.platforms) {
        if (prevY >= p.y - 0.02 && this.y <= p.y && Math.abs(this.x - p.x) < p.w / 2 + 0.1) {
          this.y = p.y;
          this.vy = 0;
          this.grounded = true;
        }
      }
    }
    if (this.y <= 0) {
      this.y = 0;
      this.vy = 0;
      this.grounded = true;
    }
    if (this.y < 1.6) this.dropping = false;

    const lim = ARENA_HALF_WIDTH - this.width / 2;
    if (this.x < -lim) { this.x = -lim; if (this.vx < 0) this.vx = 0; }
    if (this.x > lim) { this.x = lim; if (this.vx > 0) this.vx = 0; }

    // Atrito no chão fora dos golpes
    if (this.grounded && (this.state === 'hurt' || this.state === 'dead' || this.state === 'idle')) {
      this.vx *= Math.max(0, 1 - dt * 10);
    }
    if (this.state === 'jump' && this.grounded && this.vy <= 0) this.setState('idle');
    if (this.free && !this.grounded && this.state !== 'jump') this.setState('jump');
    this.sync();
  }

  private sync(): void {
    const r = this.rig.root;
    r.position.set(this.x, this.y, 0);
    // Perfil virado levemente para a câmera (3/4)
    const target = this.facing > 0 ? Math.PI / 2 - 0.4 : -Math.PI / 2 + 0.4;
    r.rotation.y += (target - r.rotation.y) * 0.35;
  }

  /** Pose base de cada estado; golpes sobrescrevem com `move.pose`. */
  private targetPose(): Pose {
    const p: Pose = { ...NEUTRAL };
    const t = this.anim;
    switch (this.state) {
      case 'idle':
        p.bob = Math.sin(t * 3) * 0.03;
        p.armL = -0.5; p.armR = -0.7; p.spreadL = 0.25; p.spreadR = 0.25;
        p.lean = 0.08;
        break;
      case 'run': {
        const s = Math.sin(t * 13);
        p.legL = s * 0.9; p.legR = -s * 0.9;
        p.armL = -s * 0.8 - 0.3; p.armR = s * 0.8 - 0.3;
        p.lean = 0.25;
        p.bob = Math.abs(Math.cos(t * 13)) * 0.08;
        break;
      }
      case 'jump':
        p.legL = -0.9; p.legR = 0.4;
        p.armL = -2.2; p.armR = -0.4; p.spreadL = 0.5; p.spreadR = 0.5;
        p.lean = this.vy > 0 ? -0.1 : 0.15;
        break;
      case 'hurt':
        p.lean = -0.45; p.head = -0.3;
        p.armL = 0.6; p.armR = 0.4; p.spreadL = 0.7; p.spreadR = 0.7;
        break;
      case 'dodge':
        p.lean = 0.7; p.bob = -0.35;
        p.legL = -1.1; p.legR = 0.9;
        p.armL = 1.0; p.armR = 1.0;
        break;
      case 'dead':
        p.lean = -1.4; p.bob = -0.5;
        p.armL = -2.6; p.armR = -2.4; p.spreadL = 0.9; p.spreadR = 0.9;
        break;
      case 'attack':
        if (this.move?.pose) this.move.pose(p, Math.min(1, this.stateTime / this.move.duration));
        break;
    }
    return p;
  }

  private animate(dt: number): void {
    const target = this.targetPose();
    const k = Math.min(1, dt * (this.state === 'attack' ? 30 : 16));
    const cur = this.pose;
    for (const key of Object.keys(cur) as (keyof Pose)[]) cur[key] += (target[key] - cur[key]) * k;
    const r = this.rig;
    r.body.rotation.x = cur.lean;
    r.body.position.y = this.bodyBaseY + cur.bob;
    if (r.head) r.head.rotation.x = cur.head;
    if (r.armL) { r.armL.rotation.x = cur.armL; r.armL.rotation.z = cur.spreadL; }
    if (r.armR) { r.armR.rotation.x = cur.armR; r.armR.rotation.z = -cur.spreadR; r.armR.scaling.y = cur.reachR; }
    if (r.legL) r.legL.rotation.x = cur.legL;
    if (r.legR) { r.legR.rotation.x = cur.legR; r.legR.scaling.y = cur.reachLegR; }
    this.decorate(dt, cur);

    // Pisca em branco ao tomar dano; fica translúcido piscando quando invulnerável
    this.flashTime -= dt;
    const flashing = this.flashTime > 0;
    r.flash.forEach((m, i) => {
      if (flashing) m.emissiveColor.set(1, 1, 1);
      else m.emissiveColor.copyFrom(this.baseEmissive[i]);
    });
    const blink = this.invuln > 0.15 && this.state !== 'dodge' && Math.floor(this.anim * 20) % 2 === 0;
    r.root.setEnabled(!blink || this.state === 'dead');
  }

  dispose(): void {
    this.marker?.dispose(false, true);
    this.rig.root.dispose(false, true);
  }
}

/** Cria um pivô filho (articulação). */
export function joint(scene: Scene, name: string, parent: TransformNode, x: number, y: number, z = 0): TransformNode {
  const j = new TransformNode(name, scene);
  j.parent = parent;
  j.position.set(x, y, z);
  return j;
}
