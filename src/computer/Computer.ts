import type { Scene } from '@babylonjs/core/scene';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { PointLight } from '@babylonjs/core/Lights/pointLight';
import { PALETTE } from '../engine/Scene';

/**
 * Computador físico sobre a mesa: monitor, gabinete, teclado e mouse.
 * A tela 3D usa uma DynamicTexture. Ao interagir, a câmera se aproxima e a
 * interface do sistema fictício abre em HTML (ui/ComputerUI.ts + computer/Desktop.ts).
 */
export class Computer {
  readonly root: TransformNode;
  /** Malhas que o jogador pode mirar para interagir. */
  readonly interactMeshes: Mesh[] = [];
  readonly screenTexture: DynamicTexture;
  /** Centro da tela, em coordenadas do mundo. */
  readonly screenCenter: Vector3;
  /** Onde a câmera fica quando o jogador usa o computador. */
  readonly viewPoint: Vector3;
  private screenLight: PointLight;
  private t = 0;
  private glitchUntil = 0;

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
    this.screenCenter = this.root.position.add(screen.position);
    this.viewPoint = this.screenCenter.add(new Vector3(0, 0.02, -0.62));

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
      const glitching = performance.now() < this.glitchUntil;
      const flicker = Math.sin(this.t * 2.1) * 0.05 + (Math.random() < (glitching ? 0.5 : 0.01) ? -0.6 : 0);
      this.screenLight.intensity = 1.3 + flicker;
      screen.isVisible = !glitching || Math.random() > 0.3;
    });
  }

  /** Faz a tela 3D e a luz dela piscarem por alguns instantes. */
  glitch(ms = 900): void {
    this.glitchUntil = performance.now() + ms;
  }

  /** Tela de alerta, exibida depois que o XEREX se recusa a ser encerrado. */
  drawAlertScreen(): void {
    const ctx = this.screenTexture.getContext() as CanvasRenderingContext2D;
    const { width: w, height: h } = this.screenTexture.getSize();
    ctx.fillStyle = '#12040a';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(255,60,90,0.05)';
    for (let y = 0; y < h; y += 4) ctx.fillRect(0, y, w, 1);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ff4d6d';
    ctx.font = 'bold 96px monospace';
    ctx.fillText('XEREX', w / 2, h / 2 - 30);
    ctx.font = 'bold 44px monospace';
    ctx.fillText('28.0 GB', w / 2, h / 2 + 40);
    ctx.font = '26px monospace';
    ctx.fillStyle = '#ff9aac';
    ctx.fillText('não foi possível finalizar o processo — acesso negado', w / 2, h - 50);
    this.screenTexture.update();
  }

  /** Tela de espera (sessão bloqueada). */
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
    ctx.fillText('memória em uso: 30.1 GB / 32 GB', w / 2, h - 40);
    this.screenTexture.update();
  }
}
