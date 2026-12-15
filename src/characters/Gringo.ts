import type { Scene } from '@babylonjs/core/scene';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { box, emissiveMat, makeMat } from '../world/build';
import { joint, type Move, type Pose, type Rig } from '../combat/Fighter';
import type { CombatWorld } from '../combat/types';
import { Projectile, tokenMesh } from '../combat/Projectile';
import { Enemy } from './Enemy';
import { CombatSfx } from '../ui/Sfx';

const GOLD = new Color3(1, 0.78, 0.2);
/** Armadura do chefe: só recebe 55% do dano (com a marca do Grok: ×1.6). */
const ARMOR = 0.55;

/**
 * GRINGO: chefe final. Soco pesado, "Chuva de Tokens" (pula e faz chover fichas),
 * "Pancada ao Vivo" (onda de choque no chão: pule!) e o MODO LIVE abaixo de 50% de vida.
 */
export class Gringo extends Enemy {
  live = false;
  /** Avisos para a fase (dicas do Grok). */
  onAttack?: (kind: 'rain' | 'slam' | 'live') => void;
  private rainCooldown = 4;
  private slamCooldown = 6;
  private fired = false;
  private punch: Move;
  private rain: Move;
  private slam: Move;
  private aura: Mesh;
  private phone: StandardMaterial;
  private chain: Mesh;

  constructor(scene: Scene) {
    const { rig, aura, phone, chain } = buildGringo(scene);
    super(scene, 'GRINGO', GOLD.clone(), 270, rig);
    this.aura = aura;
    this.phone = phone;
    this.chain = chain;
    this.width = 1.15;
    this.height = 2.25;
    this.damageScale = ARMOR;
    this.superArmor = true;
    this.lines = {
      intro: ['Fala, rapaziada! Agora é ao vivo!'],
      hurt: ['Isso vai pro meu canal!', 'Ô, respeita o patrocinador!', 'Edita essa parte!', 'Calma, calma!'],
      low: ['Corta! CORTA A LIVE!', 'Chat, isso é montagem!'],
      rain: ['Chuva de tokens!', 'Dá o like!', 'Tá chovendo dinheiro!'],
      slam: ['Segura essa!', 'Pancada ao vivo!'],
      hit: ['Dá o like!', 'Clipa isso!'],
    };
    this.punch = {
      id: 'punch',
      duration: 0.72,
      active: [0.38, 0.48],
      hitbox: { dx: 1.05, dy: 0.8, w: 1.5, h: 1.1 },
      damage: 10,
      knockX: 8,
      knockY: 4,
      stun: 0.45,
      heavy: true,
      lunge: 2.2,
      onStart: () => CombatSfx.whoosh(true),
      pose: (p, k) => {
        const wind = k < 0.52;
        p.lean = wind ? -0.3 : 0.5;
        p.armR = wind ? 0.9 : -1.7; p.reachR = wind ? 1 : 1.45; p.spreadR = 0;
        p.armL = -0.5; p.legL = 0.5; p.legR = -0.4;
      },
    };
    this.rain = {
      id: 'rain',
      duration: 1.25,
      active: [9, 9],
      hitbox: { dx: 0, dy: 0, w: 0, h: 0 },
      damage: 0,
      knockX: 0,
      onStart: () => CombatSfx.jump(),
      pose: (p) => {
        p.armL = -2.9; p.armR = -2.9; p.spreadL = 0.5; p.spreadR = 0.5;
        p.legL = 0.6; p.legR = -0.3; p.lean = -0.15;
      },
    };
    this.slam = {
      id: 'slam',
      duration: 1.1,
      active: [0.62, 0.72],
      hitbox: { dx: 0.4, dy: 0, w: 2.6, h: 1.2 },
      damage: 12,
      knockX: 7,
      knockY: 6,
      stun: 0.5,
      heavy: true,
      armor: true,
      pose: (p, k) => {
        const t = k * 1.1;
        const up = t < 0.62;
        p.armL = up ? -3 : -0.9; p.armR = up ? -3 : -0.9;
        p.spreadL = up ? 0.2 : 0.5; p.spreadR = up ? 0.2 : 0.5;
        p.lean = up ? -0.35 : 0.7; p.bob = up ? 0.1 : -0.35;
        p.legL = up ? 0.2 : 0.7; p.legR = up ? -0.2 : -0.7;
      },
    };
  }

  /** Recebe o dano com armadura (a marca do Grok deixa ele vulnerável). */
  reset(x: number): void {
    super.reset(x);
    this.cooldown = 1.6;
    this.damageScale = ARMOR;
    this.setLive(false);
    this.rainCooldown = 4;
    this.slamCooldown = 6;
  }

  private setLive(on: boolean): void {
    this.live = on;
    this.aura.setEnabled(on);
    this.phone.emissiveColor = on ? new Color3(1, 0.15, 0.25) : new Color3(0.25, 0.5, 1);
  }

  protected think(dt: number, world: CombatWorld): void {
    this.cooldown -= dt;
    this.rainCooldown -= dt;
    this.slamCooldown -= dt;
    this.aura.rotation.y += dt * 3;

    // Abaixo de 50%: MODO LIVE (mais rápido, mais tokens)
    if (!this.live && this.hp < this.maxHp * 0.5) {
      this.setLive(true);
      world.hud.announce('MODO LIVE!', 'special');
      world.hud.say(this, 'Chat, liga o MODO LIVE!', 2);
      world.effects.burst(this.x, this.y + 1.2, GOLD, 30, 8);
      world.arena.shake(0.3, 0.4);
      CombatSfx.special();
      this.cooldown = 1;
      this.onAttack?.('live');
    }

    if (this.state === 'attack' && this.move?.id === 'rain') {
      if (this.stateTime < 0.1 && this.grounded) {
        this.vy = 14;
        this.grounded = false;
        this.vx = 0;
      }
      if (this.stateTime > 0.5 && !this.fired) {
        this.fired = true;
        this.tokenRain(world);
      }
      return;
    }
    if (this.state === 'attack' && this.move?.id === 'slam') {
      this.vx = 0;
      if (this.stateTime < 0.6 && Math.random() < 0.4) world.effects.burst(this.x, this.y + 0.1, GOLD, 1, 2);
      if (this.stateTime >= 0.62 && !this.fired) {
        this.fired = true;
        this.shockwave(world);
      }
      return;
    }
    if (!this.free) return;

    const d = this.dx(world);
    const dist = Math.abs(d);
    this.face(world);
    this.chaseUp(world);
    const mayAct = world.enemyMayAct() && this.cooldown <= 0;
    const fast = this.live ? 0.7 : 1;

    if (mayAct && this.grounded && this.rainCooldown <= 0 && dist > 2.5) {
      world.takeEnemyTurn(1.6);
      this.rainCooldown = (this.live ? 5 : 7.5) + Math.random() * 2;
      this.cooldown = 1.5 * fast;
      this.fired = false;
      this.startMove(this.rain);
      this.talk(world, 'rain', true);
      this.onAttack?.('rain');
      return;
    }
    if (mayAct && this.grounded && this.slamCooldown <= 0 && dist < 6.5) {
      world.takeEnemyTurn(1.4);
      this.slamCooldown = (this.live ? 4.5 : 6.5) + Math.random() * 2;
      this.cooldown = 1.3 * fast;
      this.fired = false;
      this.startMove(this.slam);
      this.talk(world, 'slam', true);
      this.onAttack?.('slam');
      return;
    }
    if (mayAct && dist < 2.2 && Math.abs(world.player.y - this.y) < 1.4) {
      world.takeEnemyTurn(0.8);
      this.cooldown = (1.5 + Math.random() * 0.7) * fast;
      this.startMove(this.punch);
      return;
    }
    if (dist > 1.7) this.walk(d, this.live ? 4.6 : 3.4, dt);
    else this.stop(dt);
  }

  /** Fichas caem em volta do jogador (dá para quebrar com um soco). */
  private tokenRain(world: CombatWorld): void {
    const n = this.live ? 8 : 5;
    const px = world.player.x;
    for (let i = 0; i < n; i++) {
      const x = Math.max(-10.5, Math.min(10.5, px + (i - (n - 1) / 2) * 1.55 + (Math.random() - 0.5) * 0.6));
      const p = new Projectile(
        { x, y: 8.6 + Math.random() * 1.6, vx: 0, vy: -1, w: 0.5, h: 0.5, damage: 7, knockX: 3, team: 'villain', color: GOLD, gravity: 9, life: 3.2, breakable: true },
        tokenMesh(this.scene),
      );
      p.spin = 6;
      world.spawnProjectile(p);
    }
    CombatSfx.coin();
  }

  /** Onda de choque baixa para os dois lados (pule para escapar). */
  private shockwave(world: CombatWorld): void {
    world.arena.shake(0.45, 0.45);
    world.effects.burst(this.x, this.y + 0.1, GOLD, 24, 7);
    CombatSfx.slam();
    for (const dir of [-1, 1]) {
      const m = MeshBuilder.CreateBox('wave', { width: 0.5, height: 0.75, depth: 1.2 }, this.scene);
      m.material = emissiveMat(this.scene, 'wave', GOLD);
      const p = new Projectile(
        { x: this.x + dir * 1.2, y: this.y + 0.35, vx: dir * (this.live ? 13 : 11), w: 0.8, h: 0.7, damage: 9, knockX: 6, team: 'villain', color: GOLD, life: 1.7, breakable: false },
        m,
      );
      world.spawnProjectile(p);
    }
  }

  protected decorate(_dt: number, _pose: Pose): void {
    this.chain.rotation.z = Math.sin(this.anim * 4) * 0.12;
    const s = 1 + Math.sin(this.anim * 8) * 0.08;
    this.aura.scaling.set(s, 1, s);
  }
}

/** Modelo: jaqueta amarela, boné, óculos escuros, corrente de ouro e celular sempre gravando. */
function buildGringo(scene: Scene) {
  const root = new TransformNode('gringo', scene);
  root.scaling.setAll(1.3);
  const jacket = makeMat(scene, 'gr_jacket', new Color3(0.95, 0.72, 0.12), { specular: 0.3 });
  const shirt = makeMat(scene, 'gr_shirt', new Color3(0.08, 0.08, 0.1), { specular: 0.1 });
  const skin = makeMat(scene, 'gr_skin', new Color3(0.85, 0.62, 0.48), { specular: 0.15 });
  const pants = makeMat(scene, 'gr_pants', new Color3(0.15, 0.2, 0.35), { specular: 0.1 });
  const shoe = makeMat(scene, 'gr_shoe', new Color3(0.95, 0.95, 0.95), { specular: 0.3 });
  const gold = makeMat(scene, 'gr_gold', new Color3(0.6, 0.45, 0.1), { emissive: new Color3(0.9, 0.65, 0.15), specular: 0.9 });
  const glass = emissiveMat(scene, 'gr_glass', new Color3(0.05, 0.05, 0.08));
  const phone = emissiveMat(scene, 'gr_phone', new Color3(0.25, 0.5, 1));

  const hips = joint(scene, 'gr_hips', root, 0, 0.95);
  box(scene, 'gr_belly', [0.66, 0.5, 0.44], [0, 0.18, 0.02], shirt, hips);
  box(scene, 'gr_torso', [0.72, 0.5, 0.4], [0, 0.55, 0], jacket, hips);
  box(scene, 'gr_jacket_l', [0.2, 0.62, 0.46], [-0.27, 0.32, 0], jacket, hips);
  box(scene, 'gr_jacket_r', [0.2, 0.62, 0.46], [0.27, 0.32, 0], jacket, hips);
  const chain = MeshBuilder.CreateTorus('gr_chain', { diameter: 0.42, thickness: 0.045, tessellation: 18 }, scene);
  chain.material = gold;
  chain.parent = hips;
  chain.position.set(0, 0.58, 0.2);
  chain.rotation.x = Math.PI / 2 - 0.25;
  box(scene, 'gr_pendant', [0.13, 0.13, 0.04], [0, 0.38, 0.25], gold, hips);

  const head = joint(scene, 'gr_head_j', hips, 0, 0.82);
  box(scene, 'gr_head', [0.42, 0.44, 0.4], [0, 0.22, 0], skin, head);
  box(scene, 'gr_beard', [0.42, 0.14, 0.12], [0, 0.04, 0.16], shirt, head);
  box(scene, 'gr_glasses', [0.46, 0.1, 0.06], [0, 0.28, 0.21], glass, head);
  box(scene, 'gr_cap', [0.46, 0.14, 0.44], [0, 0.48, -0.01], jacket, head);
  box(scene, 'gr_brim', [0.42, 0.04, 0.24], [0, 0.42, 0.3], shirt, head);
  box(scene, 'gr_cap_logo', [0.14, 0.08, 0.02], [0, 0.5, 0.22], gold, head);

  const arm = (side: number) => {
    const j = joint(scene, `gr_arm_${side}`, hips, side * 0.46, 0.72);
    box(scene, `gr_sleeve_${side}`, [0.22, 0.54, 0.22], [0, -0.26, 0], jacket, j);
    box(scene, `gr_hand_${side}`, [0.18, 0.18, 0.18], [0, -0.6, 0], skin, j);
    return j;
  };
  const armL = arm(-1);
  const armR = arm(1);
  // Celular na mão esquerda, sempre gravando
  box(scene, 'gr_phone_body', [0.06, 0.32, 0.18], [0, -0.75, 0.08], shirt, armL);
  box(scene, 'gr_phone_screen', [0.02, 0.28, 0.15], [0.04, -0.75, 0.08], phone, armL);
  const leg = (side: number) => {
    const j = joint(scene, `gr_leg_${side}`, hips, side * 0.18, -0.08);
    box(scene, `gr_leg_m_${side}`, [0.24, 0.8, 0.24], [0, -0.42, 0], pants, j);
    box(scene, `gr_shoe_${side}`, [0.26, 0.14, 0.38], [0, -0.84, 0.06], shoe, j);
    return j;
  };

  const aura = MeshBuilder.CreateTorus('gr_aura', { diameter: 1.7, thickness: 0.06, tessellation: 24 }, scene);
  aura.material = emissiveMat(scene, 'gr_aura', GOLD);
  aura.parent = root;
  aura.position.y = 0.05;
  aura.setEnabled(false);

  const rig: Rig = { root, body: hips, head, armL, armR, legL: leg(-1), legR: leg(1), flash: [jacket, skin] };
  return { rig, aura, phone, chain };
}

/**
 * Núcleo de tokens exposto depois que o Gringo cai: fica parado no centro,
 * solta anéis de fichas e precisa ser destruído para recuperar os 28 GB.
 */
export class TokenCore extends Enemy {
  private visual: TransformNode;
  private ringCooldown = 2;

  constructor(scene: Scene, visual: TransformNode) {
    const root = new TransformNode('core_fighter', scene);
    const body = new TransformNode('core_body', scene);
    body.parent = root;
    super(scene, 'NÚCLEO 28 GB', GOLD.clone(), 120, { root, body, flash: [] });
    this.visual = visual;
    this.immovable = true;
    this.width = 1.9;
    this.height = 2.4;
    this.hurtInvuln = 0.1;
    this.lines = { hurt: ['*crack*', '*bzzzt*'], low: ['*ERRO CRÍTICO*'] };
  }

  protected think(dt: number, world: CombatWorld): void {
    this.ringCooldown -= dt;
    if (this.ringCooldown > 0) return;
    this.ringCooldown = this.hp < this.maxHp * 0.5 ? 2.1 : 2.8;
    const n = 8;
    const off = Math.random() * Math.PI;
    for (let i = 0; i < n; i++) {
      const a = off + (i / n) * Math.PI * 2;
      const p = new Projectile(
        { x: this.x + Math.cos(a) * 0.9, y: this.y + 1.7 + Math.sin(a) * 0.9, vx: Math.cos(a) * 5.5, vy: Math.sin(a) * 5.5, w: 0.45, h: 0.45, damage: 6, knockX: 3, team: 'villain', color: GOLD, life: 2.6, breakable: true },
        tokenMesh(this.scene),
      );
      p.spin = 5;
      world.spawnProjectile(p);
    }
    world.effects.burst(this.x, this.y + 1.7, GOLD, 10, 4);
    CombatSfx.coin();
  }

  protected decorate(_dt: number, _pose: Pose): void {
    if (!this.alive) return;
    const hurt = this.hp / this.maxHp;
    const s = 0.3 * (1 + Math.sin(this.anim * (4 + (1 - hurt) * 8)) * 0.04);
    this.visual.scaling.setAll(s);
    this.visual.position.set(this.x + (hurt < 0.3 ? (Math.random() - 0.5) * 0.08 : 0), this.y + 1.9, 1.2);
  }

  /** O núcleo não vira de lado nem é empurrado. */
  interrupt(): void {}
}
