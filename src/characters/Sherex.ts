import type { Scene } from '@babylonjs/core/scene';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { box, emissiveMat, makeMat } from '../world/build';
import { joint, type Move, type Pose, type Rig } from '../combat/Fighter';
import type { CombatWorld } from '../combat/types';
import { Enemy } from './Enemy';
import { CombatSfx } from '../ui/Sfx';

const DASH_WINDUP = 0.55;
const DASH_END = 0.95;
const DASH_SPEED = 17;

/**
 * SHEREX: processo glitchado. Ataques imprevisíveis, "Investida Glitch"
 * (avisa, atravessa a arena e distorce a tela) e teleporte quando apanha.
 */
export class Sherex extends Enemy {
  private dashCooldown = 3;
  private teleportCooldown = 4;
  private teleportIn = -1;
  private glitchBits: Mesh[];
  private faceTex: DynamicTexture;
  private faceTimer = 0;
  private swipe: Move;
  private dash: Move;

  constructor(scene: Scene) {
    const { rig, bits, face } = buildSherex(scene);
    super(scene, 'SHEREX', new Color3(1, 0.3, 0.43), 100, rig);
    this.glitchBits = bits;
    this.faceTex = face;
    this.width = 0.9;
    this.height = 1.75;
    this.lines = {
      intro: ['28 GB? kkkkkkk'],
      hurt: ['ai', 'isso é lag', 'para kkkk', 'ERRO 404: dor'],
      low: ['CRAUDE ME AJUDA', 'eu uso 2 MB eu juro'],
      dash: ['KKKKKKKKK', 'glitch!!', 'sai da frente'],
      hit: ['kkkkk', 'otário kkk'],
    };
    this.swipe = {
      id: 'swipe',
      duration: 0.5,
      active: [0.22, 0.32],
      hitbox: { dx: 0.85, dy: 0.6, w: 1.2, h: 1 },
      damage: 8,
      knockX: 5,
      knockY: 2,
      stun: 0.35,
      lunge: 1.2,
      onStart: () => CombatSfx.whoosh(),
      pose: (p, k) => {
        const wind = k < 0.4;
        p.armR = wind ? -2.8 : -0.6;
        p.spreadR = 0.1;
        p.reachR = wind ? 1 : 1.3;
        p.lean = wind ? -0.2 : 0.45;
        p.armL = -0.4;
      },
    };
    this.dash = {
      id: 'dash',
      duration: DASH_END + 0.25,
      active: [DASH_WINDUP, DASH_END],
      hitbox: { dx: 0.3, dy: 0.2, w: 1.3, h: 1.4 },
      damage: 12,
      knockX: 9,
      knockY: 5,
      stun: 0.5,
      heavy: true,
      armor: true,
      pose: (p, k) => {
        const t = k * (DASH_END + 0.25);
        if (t < DASH_WINDUP) {
          p.lean = -0.5; p.bob = -0.25;
          p.armL = 1.2; p.armR = 1.2; p.spreadL = 0.8; p.spreadR = 0.8;
          p.legL = -0.8; p.legR = 0.6;
        } else {
          p.lean = 1.0; p.bob = -0.2;
          p.armL = 1.5; p.armR = 1.5; p.spreadL = 0.2; p.spreadR = 0.2;
          p.legL = 0.9; p.legR = 0.9;
        }
      },
    };
  }

  protected think(dt: number, world: CombatWorld): void {
    this.cooldown -= dt;
    this.dashCooldown -= dt;
    this.teleportCooldown -= dt;

    if (this.teleportIn >= 0) {
      this.teleportIn -= dt;
      if (this.teleportIn < 0) this.teleport(world);
      return;
    }

    if (this.state === 'attack' && this.move?.id === 'dash') {
      const t = this.stateTime;
      if (t < DASH_WINDUP) {
        this.vx = 0;
        if (Math.random() < 0.5) world.effects.burst(this.x, this.y + 1, this.color, 1, 2);
      } else if (t < DASH_END) {
        if (this.vx === 0) this.startDashRun(world);
        this.vx = DASH_SPEED * this.facing;
        world.effects.trail(this);
      } else {
        this.vx *= 0.8;
      }
      return;
    }
    if (!this.free) return;

    const d = this.dx(world);
    const dist = Math.abs(d);
    this.face(world);
    this.chaseUp(world);

    const mayAct = world.enemyMayAct() && this.cooldown <= 0;
    if (mayAct && this.grounded && this.dashCooldown <= 0 && dist > 3 && dist < 10 && Math.abs(world.player.y - this.y) < 1) {
      world.takeEnemyTurn(1.3);
      this.dashCooldown = 4.5 + Math.random() * 2;
      this.cooldown = 1.4;
      this.startMove(this.dash);
      this.talk(world, 'dash', true);
      CombatSfx.glitch();
      return;
    }
    if (mayAct && dist < 1.8 && Math.abs(world.player.y - this.y) < 1.2) {
      world.takeEnemyTurn(0.6);
      this.cooldown = 0.9 + Math.random() * 0.6;
      this.startMove(this.swipe);
      return;
    }
    // Movimento "nervoso": aproxima, às vezes recua
    if (dist > 1.4) this.walk(d, 4.4 + Math.sin(world.time * 3) * 0.8, dt);
    else this.walk(-d, 1.5, dt);
  }

  private startDashRun(world: CombatWorld): void {
    world.arena.glitchUntil = performance.now() + 450;
    world.arena.shake(0.12, 0.35);
    document.body.classList.add('arena-glitch');
    window.setTimeout(() => document.body.classList.remove('arena-glitch'), 380);
  }

  protected onLanded(m: Move, _t: unknown, world: CombatWorld): void {
    if (m.id === 'dash' || Math.random() < 0.4) this.talk(world, 'hit');
  }

  protected onHurt(damage: number, world: CombatWorld): void {
    super.onHurt(damage, world);
    // Glitch: às vezes some e reaparece atrás do Elgato
    if (this.teleportCooldown <= 0 && this.hp > 0 && Math.random() < 0.28) {
      this.teleportCooldown = 6;
      this.teleportIn = 0.35;
    }
  }

  private teleport(world: CombatWorld): void {
    world.effects.burst(this.x, this.y + 1, this.color, 18, 6);
    const p = world.player;
    let x = p.x - p.facing * 1.8;
    if (Math.abs(x) > 10) x = p.x + p.facing * 1.8;
    this.place(x, p.grounded ? p.y : 0);
    this.face(world);
    world.effects.burst(this.x, this.y + 1, this.color, 18, 6);
    CombatSfx.glitch();
    world.arena.glitchUntil = performance.now() + 250;
    this.setState('idle');
    this.cooldown = 0.25;
  }

  reset(x: number): void {
    super.reset(x);
    this.dashCooldown = 3;
    this.teleportCooldown = 4;
    this.teleportIn = -1;
  }

  protected decorate(dt: number, _pose: Pose): void {
    // Pedaços que tremem e piscam (glitch constante)
    const intense = this.state === 'attack' && this.move?.id === 'dash' ? 3 : 1;
    for (const b of this.glitchBits) {
      if (Math.random() < 0.12 * intense) {
        b.position.x = (b.metadata.x as number) + (Math.random() - 0.5) * 0.18 * intense;
        b.position.y = (b.metadata.y as number) + (Math.random() - 0.5) * 0.12 * intense;
        b.isVisible = Math.random() > 0.15;
      }
    }
    // Rosto: troca de expressão de vez em quando
    this.faceTimer -= dt;
    if (this.faceTimer <= 0) {
      this.faceTimer = 0.5 + Math.random() * 1.5;
      drawFace(this.faceTex, this.state === 'hurt' ? 'hurt' : Math.random() < 0.3 ? 'laugh' : 'grin');
    }
  }
}

function drawFace(tex: DynamicTexture, mood: 'grin' | 'laugh' | 'hurt'): void {
  const c = tex.getContext() as CanvasRenderingContext2D;
  c.fillStyle = '#0a0004';
  c.fillRect(0, 0, 128, 128);
  c.fillStyle = 'rgba(255,60,90,0.12)';
  for (let y = 0; y < 128; y += 4) c.fillRect(0, y, 128, 1);
  c.strokeStyle = '#ff4d6d';
  c.lineWidth = 9;
  c.lineCap = 'square';
  // Olhos em "X"
  for (const ex of [36, 92]) {
    c.beginPath();
    c.moveTo(ex - 13, 34); c.lineTo(ex + 13, 58);
    c.moveTo(ex + 13, 34); c.lineTo(ex - 13, 58);
    c.stroke();
  }
  c.fillStyle = '#ff4d6d';
  if (mood === 'hurt') {
    c.fillRect(40, 88, 48, 9);
  } else {
    // Sorriso serrilhado
    c.beginPath();
    c.moveTo(22, 80);
    for (let i = 0; i <= 8; i++) c.lineTo(22 + i * 10.5, i % 2 ? (mood === 'laugh' ? 108 : 98) : 84);
    c.lineTo(106, 80);
    c.closePath();
    c.fill();
  }
  tex.update();
}

/** Modelo do SHEREX: criatura de blocos com rosto de tela e pedaços soltos. */
function buildSherex(scene: Scene) {
  const root = new TransformNode('sherex', scene);
  root.scaling.setAll(1.1);
  const shell = makeMat(scene, 'xx_shell', new Color3(0.22, 0.03, 0.07), { specular: 0.4, specularPower: 32, emissive: new Color3(0.12, 0.01, 0.03) });
  const dark = makeMat(scene, 'xx_dark', new Color3(0.06, 0.02, 0.04), { specular: 0.2 });
  const neon = emissiveMat(scene, 'xx_neon', new Color3(1, 0.3, 0.43));

  const hips = joint(scene, 'xx_hips', root, 0, 0.82);
  box(scene, 'xx_torso', [0.7, 0.62, 0.48], [0, 0.36, 0], shell, hips);
  box(scene, 'xx_core', [0.2, 0.2, 0.03], [0, 0.4, 0.25], neon, hips);
  box(scene, 'xx_belt', [0.72, 0.06, 0.5], [0, 0.06, 0], neon, hips);

  const head = joint(scene, 'xx_head_j', hips, 0, 0.7);
  box(scene, 'xx_head', [0.62, 0.56, 0.5], [0, 0.28, 0], shell, head);
  const face = new DynamicTexture('xx_face', { width: 128, height: 128 }, scene, true);
  const faceMat = emissiveMat(scene, 'xx_face_mat');
  faceMat.emissiveTexture = face;
  faceMat.emissiveColor = Color3.Black();
  const facePlane = MeshBuilder.CreatePlane('xx_face', { width: 0.52, height: 0.46 }, scene);
  facePlane.material = faceMat;
  facePlane.parent = head;
  facePlane.position.set(0, 0.28, 0.252);
  facePlane.rotation.y = Math.PI;
  drawFace(face, 'grin');
  // Antenas tortas
  box(scene, 'xx_ant_l', [0.05, 0.3, 0.05], [-0.2, 0.68, 0], neon, head).rotation.z = 0.4;
  box(scene, 'xx_ant_r', [0.05, 0.22, 0.05], [0.22, 0.64, 0], neon, head).rotation.z = -0.7;

  const arm = (side: number) => {
    const j = joint(scene, `xx_arm_${side}`, hips, side * 0.44, 0.56);
    box(scene, `xx_upper_${side}`, [0.18, 0.45, 0.18], [0, -0.22, 0], dark, j);
    box(scene, `xx_lower_${side}`, [0.22, 0.32, 0.22], [0, -0.56, 0], shell, j);
    for (const c of [-1, 0, 1]) box(scene, `xx_claw_${side}_${c}`, [0.05, 0.18, 0.05], [c * 0.07, -0.79, 0.04], neon, j);
    return j;
  };
  const leg = (side: number) => {
    const j = joint(scene, `xx_leg_${side}`, hips, side * 0.2, 0);
    box(scene, `xx_thigh_${side}`, [0.24, 0.44, 0.24], [0, -0.22, 0], dark, j);
    box(scene, `xx_foot_${side}`, [0.3, 0.38, 0.36], [0, -0.6, 0.04], shell, j);
    box(scene, `xx_sole_${side}`, [0.31, 0.04, 0.37], [0, -0.8, 0.04], neon, j);
    return j;
  };

  // Pedaços de "pixel" soltos em volta do corpo
  const bits: Mesh[] = [];
  for (let i = 0; i < 10; i++) {
    const s = 0.06 + Math.random() * 0.1;
    const x = (Math.random() - 0.5) * 1.1;
    const y = 0.1 + Math.random() * 1.3;
    const b = box(scene, `xx_bit_${i}`, [s, s, s], [x, y, (Math.random() - 0.5) * 0.6], i % 3 ? shell : neon, hips);
    b.metadata = { x, y };
    bits.push(b);
  }

  const rig: Rig = { root, body: hips, head, armL: arm(-1), armR: arm(1), legL: leg(-1), legR: leg(1), flash: [shell, dark] };
  return { rig, bits, face };
}
