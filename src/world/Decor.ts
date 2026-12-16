import type { Scene } from '@babylonjs/core/scene';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { RgbController } from './Rgb';
import { box, emissiveMat, makeMat } from './build';
import { poster } from './Textures';
import { ROOM, DESK_POSITION } from './Bedroom';

/**
 * Detalhes que dão vida ao quarto: pôster, cortinas, porta, planta,
 * prateleira sobre a mesa, luminária de teto, lixeira com papéis,
 * headset, caneca, lata de energético e fita RGB sob a mesa.
 */
export function buildDecor(scene: Scene, rgb: RgbController): void {
  const root = new TransformNode('decor', scene);
  const W = ROOM.width, D = ROOM.depth, H = ROOM.height;

  const fabric = makeMat(scene, 'decor_curtain', new Color3(0.1, 0.12, 0.24), { specular: 0.02 });
  const metal = makeMat(scene, 'decor_metal', new Color3(0.15, 0.16, 0.2), { specular: 0.4, specularPower: 48 });
  const wood = makeMat(scene, 'decor_wood', new Color3(0.3, 0.22, 0.16), { specular: 0.08 });
  const door = makeMat(scene, 'decor_door', new Color3(0.26, 0.24, 0.27), { specular: 0.1 });
  const white = makeMat(scene, 'decor_white', new Color3(0.75, 0.78, 0.82), { specular: 0.3 });
  const leaf = makeMat(scene, 'decor_leaf', new Color3(0.12, 0.3, 0.18), { specular: 0.05 });
  const pot = makeMat(scene, 'decor_pot', new Color3(0.35, 0.2, 0.15), { specular: 0.1 });
  const black = makeMat(scene, 'decor_black', new Color3(0.03, 0.03, 0.04), { specular: 0.3 });

  // ---------- Pôster na parede direita, acima da cama ----------
  const posterMat = makeMat(scene, 'decor_poster', Color3.White(), { specular: 0.05 });
  posterMat.diffuseTexture = poster(scene);
  posterMat.emissiveColor = new Color3(0.12, 0.12, 0.14);
  const p = MeshBuilder.CreatePlane('poster', { width: 0.6, height: 0.9 }, scene);
  p.material = posterMat;
  p.parent = root;
  p.position.set(W / 2 - 0.005, 1.6, -1.2);
  p.rotation.y = Math.PI / 2;

  // ---------- Cortinas e varão na janela (parede esquerda) ----------
  const winZ = -0.4;
  for (const side of [-1, 1]) {
    const c = box(scene, `curtain_${side}`, [0.06, 1.75, 0.4], [-W / 2 + 0.06, 1.38, winZ + side * 0.88], fabric, root);
    c.scaling.x = 1;
  }
  const rod = MeshBuilder.CreateCylinder('curtain_rod', { diameter: 0.02, height: 2.3, tessellation: 8 }, scene);
  rod.material = metal;
  rod.parent = root;
  rod.rotation.x = Math.PI / 2;
  rod.position.set(-W / 2 + 0.08, 2.3, winZ);

  // ---------- Porta (parede da frente) ----------
  const doorX = -0.4;
  box(scene, 'door_panel', [0.85, 2.05, 0.04], [doorX, 1.025, -D / 2 + 0.02], door, root);
  box(scene, 'door_frame_l', [0.06, 2.12, 0.06], [doorX - 0.455, 1.06, -D / 2 + 0.03], wood, root);
  box(scene, 'door_frame_r', [0.06, 2.12, 0.06], [doorX + 0.455, 1.06, -D / 2 + 0.03], wood, root);
  box(scene, 'door_frame_t', [0.97, 0.06, 0.06], [doorX, 2.09, -D / 2 + 0.03], wood, root);
  for (const y of [0.55, 1.45]) box(scene, `door_inset_${y}`, [0.62, 0.7, 0.01], [doorX, y, -D / 2 + 0.045], wood, root);
  const knob = MeshBuilder.CreateSphere('door_knob', { diameter: 0.06, segments: 8 }, scene);
  knob.material = metal;
  knob.parent = root;
  knob.position.set(doorX + 0.33, 1.0, -D / 2 + 0.07);
  // Luz do corredor vazando por baixo da porta
  box(scene, 'door_gap_light', [0.8, 0.008, 0.01], [doorX, 0.004, -D / 2 + 0.045], emissiveMat(scene, 'door_gap', new Color3(0.9, 0.6, 0.35)), root);

  // ---------- Planta no canto ----------
  const plant = new TransformNode('plant', scene);
  plant.parent = root;
  plant.position.set(-W / 2 + 0.35, 0, -D / 2 + 0.35);
  const vase = MeshBuilder.CreateCylinder('plant_pot', { diameterTop: 0.32, diameterBottom: 0.24, height: 0.34, tessellation: 10 }, scene);
  vase.material = pot;
  vase.parent = plant;
  vase.position.y = 0.17;
  vase.checkCollisions = true;
  for (let i = 0; i < 9; i++) {
    const l = MeshBuilder.CreateIcoSphere(`plant_leaf_${i}`, { radius: 0.16, subdivisions: 1, flat: true }, scene);
    l.material = leaf;
    l.parent = plant;
    const a = (i / 9) * Math.PI * 2;
    l.position.set(Math.cos(a) * 0.12, 0.5 + (i % 3) * 0.17, Math.sin(a) * 0.12);
    l.scaling.set(0.8, 1.4, 0.8);
    l.rotation.set(Math.cos(a) * 0.4, a, Math.sin(a) * 0.4);
  }

  // ---------- Prateleira sobre a mesa ----------
  const shelf = new TransformNode('wall_shelf', scene);
  shelf.parent = root;
  shelf.position.set(DESK_POSITION.x - 0.15, 1.62, D / 2 - 0.11);
  box(scene, 'wall_shelf_board', [0.9, 0.025, 0.2], [0, 0, 0], wood, shelf);
  for (const sx of [-0.35, 0.35]) box(scene, `wall_shelf_bracket_${sx}`, [0.02, 0.08, 0.15], [sx, -0.05, 0.02], metal, shelf);
  // Livros, figura e uma lâmpada RGB em forma de cubo
  [0.06, 0.05, 0.07, 0.045].forEach((bw, i) => {
    const m = makeMat(scene, `wall_book_${i}`, [new Color3(0.5, 0.15, 0.2), new Color3(0.15, 0.3, 0.45), new Color3(0.45, 0.4, 0.2), new Color3(0.25, 0.2, 0.4)][i]);
    box(scene, `wall_book_${i}`, [bw * 0.5, 0.2, 0.14], [-0.38 + i * 0.035, 0.11, 0.01], m, shelf);
  });
  const figBody = MeshBuilder.CreateCylinder('fig_body', { diameterTop: 0.05, diameterBottom: 0.07, height: 0.09, tessellation: 8 }, scene);
  figBody.material = white;
  figBody.parent = shelf;
  figBody.position.set(-0.05, 0.058, 0);
  const figHead = MeshBuilder.CreateIcoSphere('fig_head', { radius: 0.04, subdivisions: 1, flat: true }, scene);
  figHead.material = white;
  figHead.parent = shelf;
  figHead.position.set(-0.05, 0.14, 0);
  for (const ex of [-0.015, 0.015]) {
    box(scene, `fig_eye_${ex}`, [0.008, 0.012, 0.004], [-0.05 + ex, 0.145, -0.038], black, shelf);
  }
  const cubeMat = emissiveMat(scene, 'shelf_cube');
  rgb.add(cubeMat, 0.8, 0.9);
  const cube = box(scene, 'shelf_cube', [0.07, 0.07, 0.07], [0.2, 0.048, 0], cubeMat, shelf);
  cube.rotation.y = 0.5;
  const cactus = MeshBuilder.CreateCylinder('shelf_cactus', { diameter: 0.04, height: 0.1, tessellation: 6 }, scene);
  cactus.material = leaf;
  cactus.parent = shelf;
  cactus.position.set(0.34, 0.08, 0);
  box(scene, 'shelf_cactus_pot', [0.06, 0.04, 0.06], [0.34, 0.032, 0], pot, shelf);

  // ---------- Luminária de teto (apagada) ----------
  const ceil = MeshBuilder.CreateCylinder('ceiling_lamp', { diameterTop: 0.2, diameterBottom: 0.45, height: 0.12, tessellation: 12 }, scene);
  ceil.material = white;
  ceil.parent = root;
  ceil.position.set(0, H - 0.08, 0);

  // ---------- Lixeira com bolas de papel ----------
  const bin = MeshBuilder.CreateCylinder('bin', { diameterTop: 0.26, diameterBottom: 0.2, height: 0.3, tessellation: 12 }, scene);
  bin.material = metal;
  bin.parent = root;
  bin.position.set(DESK_POSITION.x - 1.05, 0.15, D / 2 - 0.3);
  bin.checkCollisions = true;
  const paper = makeMat(scene, 'paper', new Color3(0.85, 0.85, 0.8));
  [[0.04, 0.31, 0.03], [-0.05, 0.32, -0.02], [0.28, 0.035, -0.2]].forEach(([px, py, pz], i) => {
    const ball = MeshBuilder.CreateIcoSphere(`paper_${i}`, { radius: 0.045, subdivisions: 1, flat: true }, scene);
    ball.material = paper;
    ball.parent = root;
    ball.position.set(bin.position.x + px, py, bin.position.z + pz);
  });

  // ---------- Objetos sobre a mesa ----------
  const deskTop = 0.76;
  const dx = DESK_POSITION.x, dz = DESK_POSITION.z;
  // Suporte com headset
  const stand = new TransformNode('headset_stand', scene);
  stand.parent = root;
  stand.position.set(dx - 0.66, deskTop, dz + 0.05);
  box(scene, 'hs_base', [0.11, 0.012, 0.11], [0, 0.006, 0], metal, stand);
  box(scene, 'hs_pole', [0.015, 0.26, 0.015], [0, 0.13, 0], metal, stand);
  // Arco do headset: tubo em semicírculo apoiado no suporte
  const arcPath: Vector3[] = [];
  for (let i = 0; i <= 16; i++) {
    const a = (i / 16) * Math.PI;
    arcPath.push(new Vector3(0, 0.19 + Math.sin(a) * 0.09, Math.cos(a) * 0.09));
  }
  const band = MeshBuilder.CreateTube('hs_band', { path: arcPath, radius: 0.009, tessellation: 8 }, scene);
  band.material = black;
  band.parent = stand;
  const cupMat = makeMat(scene, 'hs_cup', new Color3(0.05, 0.05, 0.06), { specular: 0.3 });
  const cupLed = emissiveMat(scene, 'hs_led');
  rgb.add(cupLed, 0.9, 1.1);
  for (const sz of [-1, 1]) {
    const cup = MeshBuilder.CreateCylinder(`hs_cup_${sz}`, { diameter: 0.09, height: 0.04, tessellation: 14 }, scene);
    cup.material = cupMat;
    cup.parent = stand;
    cup.rotation.x = Math.PI / 2;
    cup.position.set(0, 0.19, sz * 0.085);
    const ring = MeshBuilder.CreateTorus(`hs_ring_${sz}`, { diameter: 0.07, thickness: 0.006, tessellation: 20 }, scene);
    ring.material = cupLed;
    ring.parent = stand;
    ring.rotation.x = Math.PI / 2;
    ring.position.set(0, 0.19, sz * 0.107);
  }

  // Caneca
  const mug = MeshBuilder.CreateCylinder('mug', { diameter: 0.08, height: 0.1, tessellation: 14 }, scene);
  mug.material = white;
  mug.parent = root;
  mug.position.set(dx + 0.42, deskTop + 0.05, dz - 0.22);
  const handle = MeshBuilder.CreateTorus('mug_handle', { diameter: 0.05, thickness: 0.012, tessellation: 12 }, scene);
  handle.material = white;
  handle.parent = root;
  handle.rotation.x = Math.PI / 2;
  handle.position.set(dx + 0.465, deskTop + 0.05, dz - 0.22);
  box(scene, 'mug_coffee', [0.06, 0.002, 0.06], [dx + 0.42, deskTop + 0.095, dz - 0.22], makeMat(scene, 'coffee', new Color3(0.12, 0.06, 0.03)), root);

  // Lata de energético
  const can = MeshBuilder.CreateCylinder('can', { diameter: 0.055, height: 0.13, tessellation: 14 }, scene);
  can.material = makeMat(scene, 'can', new Color3(0.1, 0.55, 0.35), { specular: 0.6, specularPower: 64 });
  can.parent = root;
  can.position.set(dx - 0.68, deskTop + 0.065, dz - 0.25);

  // Fita RGB sob o tampo da mesa (ilumina o chão)
  const under = emissiveMat(scene, 'desk_under_rgb');
  rgb.add(under, 0.5, 1.2);
  box(scene, 'desk_under_strip', [1.5, 0.008, 0.01], [dx, deskTop - 0.045, dz - 0.36], under, root);
}
