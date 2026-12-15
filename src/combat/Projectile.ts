import type { Scene } from '@babylonjs/core/scene';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import type { Box } from './HitboxSystem';
import type { Team } from './Fighter';

export interface ProjectileOptions {
  x: number;
  y: number;
  vx: number;
  vy?: number;
  w: number;
  h: number;
  damage: number;
  knockX: number;
  team: Team;
  color: Color3;
  life?: number;
  gravity?: number;
  /** Pode ser destruído por um golpe. */
  breakable?: boolean;
}

/** Projétil simples (mensagens falsas do Craude, tokens do Gringo...). */
export class Projectile {
  x: number;
  y: number;
  vx: number;
  vy: number;
  readonly w: number;
  readonly h: number;
  readonly damage: number;
  readonly knockX: number;
  readonly team: Team;
  readonly color: Color3;
  readonly breakable: boolean;
  readonly mesh: Mesh;
  life: number;
  gravity: number;
  dead = false;
  spin = 0;

  constructor(opts: ProjectileOptions, mesh: Mesh) {
    this.x = opts.x;
    this.y = opts.y;
    this.vx = opts.vx;
    this.vy = opts.vy ?? 0;
    this.w = opts.w;
    this.h = opts.h;
    this.damage = opts.damage;
    this.knockX = opts.knockX;
    this.team = opts.team;
    this.color = opts.color;
    this.life = opts.life ?? 4;
    this.gravity = opts.gravity ?? 0;
    this.breakable = opts.breakable ?? true;
    this.mesh = mesh;
    this.sync();
  }

  /** Caixa de colisão (base no y). */
  get box(): Box {
    return { x: this.x, y: this.y - this.h / 2, w: this.w, h: this.h };
  }

  update(dt: number): void {
    this.vy -= this.gravity * dt;
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.life -= dt;
    if (this.life <= 0 || this.y < -1) this.dead = true;
    this.sync();
  }

  private sync(): void {
    this.mesh.position.set(this.x, this.y, -0.2);
    if (this.spin) this.mesh.rotation.z += this.spin * 0.016;
  }

  dispose(): void {
    this.mesh.dispose(false, true);
  }
}

/** Balão de fala usado como projétil (texto curto). */
export function speechBubbleMesh(scene: Scene, text: string, color: string, flip: boolean): Mesh {
  const tex = new DynamicTexture('bubble_tex', { width: 256, height: 128 }, scene, true);
  tex.hasAlpha = true;
  const c = tex.getContext() as CanvasRenderingContext2D;
  c.clearRect(0, 0, 256, 128);
  c.fillStyle = color;
  c.strokeStyle = '#fff';
  c.lineWidth = 6;
  c.beginPath();
  c.roundRect(10, 10, 236, 84, 26);
  c.fill();
  c.stroke();
  c.beginPath();
  const tx = flip ? 196 : 60;
  c.moveTo(tx - 18, 90);
  c.lineTo(tx + (flip ? 24 : -24), 122);
  c.lineTo(tx + 18, 90);
  c.closePath();
  c.fill();
  c.fillStyle = '#1a0d00';
  c.font = 'bold 34px sans-serif';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText(text, 128, 54);
  tex.update();
  const mat = new StandardMaterial('bubble_mat', scene);
  mat.diffuseTexture = tex;
  mat.emissiveTexture = tex;
  mat.useAlphaFromDiffuseTexture = true;
  mat.disableLighting = true;
  mat.backFaceCulling = false;
  const mesh = MeshBuilder.CreatePlane('bubble', { width: 1.3, height: 0.65 }, scene);
  mesh.material = mat;
  mesh.isPickable = false;
  return mesh;
}

/** Ficha de token dourada (projéteis do Gringo, Marco 7). */
export function tokenMesh(scene: Scene): Mesh {
  const m = MeshBuilder.CreateCylinder('token', { diameter: 0.45, height: 0.08, tessellation: 14 }, scene);
  m.rotation.x = Math.PI / 2;
  const mat = new StandardMaterial('token_mat', scene);
  mat.diffuseColor = new Color3(0.5, 0.35, 0.05);
  mat.emissiveColor = new Color3(1, 0.75, 0.2);
  m.material = mat;
  return m;
}
