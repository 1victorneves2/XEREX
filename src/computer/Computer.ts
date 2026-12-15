import type { Scene } from '@babylonjs/core/scene';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import type { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { PointLight } from '@babylonjs/core/Lights/pointLight';
import { PALETTE } from '../engine/Scene';

/**
 * Computador físico sobre a mesa: monitor, gabinete, teclado e mouse.
 * A tela usa uma DynamicTexture — no Marco 3 ela será substituída/estendida
 * pelo desktop fictício e pelo gerenciador de tarefas (ver Desktop.ts / TaskManager.ts).
 */
export class Computer {
  readonly root: TransformNode;
  /** Malhas que o jogador pode mirar para interagir. */
  readonly interactMeshes: Mesh[] = [];
  readonly screenTexture: DynamicTexture;
  private screenLight: PointLight;
  private t = 0;

  constructor(scene: Scene, deskPosition: Vector3, deskHeight = 0.76) {
    this.root = new TransformNode('computer', scene);
    this.root.position.set(deskPosition.x, deskHeight, deskPosition.z);

    const mat = (name: string, c: Color3, emissive?: Color3) => {
      const m = new StandardMaterial(`pc_${name}`, scene);
      m.diffuseColor = c;
      m.specularColor = new Color3(0.15, 0.15, 0.15);
      if (emissive) m.emissiveColor = emissive;
      m.maxSimultaneousLights = 6;
      return m;
    };
    const plastic = mat('plastic', new Color3(0.06, 0.065, 0.08));
    const led = mat('led', Color3.Black(), PALETTE.cyan);

    const box = (name: string, w: number, h: number, d: number, x: number, y: number, z: number, m: StandardMaterial) => {
      const b = MeshBuilder.CreateBox(name, { width: w, height: h, depth: d }, scene);
      b.position.set(x, y, z);
      b.material = m;
      b.parent = this.root;
      return b;
    };

    // Monitor (virado para -z, em direção ao quarto)
    const mz = 0.12;
    const stand = box('pc_stand', 0.06, 0.2, 0.06, 0, 0.1, mz + 0.05, plastic);
    const foot = box('pc_foot', 0.28, 0.02, 0.2, 0, 0.01, mz + 0.05, plastic);
    const bezel = box('pc_bezel', 0.82, 0.5, 0.04, 0, 0.43, mz, plastic);

    // Tela
    this.screenTexture = new DynamicTexture('pc_screen_tex', { width: 1024, height: 576 }, scene, true);
    const screenMat = new StandardMaterial('pc_screen', scene);
    screenMat.diffuseColor = Color3.Black();
    screenMat.specularColor = Color3.Black();
    screenMat.emissiveTexture = this.screenTexture;
    screenMat.disableLighting = true;
    const screen = MeshBuilder.CreatePlane('pc_screen', { width: 0.76, height: 0.43 }, scene);
    screen.material = screenMat;
    screen.parent = this.root;
    screen.position.set(0, 0.43, mz - 0.021);
    this.drawIdleScreen();

    // Gabinete ao lado do monitor, com LEDs
    const tower = box('pc_tower', 0.2, 0.45, 0.42, 0.62, 0.225, 0.05, plastic);
    box('pc_tower_led', 0.005, 0.35, 0.01, 0.51, 0.24, -0.16, led);
    box('pc_power_led', 0.02, 0.02, 0.005, 0.62, 0.4, -0.163, led);

    // Teclado e mouse
    const keyboard = box('pc_keyboard', 0.45, 0.02, 0.15, -0.05, 0.01, -0.2, plastic);
    box('pc_keys_glow', 0.42, 0.004, 0.12, -0.05, 0.022, -0.2, mat('keys', Color3.Black(), PALETTE.cyan.scale(0.25)));
    const mouse = box('pc_mouse', 0.06, 0.025, 0.1, 0.3, 0.012, -0.2, plastic);

    this.interactMeshes.push(screen, bezel, stand, foot, keyboard, mouse, tower);

    // Luz ciano emitida pela tela
    this.screenLight = new PointLight('pc_screen_light', this.root.position.add(screen.position).addInPlaceFromFloats(0, 0, -0.35), scene);
    this.screenLight.diffuse = PALETTE.cyan;
    this.screenLight.specular = PALETTE.cyan.scale(0.3);
    this.screenLight.intensity = 1.3;
    this.screenLight.range = 4;

    // Leve cintilação da tela (vida/suspense)
    scene.onBeforeRenderObservable.add(() => {
      this.t += scene.getEngine().getDeltaTime() / 1000;
      const flicker = Math.sin(this.t * 2.1) * 0.05 + (Math.random() < 0.01 ? -0.25 : 0);
      this.screenLight.intensity = 1.3 + flicker;
    });
  }

  /** Tela de espera: placeholder até o sistema operacional fictício (Marco 3). */
  drawIdleScreen(): void {
    const ctx = this.screenTexture.getContext() as CanvasRenderingContext2D;
    const { width: w, height: h } = this.screenTexture.getSize();
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#04122b');
    grad.addColorStop(1, '#020611');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    // Linhas de varredura
    ctx.fillStyle = 'rgba(80,200,255,0.04)';
    for (let y = 0; y < h; y += 4) ctx.fillRect(0, y, w, 1);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#5ad8ff';
    ctx.font = 'bold 64px monospace';
    ctx.fillText('SNOWDROP OS', w / 2, h / 2 - 10);
    ctx.font = '28px monospace';
    ctx.fillStyle = '#9fdcff';
    ctx.fillText('sessão bloqueada — pressione E', w / 2, h / 2 + 50);
    ctx.font = '22px monospace';
    ctx.fillStyle = '#3b6d8c';
    ctx.fillText('memória em uso: 28.0 GB / 32 GB', w / 2, h - 40);
    this.screenTexture.update();
  }
}
