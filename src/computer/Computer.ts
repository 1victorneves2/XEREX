import type { Scene } from '@babylonjs/core/scene';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { RgbController } from '../world/Rgb';
import { box, emissiveMat, makeMat } from '../world/build';
import { Keyboard } from './hardware/Keyboard';
import { buildMouse, buildMousepad } from './hardware/Mouse';
import { Tower } from './hardware/Tower';

import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { PointLight } from '@babylonjs/core/Lights/pointLight';
import { PALETTE } from '../engine/Scene';
import { IS_TOUCH } from '../ui/touch/device';

/** Posição x do monitor em relação ao centro da mesa (deixa espaço ao gabinete). */
const MONITOR_X = -0.12;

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
  /** Multiplicador da luz da tela (o portal faz o monitor brilhar forte). */
  private boost = 1;

  constructor(scene: Scene, rgb: RgbController, deskPosition: Vector3, deskHeight = 0.76) {
    this.root = new TransformNode('computer', scene);
    this.root.position.set(deskPosition.x, deskHeight, deskPosition.z);

    const plastic = makeMat(scene, 'mon_plastic', new Color3(0.045, 0.05, 0.06), { specular: 0.3, specularPower: 48 });
    const matte = makeMat(scene, 'mon_matte', new Color3(0.03, 0.033, 0.04), { specular: 0.08 });

    // ---------- Monitor (virado para -z, em direção ao quarto) ----------
    const mon = new TransformNode('monitor', scene);
    mon.parent = this.root;
    mon.position.set(MONITOR_X, 0, 0.12);
    const sw = 0.76, sh = 0.43, sy = 0.43;
    const housing = box(scene, 'mon_housing', [sw + 0.016, sh + 0.016, 0.022], [0, sy, 0.011], plastic, mon);
    const chin = box(scene, 'mon_chin', [sw + 0.016, 0.018, 0.024], [0, sy - sh / 2 - 0.016, 0.012], plastic, mon);
    box(scene, 'mon_back', [0.36, 0.24, 0.045], [0, sy - 0.02, 0.04], matte, mon);
    // Braço e pé em "V"
    const arm = box(scene, 'mon_arm', [0.055, 0.3, 0.022], [0, 0.17, 0.075], plastic, mon);
    arm.rotation.x = 0.12;
    const footL = box(scene, 'mon_foot_l', [0.04, 0.012, 0.24], [-0.06, 0.006, 0.0], plastic, mon);
    footL.rotation.y = -0.55;
    const footR = box(scene, 'mon_foot_r', [0.04, 0.012, 0.24], [0.06, 0.006, 0.0], plastic, mon);
    footR.rotation.y = 0.55;
    // LED de energia
    const powerLed = emissiveMat(scene, 'mon_power_led', PALETTE.cyan.scale(0.8));
    box(scene, 'mon_power', [0.008, 0.003, 0.002], [sw / 2 - 0.03, sy - sh / 2 - 0.016, -0.001], powerLed, mon);
    // Bias light RGB atrás do monitor (cria um halo na parede)
    const bias = emissiveMat(scene, 'mon_bias');
    rgb.add(bias, 0.15, 1.5);
    box(scene, 'mon_bias_top', [sw - 0.06, 0.006, 0.006], [0, sy + sh / 2 - 0.02, 0.026], bias, mon);
    box(scene, 'mon_bias_l', [0.006, sh - 0.06, 0.006], [-sw / 2 + 0.03, sy, 0.026], bias, mon);
    box(scene, 'mon_bias_r', [0.006, sh - 0.06, 0.006], [sw / 2 - 0.03, sy, 0.026], bias, mon);
    // Post-it na borda
    const note = new DynamicTexture('mon_note_tex', { width: 128, height: 128 }, scene, true);
    {
      const c = note.getContext() as CanvasRenderingContext2D;
      c.fillStyle = '#f5e27a';
      c.fillRect(0, 0, 128, 128);
      c.fillStyle = '#3a3320';
      c.font = 'bold 20px sans-serif';
      c.fillText('NÃO', 12, 40);
      c.fillText('esquecer:', 12, 64);
      c.fillText('backup!!', 12, 92);
      note.update();
    }
    const noteMat = makeMat(scene, 'mon_note', new Color3(1, 1, 1), { specular: 0 });
    noteMat.diffuseTexture = note;
    noteMat.emissiveColor = new Color3(0.12, 0.12, 0.1);
    const noteMesh = MeshBuilder.CreatePlane('mon_note', { size: 0.055 }, scene);
    noteMesh.material = noteMat;
    noteMesh.parent = mon;
    noteMesh.position.set(-sw / 2 - 0.004, sy - sh / 2 + 0.05, -0.003);
    noteMesh.rotation.z = 0.08;

    // Tela
    this.screenTexture = new DynamicTexture('pc_screen_tex', { width: 1024, height: 576 }, scene, true);
    const screenMat = new StandardMaterial('pc_screen', scene);
    screenMat.diffuseColor = Color3.Black();
    screenMat.specularColor = Color3.Black();
    screenMat.emissiveTexture = this.screenTexture;
    screenMat.disableLighting = true;
    const screen = MeshBuilder.CreatePlane('pc_screen', { width: sw, height: sh }, scene);
    screen.material = screenMat;
    screen.parent = mon;
    screen.position.set(0, sy, -0.0015);
    this.drawIdleScreen();
    this.screenCenter = this.root.position.add(mon.position).add(screen.position);
    this.viewPoint = this.screenCenter.add(new Vector3(0, 0.02, -0.62));

    // ---------- Periféricos e gabinete ----------
    const keyboard = new Keyboard(scene, this.root, rgb, [MONITOR_X - 0.02, 0, -0.2]);
    buildMousepad(scene, this.root, rgb, [-0.04, 0, -0.2], [0.82, 0.28]);
    const mouse = buildMouse(scene, this.root, rgb, [0.24, 0.003, -0.2]);
    const tower = new Tower(scene, this.root, rgb, [0.645, 0, 0.07]);

    this.interactMeshes.push(screen, housing, chin, arm, keyboard.body, mouse, ...tower.shellMeshes);

    // Luz ciano emitida pela tela
    this.screenLight = new PointLight('pc_screen_light', this.screenCenter.add(new Vector3(0, 0, -0.35)), scene);
    this.screenLight.diffuse = PALETTE.cyan;
    this.screenLight.specular = PALETTE.cyan.scale(0.3);
    this.screenLight.intensity = 1.3;
    this.screenLight.range = 4;

    // Leve cintilação da tela (vida/suspense)
    scene.onBeforeRenderObservable.add(() => {
      this.t += scene.getEngine().getDeltaTime() / 1000;
      const glitching = performance.now() < this.glitchUntil;
      const flicker = Math.sin(this.t * 2.1) * 0.05 + (Math.random() < (glitching ? 0.5 : 0.01) ? -0.6 : 0);
      this.screenLight.intensity = (1.3 + flicker) * this.boost;
      screen.isVisible = !glitching || Math.random() > 0.3;
    });
  }

  /** Faz a tela 3D e a luz dela piscarem por alguns instantes. */
  glitch(ms = 900): void {
    this.glitchUntil = performance.now() + ms;
  }

  /** Tela de alerta, exibida depois que o SHEREX se recusa a ser encerrado. */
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
    ctx.fillText('SHEREX', w / 2, h / 2 - 30);
    ctx.font = 'bold 44px monospace';
    ctx.fillText('28.0 GB', w / 2, h / 2 + 40);
    ctx.font = '26px monospace';
    ctx.fillStyle = '#ff9aac';
    ctx.fillText('não foi possível finalizar o processo — acesso negado', w / 2, h - 50);
    this.screenTexture.update();
  }

  /** Tela do colapso: memória cheia e transferência para o Gringo. */
  drawCollapseScreen(): void {
    const ctx = this.screenTexture.getContext() as CanvasRenderingContext2D;
    const { width: w, height: h } = this.screenTexture.getSize();
    ctx.fillStyle = '#0d0208';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 40; i++) {
      ctx.fillStyle = `rgba(${Math.random() < 0.5 ? '255,77,109' : '255,211,77'},${0.08 + Math.random() * 0.2})`;
      ctx.fillRect(0, Math.random() * h, w, 2 + Math.random() * 14);
    }
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd34d';
    ctx.font = 'bold 72px monospace';
    ctx.fillText('GRINGO_TOKEN', w / 2, h / 2 - 20);
    ctx.fillStyle = '#ff4d6d';
    ctx.font = 'bold 40px monospace';
    ctx.fillText('32.0 / 32 GB — SISTEMA EM COLAPSO', w / 2, h / 2 + 50);
    this.screenTexture.update();
  }

  /** Tela do portal: vórtice ciano/roxo e luz intensa no quarto. */
  drawPortalScreen(): void {
    const ctx = this.screenTexture.getContext() as CanvasRenderingContext2D;
    const { width: w, height: h } = this.screenTexture.getSize();
    const g = ctx.createRadialGradient(w / 2, h / 2, 10, w / 2, h / 2, w * 0.6);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.2, '#bff4ff');
    g.addColorStop(0.45, '#5ad8ff');
    g.addColorStop(0.75, '#7a3cff');
    g.addColorStop(1, '#0a0420');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    this.screenTexture.update();
    this.boost = 3.2;
  }

  /** Tela do final: memória recuperada (Justiça) ou tomada pelo Gringo (Traição). */
  drawEndingScreen(kind: 'justica' | 'traicao'): void {
    const ctx = this.screenTexture.getContext() as CanvasRenderingContext2D;
    const { width: w, height: h } = this.screenTexture.getSize();
    const good = kind === 'justica';
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, good ? '#04203a' : '#2a1a02');
    grad.addColorStop(1, good ? '#020a16' : '#0d0204');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = good ? 'rgba(90,216,255,0.05)' : 'rgba(255,211,77,0.06)';
    for (let y = 0; y < h; y += 4) ctx.fillRect(0, y, w, 1);
    ctx.textAlign = 'center';
    // Barra de memória
    const bx = w * 0.18, bw = w * 0.64, by = h / 2 + 50, bh = 34;
    ctx.strokeStyle = good ? '#5ad8ff' : '#ffd34d';
    ctx.lineWidth = 3;
    ctx.strokeRect(bx, by, bw, bh);
    ctx.fillStyle = good ? '#46f08a' : '#ff4d6d';
    ctx.fillRect(bx + 4, by + 4, (bw - 8) * (good ? 4.2 / 32 : 1), bh - 8);
    ctx.fillStyle = good ? '#5ad8ff' : '#ffd34d';
    ctx.font = 'bold 76px monospace';
    ctx.fillText(good ? '28 GB RECUPERADOS' : 'GRINGO_TOKEN ∞', w / 2, h / 2 - 40);
    ctx.font = '30px monospace';
    ctx.fillStyle = good ? '#bfeaff' : '#ffb3c0';
    ctx.fillText(good ? 'memória em uso: 4.2 GB / 32 GB' : 'memória livre: 0 GB — transferência concluída', w / 2, h / 2 + 10);
    ctx.font = '24px monospace';
    ctx.fillStyle = good ? '#46f08a' : '#ff4d6d';
    ctx.fillText(good ? 'SHEREX: processo encerrado ✔' : 'SHEREX: 28.0 GB — acesso negado', w / 2, h - 50);
    this.screenTexture.update();
    this.boost = 1.6;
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
    ctx.fillText(IS_TOUCH ? 'sessão bloqueada — toque em Usar' : 'sessão bloqueada — pressione E', w / 2, h / 2 + 50);
    ctx.font = '22px monospace';
    ctx.fillStyle = '#3b6d8c';
    ctx.fillText('memória em uso: 30.1 GB / 32 GB', w / 2, h - 40);
    this.screenTexture.update();
  }
}
