import type { Scene } from '@babylonjs/core/scene';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';

/** Utilitários para montar objetos low-poly de forma enxuta. */

/** Luzes que afetam cada material (ambiente, luar, LED, abajur, tela, gabinete, corredor). */
export const MAX_LIGHTS = 8;

export interface MatOptions {
  emissive?: Color3;
  specular?: number;
  specularPower?: number;
  alpha?: number;
  unlit?: boolean;
}

export function makeMat(scene: Scene, name: string, diffuse: Color3, opts: MatOptions = {}): StandardMaterial {
  const m = new StandardMaterial(name, scene);
  m.diffuseColor = diffuse;
  m.specularColor = new Color3(1, 1, 1).scale(opts.specular ?? 0.05);
  if (opts.specularPower) m.specularPower = opts.specularPower;
  m.emissiveColor = opts.emissive ?? Color3.Black();
  if (opts.alpha !== undefined) m.alpha = opts.alpha;
  if (opts.unlit) m.disableLighting = true;
  m.maxSimultaneousLights = MAX_LIGHTS;
  return m;
}

/** Material só de emissão (LEDs, fitas, telas). */
export function emissiveMat(scene: Scene, name: string, color: Color3 = Color3.White()): StandardMaterial {
  const m = makeMat(scene, name, Color3.Black(), { emissive: color.clone(), specular: 0 });
  m.disableLighting = true;
  return m;
}

export function box(
  scene: Scene,
  name: string,
  size: [number, number, number],
  pos: [number, number, number],
  mat: StandardMaterial,
  parent?: TransformNode | null,
): Mesh {
  const b = MeshBuilder.CreateBox(name, { width: size[0], height: size[1], depth: size[2] }, scene);
  b.position.set(pos[0], pos[1], pos[2]);
  b.material = mat;
  if (parent) b.parent = parent;
  b.isPickable = false;
  return b;
}
