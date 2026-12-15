import type { Scene } from '@babylonjs/core/scene';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { box, emissiveMat, makeMat } from '../world/build';
import { Fighter, joint, type Pose, type Rig } from '../combat/Fighter';
import type { CombatWorld } from '../combat/types';
import { Projectile } from '../combat/Projectile';
import { CombatSfx } from '../ui/Sfx';

const GREEN = new Color3(0.27, 0.94, 0.54);
export const GROK_HEX = '#46f08a';

/**
 * GROK: aliado de suporte controlado por lógica simples. Acompanha o Elgato,
 * dispara pulsos de varredura, marca inimigos com a Análise de Fraqueza
 * (dano extra e quebra escudos) e interrompe golpes perigosos.
 */
export class GrokAlly extends Fighter {
  private shotCooldown = 2;
  private analysisCooldown = 6;
  private interruptCooldown = 4;
  private drone: Mesh;
  private droneT = 0;

  constructor(scene: Scene) {
    const { rig, drone } = buildGrok(scene);
    super(scene, 'Grok', GREEN.clone(), 'hero', 999, rig);
    this.drone = drone;
    this.targetable = false;
    this.essential = false;
    this.width = 0.7;
  }

  /** Ponto do drone (origem dos feixes). */
  get droneX(): number {
    return this.x - this.facing * 0.3;
  }
  get droneY(): number {
    return this.y + 2.35;
  }

  private nearestEnemy(world: CombatWorld) {
    const foes = world.opponentsOf(this).filter((f) => f.essential);
    const all = foes.length ? foes : world.opponentsOf(this);
    return all.sort((a, b) => Math.abs(a.x - world.player.x) - Math.abs(b.x - world.player.x))[0] ?? null;
  }

  protected think(dt: number, world: CombatWorld): void {
    this.shotCooldown -= dt;
    this.analysisCooldown -= dt;
    this.interruptCooldown -= dt;
    if (!this.free) return;
    const p = world.player;
    const target = this.nearestEnemy(world);

    // Fica um pouco atrás do Elgato
    const desired = Math.max(-10, Math.min(10, p.x - p.facing * 2.3));
    const d = desired - this.x;
    const speed = Math.abs(d) > 4 ? 7 : 4.5;
    const tv = Math.abs(d) > 0.4 ? Math.sign(d) * speed : 0;
    this.vx += Math.sign(tv - this.vx) * Math.min(Math.abs(tv - this.vx), 40 * dt);
    if (this.grounded) this.setState(Math.abs(this.vx) > 0.4 ? 'run' : 'idle');
    if (this.grounded && p.grounded && p.y - this.y > 1.5 && Math.abs(p.x - this.x) < 4) {
      this.vy = 13.6;
      this.grounded = false;
    }
    if (this.grounded && this.y > 1.5 && p.y < 0.5) {
      this.dropping = true;
      this.vy = -2;
    }
    if (target) this.facing = target.x > this.x ? 1 : -1;
    else this.facing = p.facing;
    if (!target) return;

    // Interrompe golpes fortes ainda na preparação
    if (this.interruptCooldown <= 0) {
      const threat = world.opponentsOf(this).find(
        (e) => e.state === 'attack' && e.move?.armor && e.move.active[0] > 0.3 && e.stateTime < e.move.active[0] - 0.05 && Math.abs(e.x - p.x) < 7,
      );
      if (threat) {
        this.interruptCooldown = 7;
        world.effects.beam(this.droneX, this.droneY, threat.x, threat.y + threat.height * 0.6, GREEN, 0.3, 0.12);
        threat.interrupt(0.6);
        world.effects.burst(threat.x, threat.y + 1, GREEN, 12, 5);
        world.hud.say(this, 'Interrompido!', 1.2);
        CombatSfx.zap();
        return;
      }
    }

    // Análise de Fraqueza: marca o inimigo e abre uma brecha
    if (this.analysisCooldown <= 0 && Math.abs(target.x - this.x) < 12) {
      this.analysisCooldown = 9 + Math.random() * 3;
      this.analyze(target, world, 4.5);
      world.hud.radio('Grok', GROK_HEX, `Análise de Fraqueza em ${target.name}! Bate agora!`, 2.6);
      return;
    }

    // Pulso de varredura (dano leve)
    if (this.shotCooldown <= 0 && Math.abs(target.x - this.x) < 11) {
      this.shotCooldown = 2.2 + Math.random() * 0.8;
      const m = MeshBuilder.CreateIcoSphere('grok_pulse', { radius: 0.16, subdivisions: 1 }, this.scene);
      m.material = emissiveMat(this.scene, 'grok_pulse', GREEN);
      const dir = target.x > this.x ? 1 : -1;
      const pr = new Projectile(
        { x: this.droneX, y: this.droneY, vx: dir * 11, w: 0.4, h: 0.4, damage: 3, knockX: 1.5, team: 'hero', color: GREEN, life: 1.4, breakable: false },
        m,
      );
      pr.vy = Math.max(-3, Math.min(3, (target.y + 1 - this.droneY) * 1.2));
      world.spawnProjectile(pr);
      CombatSfx.shoot();
    }
  }

  analyze(target: Fighter, world: CombatWorld, seconds: number): void {
    world.effects.beam(this.droneX, this.droneY, target.x, target.y + target.height * 0.6, GREEN, 0.45, 0.1);
    target.markVulnerable(seconds);
    CombatSfx.zap();
  }

  /** Golpe combinado: o Grok aparece do outro lado do alvo e o marca com um feixe forte. */
  combo(target: Fighter, world: CombatWorld): void {
    world.effects.burst(this.x, this.y + 1, GREEN, 12, 5);
    const side = target.x > world.player.x ? 1 : -1;
    this.place(Math.max(-10.4, Math.min(10.4, target.x + side * 1.6)), target.y);
    this.facing = side > 0 ? -1 : 1;
    world.effects.burst(this.x, this.y + 1, GREEN, 16, 6);
    world.effects.beam(this.droneX, this.droneY, target.x, target.y + target.height * 0.6, GREEN, 0.6, 0.22);
    target.markVulnerable(5);
    target.takeHit({ damage: 10, knockX: -side * 2, knockY: 3, stun: 0.6, heavy: true }, world);
    this.analysisCooldown = Math.max(this.analysisCooldown, 4);
  }

  /** O Grok não toma dano (aliado de suporte). */
  takeHit(): boolean {
    return false;
  }

  protected decorate(dt: number, _pose: Pose): void {
    this.droneT += dt;
    this.drone.position.set(Math.sin(this.droneT * 1.7) * 0.25 - 0.35, 2.25 + Math.sin(this.droneT * 2.6) * 0.08, Math.cos(this.droneT * 1.7) * 0.25);
    this.drone.rotation.y += dt * 3;
  }
}

/** Modelo do Grok: investigador de sobretudo com visor verde e um drone de varredura. */
function buildGrok(scene: Scene) {
  const root = new TransformNode('grok', scene);
  root.scaling.setAll(1.05);
  const coat = makeMat(scene, 'gk_coat', new Color3(0.13, 0.16, 0.15), { specular: 0.2 });
  const dark = makeMat(scene, 'gk_dark', new Color3(0.05, 0.06, 0.06), { specular: 0.1 });
  const skin = makeMat(scene, 'gk_skin', new Color3(0.55, 0.6, 0.58), { specular: 0.15 });
  const glow = emissiveMat(scene, 'gk_glow', GREEN);

  const hips = joint(scene, 'gk_hips', root, 0, 0.95);
  box(scene, 'gk_torso', [0.5, 0.64, 0.32], [0, 0.34, 0], coat, hips);
  box(scene, 'gk_coat_tail', [0.54, 0.45, 0.34], [0, -0.15, -0.01], coat, hips);
  box(scene, 'gk_collar', [0.56, 0.12, 0.36], [0, 0.66, 0], coat, hips);
  box(scene, 'gk_trim', [0.04, 0.95, 0.02], [0.09, 0.15, 0.17], glow, hips);
  const head = joint(scene, 'gk_head_j', hips, 0, 0.72);
  box(scene, 'gk_head', [0.36, 0.4, 0.34], [0, 0.2, 0], skin, head);
  box(scene, 'gk_hair', [0.4, 0.14, 0.38], [0, 0.42, -0.02], dark, head);
  box(scene, 'gk_visor', [0.4, 0.09, 0.05], [0, 0.24, 0.18], glow, head);
  box(scene, 'gk_headset', [0.06, 0.16, 0.16], [0.21, 0.2, 0], dark, head);
  box(scene, 'gk_mic', [0.03, 0.03, 0.18], [0.2, 0.08, 0.1], glow, head);
  const arm = (side: number) => {
    const j = joint(scene, `gk_arm_${side}`, hips, side * 0.31, 0.56);
    box(scene, `gk_sleeve_${side}`, [0.15, 0.5, 0.15], [0, -0.25, 0], coat, j);
    box(scene, `gk_hand_${side}`, [0.12, 0.12, 0.12], [0, -0.56, 0], skin, j);
    return j;
  };
  const leg = (side: number) => {
    const j = joint(scene, `gk_leg_${side}`, hips, side * 0.13, -0.3);
    box(scene, `gk_leg_m_${side}`, [0.17, 0.62, 0.17], [0, -0.31, 0], dark, j);
    box(scene, `gk_boot_${side}`, [0.19, 0.1, 0.28], [0, -0.62, 0.04], dark, j);
    return j;
  };
  const drone = MeshBuilder.CreateIcoSphere('gk_drone', { radius: 0.13, subdivisions: 1 }, scene);
  drone.material = glow;
  drone.parent = root;
  const ring = MeshBuilder.CreateTorus('gk_drone_ring', { diameter: 0.36, thickness: 0.025, tessellation: 16 }, scene);
  ring.material = glow;
  ring.parent = drone;

  const rig: Rig = { root, body: hips, head, armL: arm(-1), armR: arm(1), legL: leg(-1), legR: leg(1), flash: [] };
  return { rig, drone };
}
