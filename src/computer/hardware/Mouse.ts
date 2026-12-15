import type { Scene } from '@babylonjs/core/scene';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import type { RgbController } from '../../world/Rgb';
import { box, emissiveMat, makeMat } from '../../world/build';

/** Mouse gamer ergonômico com scroll e logo RGB. */
export function buildMouse(scene: Scene, parent: TransformNode, rgb: RgbController, position: [number, number, number]): Mesh {
  const root = new TransformNode('mouse', scene);
  root.parent = parent;
  root.position.set(...position);
  root.rotation.y = -0.12;

  const shell = makeMat(scene, 'mouse_shell', new Color3(0.06, 0.065, 0.08), { specular: 0.45, specularPower: 64 });
  const body = MeshBuilder.CreateSphere('mouse_body', { diameter: 1, segments: 12 }, scene);
  body.scaling.set(0.064, 0.042, 0.118);
  body.position.set(0, 0.0, 0.004);
  body.material = shell;
  body.parent = root;

  // Divisão entre os botões
  const seam = makeMat(scene, 'mouse_seam', new Color3(0.01, 0.01, 0.015));
  box(scene, 'mouse_seam', [0.0015, 0.004, 0.045], [0, 0.02, 0.032], seam, root).rotation.x = -0.32;

  // Scroll RGB
  const led = emissiveMat(scene, 'mouse_led');
  rgb.add(led, 0.7, 1.4);
  const wheel = MeshBuilder.CreateCylinder('mouse_wheel', { diameter: 0.014, height: 0.006, tessellation: 12 }, scene);
  wheel.material = led;
  wheel.parent = root;
  wheel.rotation.z = Math.PI / 2;
  wheel.position.set(0, 0.0195, 0.03);

  // Logo + fita lateral
  const logo = MeshBuilder.CreateDisc('mouse_logo', { radius: 0.007, tessellation: 6 }, scene);
  logo.material = led;
  logo.parent = root;
  logo.rotation.x = Math.PI / 2 - 0.45;
  logo.position.set(0, 0.0185, -0.028);
  return body;
}

/** Mousepad XL de tecido com borda RGB. */
export function buildMousepad(
  scene: Scene,
  parent: TransformNode,
  rgb: RgbController,
  position: [number, number, number],
  size: [number, number],
): void {
  const root = new TransformNode('mousepad', scene);
  root.parent = parent;
  root.position.set(...position);
  const [w, d] = size;
  const cloth = makeMat(scene, 'pad_cloth', new Color3(0.035, 0.04, 0.055), { specular: 0.02 });
  box(scene, 'pad', [w, 0.003, d], [0, 0.0015, 0], cloth, root);
  const edge = emissiveMat(scene, 'pad_edge');
  rgb.add(edge, 0.4, 1.1);
  const e = 0.004;
  box(scene, 'pad_edge_f', [w, e, e], [0, e / 2, -d / 2], edge, root);
  box(scene, 'pad_edge_b', [w, e, e], [0, e / 2, d / 2], edge, root);
  box(scene, 'pad_edge_l', [e, e, d], [-w / 2, e / 2, 0], edge, root);
  box(scene, 'pad_edge_r', [e, e, d], [w / 2, e / 2, 0], edge, root);
}
