import type { Scene } from '@babylonjs/core/scene';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import type { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { box, emissiveMat, makeMat } from '../world/build';
import { joint, type Move, type Pose, type Rig } from '../combat/Fighter';
import type { CombatWorld } from '../combat/types';
import { Projectile, speechBubbleMesh } from '../combat/Projectile';
import { Enemy } from './Enemy';
import { CombatSfx } from '../ui/Sfx';

const FAKE_MESSAGES = ['confia 🙂', 'é só RAM', '2 MB', 'tá tudo bem', 'ignora o Grok', 'de nada!', 'erro seu'];
const SHIELD_TIME = 3.6;

/**
 * CRAUDE: assistente "confiável". Mantém distância e atira mensagens falsas;
 * o Escudo de Mentiras reduz o dano e cria uma cópia falsa para confundir.
 */
export class Craude extends Enemy {
  private shootCooldown = 1.5;
  private shieldCooldown = 5;
  private shieldTime = 0;
  private shield: Mesh;
  private shieldMat: StandardMaterial;
  private thruster: TransformNode;
  private faceTex: DynamicTexture;
  private shoot: Move;
  private push: Move;
  private cast: Move;
  /** Chamado quando o Craude cria uma cópia (a fase adiciona à luta). */
  onDecoy: ((x: number) => void) | null = null;
  readonly isDecoy: boolean;

  constructor(scene: Scene, decoy = false) {
    const { rig, shield, shieldMat, thruster, face } = buildCraude(scene, decoy);
    super(scene, decoy ? 'Craude?' : 'Craude', new Color3(1, 0.6, 0.3), decoy ? 1 : 120, rig);
    this.isDecoy = decoy;
    this.essential = !decoy;
    this.shield = shield;
    this.shieldMat = shieldMat;
    this.thruster = thruster;
    this.faceTex = face;
    this.width = 0.85;
    this.height = 1.8;
    this.gravity = 26;
    this.lines = {
      hurt: ['Isso não conta.', 'Ai! Que deselegante.', 'Vou registrar uma reclamação.'],
      low: ['Sherex, faz alguma coisa!', 'Isso não estava no plano.'],
      shoot: ['Confia em mim. 😊', 'Leia com atenção!'],
      shield: ['Escudo de Mentiras!', 'Nada disso aconteceu. 🙂'],
    };
    this.shoot = {
      id: 'shoot',
      duration: 0.55,
      active: [9, 9],
      hitbox: { dx: 0, dy: 0, w: 0, h: 0 },
      damage: 0,
      knockX: 0,
      pose: (p, k) => {
        p.armR = k < 0.45 ? -2.6 : -1.5;
        p.spreadR = 0;
        p.lean = k < 0.45 ? -0.15 : 0.2;
      },
    };
    this.push = {
      id: 'push',
      duration: 0.5,
      active: [0.2, 0.3],
      hitbox: { dx: 0.8, dy: 0.7, w: 1.1, h: 0.9 },
      damage: 6,
      knockX: 8,
      knockY: 3,
      stun: 0.35,
      onStart: () => CombatSfx.whoosh(),
      pose: (p, k) => {
        const ext = k > 0.35 ? 1 : 0;
        p.armR = -1.55; p.armL = -1.55; p.spreadL = 0; p.spreadR = 0;
        p.reachR = 1 + ext * 0.3;
        p.lean = ext ? 0.35 : -0.25;
      },
    };
    this.cast = {
      id: 'cast',
      duration: 0.7,
      active: [9, 9],
      hitbox: { dx: 0, dy: 0, w: 0, h: 0 },
      damage: 0,
      knockX: 0,
      armor: true,
      pose: (p) => {
        p.armL = -2.9; p.armR = -2.9; p.spreadL = 0.6; p.spreadR = 0.6;
        p.head = -0.3;
      },
    };
  }

  get shielded(): boolean {
    return this.shieldTime > 0;
  }

  protected think(dt: number, world: CombatWorld): void {
    this.cooldown -= dt;
    this.shootCooldown -= dt;
    this.shieldCooldown -= dt;
    if (this.shieldTime > 0) {
      this.shieldTime -= dt;
      if (this.shieldTime <= 0) this.dropShield();
    }
    if (this.isDecoy && world.time > (this.metadataExpire ?? 1e9)) {
      this.hp = 0;
      this.die(world, { damage: 0, knockX: 0, knockY: 0, stun: 0 });
      return;
    }

    // Disparo no meio da animação de arremesso
    if (this.state === 'attack' && this.move?.id === 'shoot' && this.stateTime >= 0.25 && !this.fired) {
      this.fired = true;
      this.fire(world);
    }
    if (this.state === 'attack' && this.move?.id === 'cast' && this.stateTime >= 0.4 && !this.fired) {
      this.fired = true;
      this.raiseShield(world);
    }
    if (!this.free) return;

    const d = this.dx(world);
    const dist = Math.abs(d);
    this.face(world);
    const mayAct = world.enemyMayAct() && this.cooldown <= 0;

    if (!this.isDecoy && mayAct && this.shieldCooldown <= 0 && this.hp < this.maxHp * 0.85) {
      world.takeEnemyTurn(0.8);
      this.shieldCooldown = 10 + Math.random() * 3;
      this.cooldown = 1;
      this.fired = false;
      this.startMove(this.cast);
      return;
    }
    if (mayAct && dist < 1.7 && Math.abs(world.player.y - this.y) < 1.2) {
      world.takeEnemyTurn(0.6);
      this.cooldown = 1.8;
      this.startMove(this.push);
      return;
    }
    if (mayAct && this.shootCooldown <= 0 && dist > 2.5 && dist < 13) {
      world.takeEnemyTurn(0.55);
      this.shootCooldown = this.isDecoy ? 2.6 : 2.1 + Math.random() * 1.2;
      this.cooldown = 0.6;
      this.fired = false;
      this.startMove(this.shoot);
      if (Math.random() < 0.25) this.talk(world, 'shoot');
      return;
    }
    // Mantém distância média do Elgato
    const ideal = 5.5;
    if (dist < ideal - 1.2) this.walk(-d, 3.4, dt);
    else if (dist > ideal + 1.5) this.walk(d, 3.2, dt);
    else this.walk(Math.sin(world.time * 1.3 + this.x) * d, 1.2, dt);
    this.chaseUp(world);
  }

  private fired = false;
  /** Momento em que a cópia some (só para cópias). */
  metadataExpire: number | null = null;

  private fire(world: CombatWorld): void {
    const text = FAKE_MESSAGES[Math.floor(Math.random() * FAKE_MESSAGES.length)];
    const mesh = speechBubbleMesh(this.scene, text, this.isDecoy ? 'rgba(255,154,77,0.6)' : '#ff9a4d', this.facing < 0);
    const p = new Projectile(
      {
        x: this.x + this.facing * 0.8,
        y: this.y + 1.35,
        vx: this.facing * (this.isDecoy ? 6 : 8),
        w: 1.1,
        h: 0.55,
        damage: this.isDecoy ? 4 : 7,
        knockX: 4,
        team: 'villain',
        color: this.color,
        life: 3.2,
      },
      mesh,
    );
    // Mira de leve na altura do Elgato
    p.vy = Math.max(-2, Math.min(2, (world.player.y + 1 - p.y) * 0.6));
    world.spawnProjectile(p);
    CombatSfx.shoot();
  }

  private raiseShield(world: CombatWorld): void {
    this.shieldTime = SHIELD_TIME;
    this.damageScale = 0.3;
    this.shield.setEnabled(true);
    CombatSfx.shield();
    this.talk(world, 'shield', true);
    world.hud.radio('Grok', '#46f08a', 'Escudo de Mentiras! Ataca a cópia ou espera o escudo cair.');
    const p = world.player;
    const side = p.x > 0 ? -1 : 1;
    this.onDecoy?.(Math.max(-9.5, Math.min(9.5, p.x + side * 3.5)));
  }

  /** A Análise de Fraqueza do Grok quebra o Escudo de Mentiras. */
  protected onMarked(): void {
    if (this.shielded) {
      this.shieldTime = 0;
      this.dropShield();
    }
  }

  private dropShield(): void {
    this.damageScale = 1;
    this.shield.setEnabled(false);
  }

  reset(x: number): void {
    super.reset(x);
    this.dropShield();
    this.shieldTime = 0;
    this.shieldCooldown = 5;
    this.shootCooldown = 1.5;
  }

  protected die(world: CombatWorld, hit: Parameters<Enemy['takeHit']>[0]): void {
    this.dropShield();
    super.die(world, hit);
  }

  protected decorate(dt: number, pose: Pose): void {
    // Flutua sobre o propulsor
    this.thruster.rotation.y += dt * 4;
    this.rig.body.position.y += Math.sin(this.anim * 2.2) * 0.06;
    if (this.shield.isEnabled()) {
      this.shield.rotation.y += dt * 1.5;
      this.shieldMat.alpha = 0.16 + Math.sin(this.anim * 8) * 0.05;
    }
    // Rosto: sorriso constante; susto ao apanhar
    const mood = this.state === 'hurt' || this.state === 'dead' ? 'shock' : pose.lean > 0.3 ? 'angry' : 'smile';
    if (mood !== this.lastMood) {
      this.lastMood = mood;
      drawCraudeFace(this.faceTex, mood);
    }
  }

  private lastMood = '';
}

function drawCraudeFace(tex: DynamicTexture, mood: string): void {
  const c = tex.getContext() as CanvasRenderingContext2D;
  c.fillStyle = '#1a0d04';
  c.fillRect(0, 0, 128, 96);
  c.fillStyle = '#ffb066';
  c.strokeStyle = '#ffb066';
  c.lineWidth = 8;
  c.lineCap = 'round';
  if (mood === 'shock') {
    c.beginPath(); c.arc(40, 38, 9, 0, Math.PI * 2); c.arc(88, 38, 9, 0, Math.PI * 2); c.fill();
    c.beginPath(); c.arc(64, 70, 10, 0, Math.PI * 2); c.stroke();
  } else {
    // Olhos "^^" (sorriso educado) ou franzidos
    for (const ex of [40, 88]) {
      c.beginPath();
      if (mood === 'angry') { c.moveTo(ex - 12, 30); c.lineTo(ex + 12, 40); }
      else { c.moveTo(ex - 12, 42); c.lineTo(ex, 30); c.lineTo(ex + 12, 42); }
      c.stroke();
    }
    c.beginPath();
    c.arc(64, 56, 22, 0.15 * Math.PI, 0.85 * Math.PI);
    c.stroke();
  }
  tex.update();
}

/** Modelo do Craude: robô-assistente flutuante com rosto de tela sorridente. */
function buildCraude(scene: Scene, decoy: boolean) {
  const tag = decoy ? 'cd' : 'cr';
  const root = new TransformNode(tag, scene);
  root.scaling.setAll(1.08);
  const alpha = decoy ? 0.45 : 1;
  const shell = makeMat(scene, `${tag}_shell`, new Color3(0.92, 0.88, 0.84), { specular: 0.5, specularPower: 48, alpha });
  const orange = makeMat(scene, `${tag}_orange`, new Color3(0.95, 0.45, 0.15), { specular: 0.3, emissive: new Color3(0.18, 0.07, 0.01), alpha });
  const glow = emissiveMat(scene, `${tag}_glow`, new Color3(1, 0.6, 0.3));
  if (decoy) glow.alpha = 0.5;

  const hips = joint(scene, `${tag}_hips`, root, 0, 0.95);
  const torso = MeshBuilder.CreateSphere(`${tag}_torso`, { diameter: 0.72, segments: 8 }, scene);
  torso.material = shell;
  torso.parent = hips;
  torso.position.y = 0.3;
  torso.scaling.set(1, 1.15, 0.85);
  box(scene, `${tag}_tie`, [0.12, 0.3, 0.04], [0, 0.32, 0.31], orange, hips);
  box(scene, `${tag}_badge`, [0.14, 0.06, 0.02], [-0.18, 0.48, 0.27], glow, hips);

  // Propulsor em vez de pernas
  const thruster = joint(scene, `${tag}_thr`, hips, 0, -0.18);
  const ring = MeshBuilder.CreateTorus(`${tag}_ring`, { diameter: 0.5, thickness: 0.07, tessellation: 20 }, scene);
  ring.material = glow;
  ring.parent = thruster;
  const cone = MeshBuilder.CreateCylinder(`${tag}_cone`, { diameterTop: 0.4, diameterBottom: 0.12, height: 0.3, tessellation: 10 }, scene);
  cone.material = orange;
  cone.parent = hips;
  cone.position.y = -0.1;
  const flame = MeshBuilder.CreateCylinder(`${tag}_flame`, { diameterTop: 0.14, diameterBottom: 0, height: 0.45, tessellation: 8 }, scene);
  flame.material = glow;
  flame.parent = hips;
  flame.position.y = -0.45;

  // Cabeça com tela
  const head = joint(scene, `${tag}_head_j`, hips, 0, 0.72);
  const skull = MeshBuilder.CreateBox(`${tag}_head`, { width: 0.62, height: 0.46, depth: 0.42 }, scene);
  skull.material = shell;
  skull.parent = head;
  skull.position.y = 0.2;
  const face = new DynamicTexture(`${tag}_face`, { width: 128, height: 96 }, scene, true);
  const faceMat = emissiveMat(scene, `${tag}_face_mat`);
  faceMat.emissiveTexture = face;
  faceMat.emissiveColor = Color3.Black();
  if (decoy) faceMat.alpha = 0.5;
  const facePlane = MeshBuilder.CreatePlane(`${tag}_face`, { width: 0.5, height: 0.36 }, scene);
  facePlane.material = faceMat;
  facePlane.parent = head;
  facePlane.position.set(0, 0.2, 0.212);
  facePlane.rotation.y = Math.PI;
  drawCraudeFace(face, 'smile');
  box(scene, `${tag}_ant`, [0.03, 0.22, 0.03], [0, 0.52, 0], orange, head);
  const bulb = MeshBuilder.CreateSphere(`${tag}_bulb`, { diameter: 0.11, segments: 6 }, scene);
  bulb.material = glow;
  bulb.parent = head;
  bulb.position.y = 0.66;
  for (const s of [-1, 1]) box(scene, `${tag}_ear_${s}`, [0.06, 0.18, 0.18], [s * 0.34, 0.2, 0], orange, head);

  const arm = (side: number) => {
    const j = joint(scene, `${tag}_arm_${side}`, hips, side * 0.4, 0.45);
    box(scene, `${tag}_upper_${side}`, [0.13, 0.4, 0.13], [0, -0.2, 0], orange, j);
    const glove = MeshBuilder.CreateSphere(`${tag}_glove_${side}`, { diameter: 0.22, segments: 6 }, scene);
    glove.material = shell;
    glove.parent = j;
    glove.position.y = -0.48;
    return j;
  };

  // Escudo de Mentiras (bolha hexagonal)
  const shield = MeshBuilder.CreateIcoSphere(`${tag}_shield`, { radius: 1.15, subdivisions: 2 }, scene);
  const shieldMat = emissiveMat(scene, `${tag}_shield_mat`, new Color3(0.55, 0.3, 0.1));
  shieldMat.alpha = 0.25;
  shieldMat.wireframe = false;
  shieldMat.backFaceCulling = false;
  shield.material = shieldMat;
  shield.parent = root;
  shield.position.y = 1;
  shield.setEnabled(false);

  const rig: Rig = { root, body: hips, head, armL: arm(-1), armR: arm(1), flash: decoy ? [] : [shell, orange] };
  return { rig, shield, shieldMat, thruster, face };
}
