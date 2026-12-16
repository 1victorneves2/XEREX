import type { Scene } from '@babylonjs/core/scene';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { PointLight } from '@babylonjs/core/Lights/pointLight';
import type { RgbController } from '../../world/Rgb';
import { box, emissiveMat, makeMat } from '../../world/build';

/** Dimensões do gabinete (m): largura x, altura y, profundidade z. */
const W = 0.21, H = 0.46, D = 0.42;

/**
 * Gabinete gamer com frente e lateral de vidro, mostrando por dentro:
 * 3 fans frontais e 1 traseira (girando, anel RGB), placa-mãe, water cooler
 * com anel RGB, 4 pentes de memória RGB, placa de vídeo com fita RGB e
 * cobertura da fonte. Frente voltada para o quarto (-z); vidro lateral em -x.
 */
export class Tower {
  readonly root: TransformNode;
  /** Malhas externas usadas para mirar/interagir. */
  readonly shellMeshes: Mesh[] = [];
  private blades: TransformNode[] = [];

  constructor(scene: Scene, parent: TransformNode, rgb: RgbController, position: [number, number, number]) {
    this.root = new TransformNode('tower', scene);
    this.root.parent = parent;
    this.root.position.set(...position);

    const metal = makeMat(scene, 'tower_metal', new Color3(0.05, 0.055, 0.07), { specular: 0.25, specularPower: 32 });
    const glass = makeMat(scene, 'tower_glass', new Color3(0.05, 0.08, 0.12), { specular: 0.9, specularPower: 128, alpha: 0.16 });
    glass.backFaceCulling = false;
    const pcb = makeMat(scene, 'tower_pcb', new Color3(0.04, 0.05, 0.06), { specular: 0.1 });
    const darkPart = makeMat(scene, 'tower_part', new Color3(0.09, 0.09, 0.11), { specular: 0.3 });
    const silver = makeMat(scene, 'tower_silver', new Color3(0.35, 0.37, 0.4), { specular: 0.6, specularPower: 64 });

    const r = this.root;
    const t = 0.008; // espessura das chapas

    // ---------- Carcaça ----------
    this.shellMeshes.push(
      box(scene, 'tower_top', [W, t, D], [0, H - t / 2, 0], metal, r),
      box(scene, 'tower_bottom', [W, t, D], [0, t / 2, 0], metal, r),
      box(scene, 'tower_right', [t, H, D], [W / 2 - t / 2, H / 2, 0], metal, r),
      box(scene, 'tower_back', [W, H, t], [0, H / 2, D / 2 - t / 2], metal, r),
    );
    // Pés
    for (const sz of [-1, 1]) box(scene, `tower_foot_${sz}`, [W - 0.02, 0.012, 0.03], [0, -0.006, sz * (D / 2 - 0.04)], darkPart, r);
    // Vidros: frente (-z) e lateral (-x)
    const glassFront = box(scene, 'tower_glass_front', [W, H, 0.004], [0, H / 2, -D / 2 + 0.002], glass, r);
    const glassSide = box(scene, 'tower_glass_side', [0.004, H, D], [-W / 2 + 0.002, H / 2, 0], glass, r);
    this.shellMeshes.push(glassFront, glassSide);
    // Moldura do vidro (bordas finas)
    for (const y of [t, H - t]) box(scene, `tower_frame_h${y}`, [0.012, 0.012, D], [-W / 2 + 0.006, y, 0], metal, r);
    for (const z of [-D / 2 + 0.006, D / 2 - 0.006]) box(scene, `tower_frame_v${z}`, [0.012, H, 0.012], [-W / 2 + 0.006, H / 2, z], metal, r);
    // Botão power + LED
    const power = emissiveMat(scene, 'tower_power');
    rgb.add(power, 0.1, 1.2);
    box(scene, 'tower_power_btn', [0.03, 0.004, 0.03], [0.05, H + 0.002, -D / 2 + 0.05], power, r);

    // ---------- Fans ----------
    const fanZ = -D / 2 + 0.03;
    [0.105, 0.235, 0.365].forEach((y, i) => this.fan(scene, rgb, [0, y, fanZ], 0, i * 0.12));
    this.fan(scene, rgb, [0, 0.355, D / 2 - 0.03], Math.PI, 0.45);

    // ---------- Placa-mãe ----------
    const mbX = W / 2 - t - 0.002;
    box(scene, 'mb_board', [0.004, 0.3, 0.3], [mbX, 0.28, 0.04], pcb, r);
    // Dissipadores dos VRMs e chipset
    box(scene, 'mb_vrm_top', [0.02, 0.02, 0.12], [mbX - 0.012, 0.415, 0.02], silver, r);
    box(scene, 'mb_vrm_side', [0.02, 0.1, 0.02], [mbX - 0.012, 0.35, -0.07], silver, r);
    box(scene, 'mb_chipset', [0.012, 0.05, 0.05], [mbX - 0.008, 0.16, 0.12], darkPart, r);
    const chipsetLed = emissiveMat(scene, 'mb_chipset_led');
    rgb.add(chipsetLed, 0.6, 0.9);
    box(scene, 'mb_chipset_logo', [0.002, 0.008, 0.035], [mbX - 0.015, 0.16, 0.12], chipsetLed, r);

    // ---------- Water cooler (bloco da CPU) ----------
    const pump = MeshBuilder.CreateCylinder('cpu_pump', { diameter: 0.065, height: 0.028, tessellation: 24 }, scene);
    pump.material = darkPart;
    pump.parent = r;
    pump.rotation.z = Math.PI / 2;
    pump.position.set(mbX - 0.016, 0.33, 0.0);
    const ringMat = emissiveMat(scene, 'cpu_ring');
    rgb.add(ringMat, 0.3, 1.3);
    const ring = MeshBuilder.CreateTorus('cpu_ring', { diameter: 0.058, thickness: 0.006, tessellation: 32 }, scene);
    ring.material = ringMat;
    ring.parent = r;
    ring.rotation.z = Math.PI / 2;
    ring.position.set(mbX - 0.031, 0.33, 0.0);
    const cap = MeshBuilder.CreateCylinder('cpu_cap', { diameter: 0.03, height: 0.004, tessellation: 24 }, scene);
    cap.material = ringMat;
    cap.parent = r;
    cap.rotation.z = Math.PI / 2;
    cap.position.set(mbX - 0.031, 0.33, 0.0);
    // Mangueiras até a frente (radiador)
    for (const dy of [-0.012, 0.012]) {
      const hose = MeshBuilder.CreateTube(
        `cpu_hose_${dy}`,
        {
          path: [
            new Vector3(mbX - 0.03, 0.33 + dy, -0.02),
            new Vector3(mbX - 0.06, 0.40 + dy, -0.08),
            new Vector3(-0.02, 0.42 + dy, -D / 2 + 0.06),
          ],
          radius: 0.006,
          tessellation: 8,
        },
        scene,
      );
      hose.material = darkPart;
      hose.parent = r;
    }

    // ---------- Memórias RAM ----------
    [0.075, 0.09, 0.105, 0.12].forEach((z, i) => {
      box(scene, `ram_${i}`, [0.032, 0.11, 0.007], [mbX - 0.018, 0.33, z], darkPart, r);
      const led = emissiveMat(scene, `ram_led_${i}`);
      rgb.add(led, 0.08 * i, 1.4);
      box(scene, `ram_led_${i}`, [0.03, 0.012, 0.007], [mbX - 0.018, 0.39, z], led, r);
    });

    // ---------- Placa de vídeo ----------
    box(scene, 'gpu_body', [0.11, 0.05, 0.29], [mbX - 0.057, 0.19, -0.03], darkPart, r);
    box(scene, 'gpu_backplate', [0.11, 0.004, 0.29], [mbX - 0.057, 0.217, -0.03], silver, r);
    const gpuLed = emissiveMat(scene, 'gpu_led');
    rgb.add(gpuLed, 0.2, 1.4);
    box(scene, 'gpu_strip', [0.003, 0.008, 0.25], [mbX - 0.113, 0.2, -0.03], gpuLed, r);
    box(scene, 'gpu_logo', [0.003, 0.02, 0.06], [mbX - 0.113, 0.18, 0.06], gpuLed, r);

    // ---------- Cobertura da fonte (PSU shroud) ----------
    box(scene, 'psu_shroud', [W - 2 * t, 0.075, D - 2 * t], [0, 0.0455, 0], metal, r);
    const shroudLed = emissiveMat(scene, 'psu_led');
    rgb.add(shroudLed, 0.55, 0.8);
    box(scene, 'psu_strip', [0.003, 0.006, D - 0.06], [-W / 2 + 0.012, 0.075, 0], shroudLed, r);

    // ---------- Luz RGB interna (vaza pelo vidro e tinge a mesa/parede) ----------
    const light = new PointLight('tower_rgb_light', this.root.getAbsolutePosition(), scene);
    light.parent = r;
    light.position.set(-0.04, 0.28, -0.05);
    light.specular = Color3.Black();
    light.range = 1.4;
    rgb.addLight(light, 0.25, 0.7);

    // Rotação das hélices
    scene.onBeforeRenderObservable.add(() => {
      const dt = scene.getEngine().getDeltaTime() / 1000;
      for (const b of this.blades) b.rotation.z += dt * 9;
    });
  }

  /** Fan de 120 mm: moldura, anel RGB e hélice giratória (eixo z). */
  private fan(scene: Scene, rgb: RgbController, pos: [number, number, number], rotY: number, phase: number): void {
    const g = new TransformNode('fan', scene);
    g.parent = this.root;
    g.position.set(...pos);
    g.rotation.y = rotY;

    const frame = makeMat(scene, 'fan_frame', new Color3(0.05, 0.05, 0.06));
    const bladeMat = makeMat(scene, 'fan_blade', new Color3(0.12, 0.13, 0.16), { alpha: 0.85 });
    const ringMat = emissiveMat(scene, 'fan_ring');
    rgb.add(ringMat, phase, 1.3);

    const ring = MeshBuilder.CreateTorus('fan_ring', { diameter: 0.112, thickness: 0.008, tessellation: 32 }, scene);
    ring.material = ringMat;
    ring.parent = g;
    ring.rotation.x = Math.PI / 2;

    // Moldura quadrada de 120 mm
    const s = 0.124, f = 0.008;
    box(scene, 'fan_frame_t', [s, f, 0.012], [0, s / 2 - f / 2, 0.006], frame, g);
    box(scene, 'fan_frame_b', [s, f, 0.012], [0, -s / 2 + f / 2, 0.006], frame, g);
    box(scene, 'fan_frame_l', [f, s, 0.012], [-s / 2 + f / 2, 0, 0.006], frame, g);
    box(scene, 'fan_frame_r', [f, s, 0.012], [s / 2 - f / 2, 0, 0.006], frame, g);

    const hub = new TransformNode('fan_hub', scene);
    hub.parent = g;
    this.blades.push(hub);
    const hubMesh = MeshBuilder.CreateCylinder('fan_hub_mesh', { diameter: 0.038, height: 0.012, tessellation: 16 }, scene);
    hubMesh.material = frame;
    hubMesh.parent = hub;
    hubMesh.rotation.x = Math.PI / 2;
    for (let i = 0; i < 7; i++) {
      const pivot = new TransformNode('blade_pivot', scene);
      pivot.parent = hub;
      pivot.rotation.z = (i / 7) * Math.PI * 2;
      const blade = box(scene, 'fan_blade', [0.022, 0.034, 0.002], [0, 0.034, 0], bladeMat, pivot);
      blade.rotation.y = 0.5;
    }
  }
}
