import { Scene } from '@babylonjs/core/scene';
import type { Engine } from '@babylonjs/core/Engines/engine';
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight';
import { DirectionalLight } from '@babylonjs/core/Lights/directionalLight';
import { PointLight } from '@babylonjs/core/Lights/pointLight';
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera';
import { Camera } from '@babylonjs/core/Cameras/camera';
import { GlowLayer } from '@babylonjs/core/Layers/glowLayer';
import { ImageProcessingConfiguration } from '@babylonjs/core/Materials/imageProcessingConfiguration';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import type { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { box, emissiveMat, makeMat } from '../world/build';
import { IS_TOUCH } from '../ui/touch/device';

/** Limites da luta no eixo x. */
export const ARENA_HALF_WIDTH = 11;

/** Distância da câmera ao plano da luta. */
const CAM_DIST = 13;
const CAM_FOV = 0.78;
/** Meia largura mínima da luta na tela (celular em pé: a câmera abre na horizontal). */
const MIN_HALF_VIEW = 7;

/** Plataforma de uma via (dá para subir por baixo e pousar por cima). */
export interface Platform {
  x: number;
  y: number;
  w: number;
}

/**
 * Arena digital: o "lado de dentro" da transferência. Piso de grade neon,
 * plataformas flutuantes, colunas de dados e o núcleo de tokens ao fundo.
 * Câmera lateral fixa que acompanha a luta de leve.
 */
export class ArenaScene {
  readonly scene: Scene;
  readonly camera: FreeCamera;
  readonly glow: GlowLayer;
  readonly platforms: Platform[] = [
    { x: -6, y: 2.4, w: 4 },
    { x: 6, y: 2.4, w: 4 },
  ];
  /** Núcleo de tokens (alvo final no Marco 7). */
  readonly core: TransformNode;
  private coreLight: PointLight;
  private floorGrid: Mesh;
  private gridMat!: StandardMaterial;
  private shakeTime = 0;
  private shakePower = 0;
  private camX = 0;
  /** Tela estreita (celular em pé): a câmera segura a largura em vez da altura. */
  private narrow = false;
  private time = 0;
  private columns: { mesh: Mesh; tex: Texture; speed: number }[] = [];
  /** Distorção temporária do piso (glitch do Sherex). */
  glitchUntil = 0;

  constructor(engine: Engine) {
    const scene = (this.scene = new Scene(engine));
    scene.clearColor = new Color4(0.02, 0.01, 0.06, 1);
    scene.ambientColor = new Color3(0.1, 0.08, 0.2);
    scene.fogMode = Scene.FOGMODE_EXP2;
    scene.fogDensity = 0.018;
    scene.fogColor = new Color3(0.04, 0.02, 0.1);

    const hemi = new HemisphericLight('arena_hemi', new Vector3(0, 1, -0.3), scene);
    hemi.diffuse = new Color3(0.55, 0.6, 0.95);
    hemi.groundColor = new Color3(0.12, 0.05, 0.2);
    hemi.specular = Color3.Black();
    hemi.intensity = 0.85;
    const key = new DirectionalLight('arena_key', new Vector3(0.4, -0.8, 0.6), scene);
    key.diffuse = new Color3(0.85, 0.9, 1);
    key.intensity = 1.1;
    // Luz de contorno roxa vinda de trás (destaca as silhuetas)
    const rim = new DirectionalLight('arena_rim', new Vector3(-0.3, -0.2, -1), scene);
    rim.diffuse = new Color3(0.7, 0.45, 1);
    rim.intensity = 0.8;

    this.glow = new GlowLayer('arena_glow', scene, { mainTextureSamples: 2 });
    this.glow.intensity = 0.85;

    const ip = scene.imageProcessingConfiguration;
    ip.toneMappingEnabled = true;
    ip.toneMappingType = ImageProcessingConfiguration.TONEMAPPING_ACES;
    ip.exposure = 1.3;
    ip.contrast = 1.2;
    ip.vignetteEnabled = true;
    ip.vignetteWeight = 2;
    ip.vignetteColor = new Color4(0.02, 0, 0.06, 0);

    // Câmera lateral, levemente de cima
    this.camera = new FreeCamera('arena_cam', new Vector3(0, 3.8, -13), scene);
    this.camera.setTarget(new Vector3(0, 2.3, 0));
    this.camera.fov = CAM_FOV;
    this.camera.inputs.clear();

    this.floorGrid = this.buildFloor();
    this.buildPlatforms();
    this.buildBarriers();
    this.buildColumns();
    this.core = this.buildCore();
    this.coreLight = new PointLight('core_light', new Vector3(0, 6.2, 14), scene);
    this.coreLight.diffuse = new Color3(1, 0.8, 0.3);
    this.coreLight.intensity = 0.9;
    this.coreLight.range = 30;

    scene.onBeforeRenderObservable.add(() => this.tick(engine.getDeltaTime() / 1000));
  }

  /** Câmera treme (golpes fortes, investidas). */
  shake(power = 0.15, time = 0.2): void {
    this.shakePower = Math.max(this.shakePower, power);
    this.shakeTime = Math.max(this.shakeTime, time);
  }

  /**
   * A câmera acompanha o centro da luta, sem sair dos limites.
   * Em tela estreita ela segue mais o jogador (`focus`), que não pode sair de quadro.
   */
  follow(x: number, focus = x): void {
    if (this.narrow) {
      const lim = ARENA_HALF_WIDTH + 1 - MIN_HALF_VIEW;
      this.camX = Math.max(-lim, Math.min(lim, focus * 0.7 + x * 0.3));
    } else this.camX = Math.max(-3.2, Math.min(3.2, x * 0.4));
  }

  /**
   * Enquadra a luta pela proporção da tela. No PC e no celular deitado nada muda
   * (campo de visão vertical fixo); em pé, a largura visível fica fixa para os
   * lutadores não saírem da tela.
   */
  private fitView(): void {
    const engine = this.scene.getEngine();
    const aspect = engine.getRenderWidth() / Math.max(1, engine.getRenderHeight());
    const halfWidth = Math.tan(CAM_FOV / 2) * aspect * CAM_DIST;
    const cam = this.camera;
    this.narrow = halfWidth < MIN_HALF_VIEW;
    if (this.narrow) {
      cam.fovMode = Camera.FOVMODE_HORIZONTAL_FIXED;
      cam.fov = 2 * Math.atan(MIN_HALF_VIEW / CAM_DIST);
    } else {
      cam.fovMode = Camera.FOVMODE_VERTICAL_FIXED;
      cam.fov = CAM_FOV;
    }
  }

  private tick(dt: number): void {
    this.time += dt;
    this.fitView();
    const cam = this.camera;
    const target = new Vector3(cam.position.x + (this.camX - cam.position.x) * Math.min(1, dt * 4), 3.8, -CAM_DIST);
    let sx = 0, sy = 0;
    if (this.shakeTime > 0) {
      this.shakeTime -= dt;
      sx = (Math.random() * 2 - 1) * this.shakePower;
      sy = (Math.random() * 2 - 1) * this.shakePower;
      if (this.shakeTime <= 0) this.shakePower = 0;
    }
    cam.position.set(target.x + sx, target.y + sy, target.z);
    // Celular deitado: mira um pouco mais baixo, o chão sobe e os lutadores ficam acima dos botões
    const lookY = IS_TOUCH && !this.narrow ? 1.4 : 2.0;
    cam.setTarget(new Vector3(target.x * 0.85 + sx, lookY + sy, 0));

    // Núcleo gira e pulsa
    this.core.rotation.y += dt * 0.35;
    this.core.getChildren().forEach((c, i) => {
      if (i > 0) (c as TransformNode).rotation.z += dt * (0.4 + i * 0.25) * (i % 2 ? 1 : -1);
    });
    this.coreLight.intensity = 0.8 + Math.sin(this.time * 2.4) * 0.2;

    // Colunas de dados rolando
    if (this.columns[0]) this.columns[0].tex.vOffset -= dt * this.columns[0].speed;

    // Piso: grade pulsando; no glitch, desloca as linhas
    const glitching = performance.now() < this.glitchUntil;
    this.floorGrid.position.x = glitching ? (Math.random() - 0.5) * 0.8 : 0;
    if (glitching) this.gridMat.emissiveColor.set(1, 0.3, 0.45);
    else this.gridMat.emissiveColor.set(0.2, 0.55, 0.8);
  }

  /** Textura de grade neon (desenhada de novo para cada uso). */
  private gridTexture(name: string, u: number, v: number): DynamicTexture {
    const tex = new DynamicTexture(name, { width: 256, height: 256 }, this.scene, true);
    const ctx = tex.getContext() as CanvasRenderingContext2D;
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = 'rgba(195,140,255,0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(128, 0); ctx.lineTo(128, 256); ctx.moveTo(0, 128); ctx.lineTo(256, 128); ctx.stroke();
    ctx.strokeStyle = 'rgba(90,216,255,1)';
    ctx.lineWidth = 6;
    ctx.strokeRect(0, 0, 256, 256);
    tex.update();
    tex.uScale = u;
    tex.vScale = v;
    return tex;
  }

  private buildFloor(): Mesh {
    const s = this.scene;

    // Palco da luta: tampo escuro e levemente brilhante + grade de linhas reais
    const W = ARENA_HALF_WIDTH * 2 + 2;
    const stageMat = makeMat(s, 'stage', new Color3(0.035, 0.03, 0.09), { specular: 0.5, specularPower: 24 });
    const stage = MeshBuilder.CreateBox('stage', { width: W, height: 0.1, depth: 6 }, s);
    stage.position.set(0, -0.05, 0.6);
    stage.material = stageMat;
    const fascia = makeMat(s, 'stage_fascia', new Color3(0.02, 0.015, 0.05), { specular: 0.2 });
    box(s, 'stage_front', [W, 0.5, 0.06], [0, -0.35, -2.37], fascia);
    const gridMat = emissiveMat(s, 'stage_grid', new Color3(0.2, 0.55, 0.8));
    const lines: Mesh[] = [];
    for (let x = -ARENA_HALF_WIDTH; x <= ARENA_HALF_WIDTH + 0.01; x += 2) {
      lines.push(box(s, `grid_x_${x}`, [0.035, 0.012, 6], [x, 0.006, 0.6], gridMat));
    }
    for (let z = -2.4 + 1.5; z < 3.6; z += 1.5) {
      lines.push(box(s, `grid_z_${z}`, [W, 0.012, 0.035], [0, 0.006, z], gridMat));
    }
    const grid = Mesh.MergeMeshes(lines, true)!;
    grid.name = 'stage_grid';
    grid.material = gridMat;
    this.gridMat = gridMat;

    // Bordas neon
    const edge = emissiveMat(s, 'stage_edge', new Color3(0.35, 0.85, 1));
    box(s, 'stage_edge_f', [ARENA_HALF_WIDTH * 2 + 2, 0.06, 0.06], [0, 0.01, -2.4], edge);
    box(s, 'stage_edge_b', [ARENA_HALF_WIDTH * 2 + 2, 0.06, 0.06], [0, 0.01, 3.6], edge);
    const under = emissiveMat(s, 'stage_under', new Color3(0.6, 0.3, 1));
    box(s, 'stage_under', [ARENA_HALF_WIDTH * 2 + 2, 0.04, 0.04], [0, -0.6, -2.4], under);
    // Base do palco: um bloco escuro que desce até sumir na névoa
    const baseMat = makeMat(s, 'stage_base', new Color3(0.02, 0.015, 0.05), { specular: 0 });
    box(s, 'stage_base', [ARENA_HALF_WIDTH * 2 + 1.6, 9, 5.6], [0, -5.1, 0.7], baseMat);
    for (let i = 1; i <= 4; i++) {
      const line = emissiveMat(s, `stage_line_${i}`, new Color3(0.35, 0.2, 0.7).scale(1 / i));
      box(s, `stage_line_${i}`, [ARENA_HALF_WIDTH * 2 + 1.62, 0.03, 0.03], [0, -0.6 - i * 1.1, -2.11], line);
    }

    // Grade infinita lá embaixo (profundidade)
    const deepMat = makeMat(s, 'deep', Color3.Black(), { specular: 0 });
    const deepTex = this.gridTexture('deep_grid', 32, 16);
    deepTex.level = 0.35;
    deepMat.emissiveTexture = deepTex;
    deepMat.emissiveColor = Color3.Black();
    deepMat.disableLighting = true;
    const deep = MeshBuilder.CreateGround('deep', { width: 160, height: 70 }, s);
    deep.position.set(0, -7, 40);
    deep.material = deepMat;
    this.glow.addExcludedMesh(deep);
    return grid;
  }

  private buildPlatforms(): void {
    const s = this.scene;
    const mat = makeMat(s, 'plat', new Color3(0.08, 0.06, 0.18), { specular: 0.3, emissive: new Color3(0.05, 0.04, 0.12) });
    const glowMat = emissiveMat(s, 'plat_edge', new Color3(0.76, 0.55, 1));
    for (const [i, p] of this.platforms.entries()) {
      box(s, `plat_${i}`, [p.w, 0.22, 1.6], [p.x, p.y - 0.11, 0.2], mat);
      box(s, `plat_edge_${i}`, [p.w, 0.05, 0.05], [p.x, p.y, -0.6], glowMat);
      box(s, `plat_under_${i}`, [p.w * 0.6, 0.03, 0.03], [p.x, p.y - 0.24, -0.6], glowMat);
    }
  }

  /** Paredes de energia nos limites. */
  private buildBarriers(): void {
    const s = this.scene;
    const mat = emissiveMat(s, 'barrier', new Color3(0.35, 0.85, 1));
    mat.alpha = 0.07;
    for (const side of [-1, 1]) {
      const b = MeshBuilder.CreatePlane(`barrier_${side}`, { width: 6, height: 9 }, s);
      b.position.set(side * (ARENA_HALF_WIDTH + 0.6), 4.5, 0.6);
      b.rotation.y = Math.PI / 2;
      b.material = mat;
      box(s, `barrier_post_${side}`, [0.08, 9, 0.08], [side * (ARENA_HALF_WIDTH + 0.6), 4.5, -2.4], emissiveMat(s, `post_${side}`, new Color3(0.35, 0.85, 1)));
    }
  }

  /** Colunas de dados (binário rolando) ao fundo. */
  private buildColumns(): void {
    const s = this.scene;
    const tex = new DynamicTexture('binary', { width: 64, height: 512 }, s, true);
    const ctx = tex.getContext() as CanvasRenderingContext2D;
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, 64, 512);
    ctx.font = 'bold 14px monospace';
    for (let y = 14; y < 512; y += 16) {
      for (let x = 4; x < 64; x += 12) {
        ctx.fillStyle = Math.random() < 0.15 ? '#ffd34d' : `rgba(90,216,255,${0.3 + Math.random() * 0.7})`;
        ctx.fillText(Math.random() < 0.5 ? '0' : '1', x, y);
      }
    }
    tex.update();
    tex.wrapU = tex.wrapV = Texture.WRAP_ADDRESSMODE;
    tex.vScale = 2;
    for (let i = 0; i < 14; i++) {
      const x = -26 + i * 4 + (Math.random() - 0.5) * 2;
      if (Math.abs(x) < 5) continue; // espaço para o núcleo
      const h = 10 + Math.random() * 12;
      const m = makeMat(s, `col_${i}`, Color3.Black(), { specular: 0 });
      m.emissiveTexture = tex;
      m.disableLighting = true;
      m.alpha = 0.85;
      const col = MeshBuilder.CreatePlane(`col_${i}`, { width: 1.1, height: h }, s);
      col.position.set(x, h / 2 - 4, 12 + Math.random() * 10);
      col.material = m;
      this.columns.push({ mesh: col, tex, speed: 0.25 });
    }
  }

  /** Núcleo de tokens: o coração do esquema (destruído no Marco 7). */
  private buildCore(): TransformNode {
    const s = this.scene;
    const core = new TransformNode('token_core', s);
    core.position.set(0, 6.2, 16);
    const heart = MeshBuilder.CreateIcoSphere('core_heart', { radius: 2.2, subdivisions: 1 }, s);
    const heartMat = makeMat(s, 'core_heart', new Color3(0.2, 0.12, 0.02), { emissive: new Color3(1, 0.7, 0.2), specular: 0.6 });
    heart.material = heartMat;
    heart.parent = core;
    const wire = MeshBuilder.CreateIcoSphere('core_wire', { radius: 2.7, subdivisions: 1 }, s);
    const wireMat = emissiveMat(s, 'core_wire', new Color3(1, 0.85, 0.35));
    wireMat.wireframe = true;
    wire.material = wireMat;
    wire.parent = core;
    // Anéis de tokens
    const ringMat = emissiveMat(s, 'core_ring', new Color3(0.35, 0.85, 1));
    const coinMat = makeMat(s, 'coin', new Color3(0.5, 0.35, 0.05), { emissive: new Color3(1, 0.75, 0.2), specular: 0.8 });
    for (let r = 0; r < 3; r++) {
      const ring = new TransformNode(`core_ring_${r}`, s);
      ring.parent = core;
      ring.rotation.x = Math.PI / 2 + (r - 1) * 0.5;
      ring.rotation.y = r * 0.9;
      const torus = MeshBuilder.CreateTorus(`core_torus_${r}`, { diameter: 6.4 + r * 1.4, thickness: 0.05, tessellation: 48 }, s);
      torus.material = ringMat;
      torus.parent = ring;
      const coins = 6 + r * 2;
      for (let c = 0; c < coins; c++) {
        const a = (c / coins) * Math.PI * 2;
        const rad = (6.4 + r * 1.4) / 2;
        const coin = MeshBuilder.CreateCylinder(`coin_${r}_${c}`, { diameter: 0.42, height: 0.07, tessellation: 12 }, s);
        coin.material = coinMat;
        coin.parent = ring;
        coin.position.set(Math.cos(a) * rad, 0, Math.sin(a) * rad);
      }
    }
    return core;
  }
}
