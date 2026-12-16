import type { Scene } from '@babylonjs/core/scene';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { box, emissiveMat, makeMat } from '../world/build';
import { Fighter, joint, type Move, type Pose, type Rig } from '../combat/Fighter';
import type { CombatInput } from '../combat/CombatInput';
import type { CombatWorld } from '../combat/types';
import { CombatSfx as Sfx } from '../ui/Sfx';

const SPEED = 7.2;
const JUMP = 13.6;
const AIR_JUMP = 11;
export const SPECIAL_COST = 50;
const DODGE_TIME = 0.3;
const DODGE_SPEED = 15;
const DODGE_COOLDOWN = 0.65;
const SPECIAL_COOLDOWN = 3;
/** O combo com o Grok (G) gasta a barra inteira. */
export const COMBO_COST = 100;

/** Lutador principal, controlado pelo jogador. */
export class Elgato extends Fighter {
  energy = 0;
  readonly maxEnergy = 100;
  dodgeCooldown = 0;
  specialCooldown = 0;
  private input: CombatInput;
  private combo = 0;
  private sinceAttack = 9;
  private airJumps = 1;
  private tail: TransformNode[] = [];
  private bandTails: TransformNode[] = [];
  private insaneGlow: import('@babylonjs/core/Materials/standardMaterial').StandardMaterial;
  private moves: Record<string, Move>;

  constructor(scene: Scene, input: CombatInput) {
    const { rig, tail, bandTails, glow } = buildElgato(scene);
    super(scene, 'Elgato', new Color3(0.76, 0.55, 1), 'hero', 100, rig);
    this.input = input;
    this.tail = tail;
    this.bandTails = bandTails;
    this.insaneGlow = glow;
    this.hurtInvuln = 0.9;
    this.height = 1.85;
    this.moves = this.buildMoves();
  }

  get energyReady(): boolean {
    return this.energy >= SPECIAL_COST && this.specialCooldown <= 0;
  }

  private buildMoves(): Record<string, Move> {
    const jab = (id: string, left: boolean): Move => ({
      id,
      duration: 0.26,
      active: [0.06, 0.14],
      cancelFrom: 0.12,
      hitbox: { dx: 0.75, dy: 0.85, w: 0.95, h: 0.65 },
      damage: 6,
      knockX: 2.5,
      stun: 0.3,
      lunge: 1.6,
      onStart: () => Sfx.whoosh(),
      pose: (p, k) => {
        const ext = k < 0.55 ? 1 : 1 - (k - 0.55) * 1.6;
        p.lean = 0.3;
        if (left) { p.armL = -1.6 * ext; p.spreadL = 0; p.armR = -0.8; }
        else { p.armR = -1.6 * ext; p.spreadR = 0; p.reachR = 1 + 0.35 * ext; p.armL = -0.8; }
        p.legL = 0.4; p.legR = -0.3;
      },
    });
    const kick: Move = {
      id: 'kick',
      duration: 0.44,
      active: [0.12, 0.24],
      cancelFrom: 0.32,
      hitbox: { dx: 0.95, dy: 0.4, w: 1.25, h: 0.85 },
      damage: 11,
      knockX: 8,
      knockY: 4.5,
      stun: 0.45,
      heavy: true,
      lunge: 2.5,
      onStart: () => Sfx.whoosh(true),
      pose: (p, k) => {
        const ext = k < 0.6 ? 1 : 1 - (k - 0.6) * 2;
        p.lean = -0.35;
        p.legR = -1.55 * ext;
        p.reachLegR = 1 + 0.25 * ext;
        p.legL = 0.2;
        p.armL = -1.2; p.armR = 0.4; p.spreadL = 0.6; p.spreadR = 0.6;
      },
    };
    const air: Move = {
      id: 'air',
      duration: 0.36,
      active: [0.05, 0.28],
      hitbox: { dx: 0.65, dy: 0.15, w: 1.1, h: 0.9 },
      damage: 8,
      knockX: 5,
      knockY: 2,
      stun: 0.35,
      onStart: () => Sfx.whoosh(),
      pose: (p) => {
        p.lean = 0.2;
        p.legR = -1.25; p.reachLegR = 1.15;
        p.legL = 0.8;
        p.armL = -2; p.armR = -0.3; p.spreadL = 0.6;
      },
    };
    const finale: Move = {
      id: 'insaneFinal',
      duration: 0.5,
      active: [0.1, 0.22],
      hitbox: { dx: 0.95, dy: 0.6, w: 1.5, h: 1.3 },
      damage: 14,
      knockX: 11,
      knockY: 7,
      stun: 0.6,
      heavy: true,
      armor: true,
      lunge: 4,
      onStart: () => Sfx.whoosh(true),
      pose: (p, k) => {
        const ext = k < 0.5 ? 1 : 1 - (k - 0.5) * 2;
        p.lean = 0.4;
        p.armR = -2.6 * ext; p.reachR = 1.35; p.spreadR = 0;
        p.armL = 0.5;
        p.legL = 0.6; p.legR = -0.5;
      },
    };
    const insane: Move = {
      id: 'insane',
      duration: 1.15,
      active: [0.12, 1.1],
      multiHit: 0.15,
      hitbox: { dx: 0.9, dy: 0.7, w: 1.55, h: 1.2 },
      damage: 5,
      knockX: 1.5,
      stun: 0.32,
      lunge: 2.4,
      armor: true,
      next: finale,
      onStart: () => Sfx.special(),
      pose: (p, k) => {
        const s = Math.sin(k * 52);
        p.lean = 0.35;
        p.armR = -1.6 - s * 0.4; p.reachR = 1.2 + Math.max(0, s) * 0.25; p.spreadR = 0;
        p.armL = -1.6 + s * 0.4; p.spreadL = 0;
        p.legL = 0.5; p.legR = -0.4;
      },
    };
    const grokCombo: Move = {
      id: 'grokCombo',
      duration: 0.7,
      active: [0.22, 0.36],
      hitbox: { dx: 1, dy: 0.3, w: 1.8, h: 1.7 },
      damage: 18,
      knockX: 13,
      knockY: 9,
      stun: 0.8,
      heavy: true,
      armor: true,
      lunge: 6,
      onStart: () => Sfx.special(),
      pose: (p, k) => {
        const wind = k < 0.3;
        p.lean = wind ? -0.3 : 0.5;
        p.armR = wind ? 0.8 : -2.8; p.reachR = wind ? 1 : 1.4; p.spreadR = 0;
        p.armL = wind ? 0.8 : -2.8; p.reachR = 1.4; p.spreadL = 0;
        p.legL = 0.7; p.legR = -0.6;
      },
    };
    return { jab1: jab('jab1', false), jab2: jab('jab2', true), kick, air, insane, insaneFinal: finale, grokCombo };
  }

  protected think(dt: number, world: CombatWorld): void {
    const input = this.input;
    this.dodgeCooldown = Math.max(0, this.dodgeCooldown - dt);
    this.specialCooldown = Math.max(0, this.specialCooldown - dt);
    this.sinceAttack += dt;
    this.energy = Math.min(this.maxEnergy, this.energy + dt * 2.5);
    if (this.grounded) this.airJumps = 1;

    // Esquiva: rápida, atravessa golpes
    if (this.state === 'dodge') {
      this.vy = Math.max(this.vy, 0) * 0.5;
      if (this.stateTime > DODGE_TIME) {
        this.vx *= 0.3;
        this.setState(this.grounded ? 'idle' : 'jump');
      } else if (Math.random() < 0.7) world.effects.trail(this);
      return;
    }

    const canCancel = this.state === 'attack' && this.move?.cancelFrom !== undefined && this.stateTime >= this.move.cancelFrom;
    const ready = this.free || canCancel;

    if (ready && input.pressed('dodge') && this.dodgeCooldown <= 0) {
      const dir = input.axis() || this.facing;
      this.facing = dir > 0 ? 1 : -1;
      this.setState('dodge');
      this.vx = DODGE_SPEED * dir;
      this.invuln = DODGE_TIME + 0.05;
      this.dodgeCooldown = DODGE_COOLDOWN;
      Sfx.dash();
      return;
    }

    if (ready && input.pressed('special')) {
      if (this.energyReady) {
        this.energy -= SPECIAL_COST;
        this.specialCooldown = SPECIAL_COOLDOWN;
        this.startMove(this.moves.insane);
        world.hud.announce('MODO INSANO', 'special');
        return;
      }
      world.hud.flashMeter();
    }

    if (ready && input.pressed('combo')) {
      if (this.energy >= COMBO_COST && world.comboWithAlly()) {
        this.energy = 0;
        this.invuln = 0.75;
        this.startMove(this.moves.grokCombo);
        world.hud.announce('COMBO GROK!', 'special');
        return;
      }
      world.hud.flashMeter();
    }

    if (ready && input.pressed('attack')) {
      if (!this.grounded) {
        this.startMove(this.moves.air);
      } else {
        if (this.sinceAttack > 0.55) this.combo = 0;
        const seq = [this.moves.jab1, this.moves.jab2, this.moves.kick];
        this.startMove(seq[this.combo % 3]);
        this.combo = (this.combo + 1) % 3;
      }
      this.sinceAttack = 0;
      return;
    }

    if (!this.free) return;

    // Andar
    const axis = input.axis();
    if (axis) this.facing = axis > 0 ? 1 : -1;
    const accel = this.grounded ? 70 : 32;
    const target = axis * SPEED;
    const dv = target - this.vx;
    this.vx += Math.sign(dv) * Math.min(Math.abs(dv), accel * dt);
    if (this.grounded) this.setState(axis ? 'run' : 'idle');

    // Descer da plataforma (S) / pular / pulo duplo
    if (input.pressed('down') && this.grounded && this.y > 0.5) {
      this.dropping = true;
      this.grounded = false;
      this.vy = -2;
    } else if (input.pressed('jump')) {
      if (this.grounded) {
        this.vy = JUMP;
        this.grounded = false;
        this.setState('jump');
        Sfx.jump();
      } else if (this.airJumps > 0) {
        this.airJumps--;
        this.vy = AIR_JUMP;
        world.effects.burst(this.x, this.y + 0.2, this.color, 8, 3);
        Sfx.jump(true);
      }
    }
  }

  protected onLanded(m: Move, _target: Fighter, _world: CombatWorld): void {
    this.energy = Math.min(this.maxEnergy, this.energy + (m.id.startsWith('insane') ? 2 : 7));
  }

  protected onHurt(): void {
    this.energy = Math.min(this.maxEnergy, this.energy + 5);
    Sfx.hurt();
  }

  protected decorate(_dt: number, pose: Pose): void {
    const t = this.anim;
    const speed = Math.min(1, Math.abs(this.vx) / SPEED);
    this.tail.forEach((seg, i) => {
      seg.rotation.x = 0.5 + Math.sin(t * (4 + speed * 6) - i * 0.8) * (0.25 + speed * 0.3) - pose.lean * 0.4;
      seg.rotation.z = Math.sin(t * 2.3 - i) * 0.25;
    });
    this.bandTails.forEach((b, i) => {
      b.rotation.x = 0.9 + speed * 0.5 + Math.sin(t * 9 + i) * 0.18;
    });
    // Brilho do Modo Insano
    const insane = this.move?.id.startsWith('insane') ?? false;
    const g = insane ? 1.4 + Math.sin(t * 40) * 0.4 : this.energyReady ? 0.7 + Math.sin(t * 4) * 0.2 : 0.35;
    this.insaneGlow.emissiveColor.set(0.76 * g, 0.55 * g, 1 * g);
  }
}

/** Modelo low-poly do Elgato: lutador felino de capuz roxo. */
function buildElgato(scene: Scene) {
  const root = new TransformNode('elgato', scene);
  root.scaling.setAll(1.12);
  const fur = makeMat(scene, 'eg_fur', new Color3(0.24, 0.24, 0.29), { specular: 0.2 });
  const furLight = makeMat(scene, 'eg_fur_light', new Color3(0.75, 0.74, 0.78), { specular: 0.1 });
  const hoodie = makeMat(scene, 'eg_hoodie', new Color3(0.46, 0.27, 0.9), { specular: 0.25, emissive: new Color3(0.1, 0.05, 0.2) });
  const pants = makeMat(scene, 'eg_pants', new Color3(0.13, 0.13, 0.19), { specular: 0.15 });
  const glow = emissiveMat(scene, 'eg_glow', new Color3(0.76, 0.55, 1));
  const eyes = emissiveMat(scene, 'eg_eyes', new Color3(0.4, 1, 1));
  const shoes = makeMat(scene, 'eg_shoes', new Color3(0.9, 0.9, 0.95), { specular: 0.3 });

  const body = joint(scene, 'eg_body', root, 0, 0);
  const hips = joint(scene, 'eg_hips', body, 0, 0.95);
  // Tronco e capuz
  box(scene, 'eg_torso', [0.58, 0.62, 0.36], [0, 0.34, 0], hoodie, hips);
  box(scene, 'eg_pocket', [0.4, 0.14, 0.04], [0, 0.18, 0.19], hoodie, hips);
  box(scene, 'eg_belt', [0.6, 0.07, 0.38], [0, 0.02, 0], glow, hips);
  box(scene, 'eg_emblem', [0.12, 0.12, 0.02], [0, 0.48, 0.185], glow, hips);
  box(scene, 'eg_hood', [0.62, 0.14, 0.4], [0, 0.66, -0.03], hoodie, hips);

  // Cabeça
  const head = joint(scene, 'eg_head_j', hips, 0, 0.72);
  const skull = MeshBuilder.CreateSphere('eg_head', { diameter: 0.52, segments: 6 }, scene);
  skull.material = fur;
  skull.parent = head;
  skull.position.y = 0.22;
  skull.scaling.set(1.05, 0.92, 0.95);
  box(scene, 'eg_muzzle', [0.22, 0.12, 0.1], [0, 0.14, 0.23], furLight, head);
  box(scene, 'eg_nose', [0.06, 0.04, 0.03], [0, 0.19, 0.285], makeMat(scene, 'eg_nose', new Color3(0.9, 0.4, 0.55)), head);
  box(scene, 'eg_eye_l', [0.09, 0.05, 0.03], [-0.1, 0.27, 0.235], eyes, head);
  box(scene, 'eg_eye_r', [0.09, 0.05, 0.03], [0.1, 0.27, 0.235], eyes, head);
  for (const s of [-1, 1]) {
    const ear = MeshBuilder.CreateCylinder(`eg_ear_${s}`, { diameterTop: 0, diameterBottom: 0.2, height: 0.24, tessellation: 4 }, scene);
    ear.material = fur;
    ear.parent = head;
    ear.position.set(s * 0.15, 0.48, -0.02);
    ear.rotation.z = -s * 0.25;
    const inner = MeshBuilder.CreateCylinder(`eg_ear_in_${s}`, { diameterTop: 0, diameterBottom: 0.1, height: 0.13, tessellation: 4 }, scene);
    inner.material = glow;
    inner.parent = ear;
    inner.position.set(0, -0.03, 0.04);
  }
  // Faixa na cabeça com pontas soltas
  box(scene, 'eg_band', [0.54, 0.06, 0.5], [0, 0.36, -0.01], glow, head);
  const bandTails: TransformNode[] = [];
  for (const s of [-1, 1]) {
    const bt = joint(scene, `eg_band_tail_${s}`, head, s * 0.06, 0.36, -0.26);
    box(scene, `eg_band_t_${s}`, [0.05, 0.3, 0.02], [0, -0.15, 0], glow, bt);
    bt.rotation.z = s * 0.25;
    bandTails.push(bt);
  }

  // Braços (pivô no ombro)
  const arm = (side: number) => {
    const j = joint(scene, `eg_arm_${side}`, hips, side * 0.36, 0.56);
    box(scene, `eg_sleeve_${side}`, [0.17, 0.42, 0.17], [0, -0.2, 0], hoodie, j);
    box(scene, `eg_forearm_${side}`, [0.13, 0.16, 0.13], [0, -0.48, 0], fur, j);
    box(scene, `eg_fist_${side}`, [0.19, 0.17, 0.19], [0, -0.62, 0], furLight, j);
    box(scene, `eg_wrap_${side}`, [0.2, 0.04, 0.2], [0, -0.53, 0], glow, j);
    return j;
  };
  // Pernas (pivô no quadril)
  const leg = (side: number) => {
    const j = joint(scene, `eg_leg_${side}`, hips, side * 0.15, 0);
    box(scene, `eg_thigh_${side}`, [0.22, 0.5, 0.22], [0, -0.25, 0], pants, j);
    box(scene, `eg_shin_${side}`, [0.18, 0.36, 0.18], [0, -0.66, 0], pants, j);
    box(scene, `eg_shoe_${side}`, [0.22, 0.12, 0.34], [0, -0.89, 0.05], shoes, j);
    box(scene, `eg_sole_${side}`, [0.23, 0.03, 0.35], [0, -0.945, 0.05], glow, j);
    return j;
  };
  // Cauda (segmentos encadeados)
  const tail: TransformNode[] = [];
  let parent: TransformNode = hips;
  let y = 0.05, z = -0.18;
  for (let i = 0; i < 4; i++) {
    const seg = joint(scene, `eg_tail_${i}`, parent, 0, y, z);
    box(scene, `eg_tail_m_${i}`, [0.09 - i * 0.012, 0.09 - i * 0.012, 0.22], [0, 0, -0.11], i === 3 ? glow : fur, seg);
    tail.push(seg);
    parent = seg;
    y = 0;
    z = -0.22;
  }

  const rig: Rig = {
    root,
    body: hips,
    head,
    armL: arm(-1),
    armR: arm(1),
    legL: leg(-1),
    legR: leg(1),
    flash: [fur, hoodie, pants],
  };
  return { rig, tail, bandTails, glow };
}
