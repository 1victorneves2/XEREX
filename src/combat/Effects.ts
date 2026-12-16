import type { Scene } from '@babylonjs/core/scene';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import type { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { emissiveMat } from '../world/build';
import type { Fighter } from './Fighter';
import type { CombatHUD } from './CombatHUD';
import { CombatSfx as Sfx } from '../ui/Sfx';

interface Particle {
  mesh: Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  max: number;
  gravity: number;
  size: number;
}

/** Faíscas de impacto, rastro de esquiva e explosões de derrota (pool de cubos). */
export class Effects {
  private scene: Scene;
  private hud: CombatHUD;
  private pool: Particle[] = [];
  private active: Particle[] = [];
  private mats = new Map<string, StandardMaterial>();

  constructor(scene: Scene, hud: CombatHUD) {
    this.scene = scene;
    this.hud = hud;
    for (let i = 0; i < 220; i++) {
      const mesh = MeshBuilder.CreateBox(`fx_${i}`, { size: 1 }, scene);
      mesh.isPickable = false;
      mesh.setEnabled(false);
      this.pool.push({ mesh, vx: 0, vy: 0, vz: 0, life: 0, max: 1, gravity: 0, size: 0.1 });
    }
  }

  private mat(c: Color3): StandardMaterial {
    const key = c.toHexString();
    let m = this.mats.get(key);
    if (!m) {
      m = emissiveMat(this.scene, `fx_${key}`, c);
      this.mats.set(key, m);
    }
    return m;
  }

  private spawn(x: number, y: number, z: number, c: Color3, vx: number, vy: number, vz: number, life: number, size: number, gravity = 14): void {
    const p = this.pool.pop() ?? this.active.shift();
    if (!p) return;
    p.mesh.material = this.mat(c);
    p.mesh.position.set(x, y, z);
    p.mesh.rotation.set(Math.random() * 3, Math.random() * 3, 0);
    p.mesh.scaling.setAll(size);
    p.mesh.setEnabled(true);
    Object.assign(p, { vx, vy, vz, life, max: life, size, gravity });
    this.active.push(p);
  }

  /** Explosão de partículas. */
  burst(x: number, y: number, c: Color3, n = 10, speed = 5): void {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = speed * (0.4 + Math.random() * 0.8);
      this.spawn(x, y, -0.3, c, Math.cos(a) * s, Math.sin(a) * s + 1.5, (Math.random() - 0.5) * 2, 0.35 + Math.random() * 0.3, 0.06 + Math.random() * 0.08);
    }
  }

  /** Impacto de golpe: faíscas, número de dano e som. */
  hit(target: Fighter, damage: number, heavy: boolean): void {
    const y = target.y + target.height * 0.6;
    this.burst(target.x, y, new Color3(1, 1, 1), heavy ? 10 : 5, heavy ? 8 : 5);
    this.burst(target.x, y, target.color, heavy ? 12 : 6, heavy ? 7 : 4);
    this.hud.damageNumber(target.x, target.headY, damage, heavy, target.team === 'hero');
    Sfx.hit(heavy);
  }

  /** Rastro da esquiva / investidas. */
  trail(f: Fighter): void {
    for (let i = 0; i < 2; i++) {
      this.spawn(
        f.x - f.facing * 0.2 + (Math.random() - 0.5) * 0.3,
        f.y + 0.3 + Math.random() * f.height * 0.8,
        -0.1,
        f.color,
        -f.facing * 1.5,
        0,
        0,
        0.25,
        0.08 + Math.random() * 0.06,
        0,
      );
    }
  }

  /** Derrota: explosão grande na cor do lutador. */
  ko(f: Fighter): void {
    this.burst(f.x, f.y + 1, f.color, 36, 9);
    this.burst(f.x, f.y + 1, new Color3(1, 1, 1), 14, 6);
    Sfx.ko();
  }

  update(dt: number): void {
    for (let i = this.active.length - 1; i >= 0; i--) {
      const p = this.active[i];
      p.life -= dt;
      if (p.life <= 0) {
        p.mesh.setEnabled(false);
        this.active.splice(i, 1);
        this.pool.push(p);
        continue;
      }
      p.vy -= p.gravity * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      p.mesh.rotation.x += dt * 8;
      p.mesh.scaling.setAll(p.size * (p.life / p.max));
    }
  }
}
