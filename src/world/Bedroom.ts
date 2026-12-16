import type { Scene } from '@babylonjs/core/scene';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { PointLight } from '@babylonjs/core/Lights/pointLight';
import { SpotLight } from '@babylonjs/core/Lights/spotLight';
import { PALETTE } from '../engine/Scene';
import { floorPlanks, nightSky, rugPattern } from './Textures';
import { MAX_LIGHTS } from './build';

/** Dimensões do quarto (metros). Origem no centro do piso. */
export const ROOM = { width: 6, depth: 5, height: 2.8 };

/** Posição da mesa do computador (encostada na parede do fundo, z+). */
export const DESK_POSITION = new Vector3(0.6, 0, ROOM.depth / 2 - 0.45);

/** Ponto de surgimento do jogador e para onde ele olha. */
export const SPAWN = { position: new Vector3(-1.4, 1.65, -1.4), lookAt: new Vector3(0.6, 1.0, 2.0) };

type BoxOpts = { w: number; h: number; d: number; x: number; y: number; z: number; mat: StandardMaterial; parent?: TransformNode; collide?: boolean; rotY?: number };

/**
 * Quarto low-poly procedural: piso, paredes, teto, cama, mesa, cadeira,
 * estante, janela com luar e iluminação cinematográfica.
 * O computador fica em `computer/Computer.ts` e é posicionado sobre a mesa.
 */
export class Bedroom {
  readonly root: TransformNode;
  private mats: Record<string, StandardMaterial> = {};

  private scene: Scene;

  constructor(scene: Scene) {
    this.scene = scene;
    this.root = new TransformNode('bedroom', scene);
    this.createMaterials();
    this.buildShell();
    this.buildFurniture();
    this.buildLights();
  }

  // ---------- Materiais ----------

  private mat(name: string, diffuse: Color3, opts: { emissive?: Color3; specular?: number } = {}): StandardMaterial {
    const m = new StandardMaterial(`mat_${name}`, this.scene);
    m.diffuseColor = diffuse;
    m.specularColor = new Color3(1, 1, 1).scale(opts.specular ?? 0.04);
    m.maxSimultaneousLights = MAX_LIGHTS;
    if (opts.emissive) m.emissiveColor = opts.emissive;
    this.mats[name] = m;
    return m;
  }

  private createMaterials(): void {
    const floor = this.mat('floor', new Color3(1, 1, 1), { specular: 0.12 });
    const planks = floorPlanks(this.scene);
    planks.uScale = 2.4;
    planks.vScale = 2;
    floor.diffuseTexture = planks;
    this.mat('wall', new Color3(0.32, 0.36, 0.48));
    this.mat('ceiling', new Color3(0.15, 0.16, 0.2));
    this.mat('trim', new Color3(0.1, 0.11, 0.15));
    this.mat('wood', new Color3(0.28, 0.2, 0.15), { specular: 0.08 });
    this.mat('darkwood', new Color3(0.16, 0.12, 0.1));
    this.mat('metal', new Color3(0.12, 0.13, 0.16), { specular: 0.3 });
    this.mat('fabric', new Color3(0.14, 0.18, 0.32));
    this.mat('sheet', new Color3(0.5, 0.55, 0.65));
    const rug = this.mat('rug', new Color3(1, 1, 1), { specular: 0 });
    rug.diffuseTexture = rugPattern(this.scene);
    this.mat('book1', new Color3(0.5, 0.12, 0.15));
    this.mat('book2', new Color3(0.12, 0.35, 0.4));
    this.mat('book3', new Color3(0.55, 0.45, 0.2));
    this.mat('window', new Color3(0, 0, 0), { emissive: new Color3(0.12, 0.2, 0.45) });
    this.mat('neon', new Color3(0, 0, 0), { emissive: PALETTE.cyan.scale(0.6) });
    this.mat('lamp', new Color3(0, 0, 0), { emissive: PALETTE.warm.scale(0.9) });
  }

  private box(name: string, o: BoxOpts): Mesh {
    const m = MeshBuilder.CreateBox(name, { width: o.w, height: o.h, depth: o.d }, this.scene);
    m.position.set(o.x, o.y, o.z);
    if (o.rotY) m.rotation.y = o.rotY;
    m.material = o.mat;
    m.parent = o.parent ?? this.root;
    m.checkCollisions = o.collide ?? false;
    m.receiveShadows = true;
    return m;
  }

  // ---------- Estrutura ----------

  private buildShell(): void {
    const { width: W, depth: D, height: H } = ROOM;
    const t = 0.2; // espessura das paredes

    this.box('floor', { w: W, h: t, d: D, x: 0, y: -t / 2, z: 0, mat: this.mats.floor, collide: true });
    this.box('ceiling', { w: W, h: t, d: D, x: 0, y: H + t / 2, z: 0, mat: this.mats.ceiling });

    // Paredes (todas colidem)
    this.box('wall_back', { w: W, h: H, d: t, x: 0, y: H / 2, z: D / 2 + t / 2, mat: this.mats.wall, collide: true });
    this.box('wall_front', { w: W, h: H, d: t, x: 0, y: H / 2, z: -D / 2 - t / 2, mat: this.mats.wall, collide: true });
    this.box('wall_right', { w: t, h: H, d: D, x: W / 2 + t / 2, y: H / 2, z: 0, mat: this.mats.wall, collide: true });

    // Parede esquerda com abertura de janela (4 peças em volta do vão)
    const wx = -W / 2 - t / 2;
    const win = { z: -0.4, y: 1.55, w: 1.4, h: 1.0 };
    const zMin = -D / 2, zMax = D / 2;
    const leftLen = win.z - win.w / 2 - zMin;
    const rightLen = zMax - (win.z + win.w / 2);
    this.box('wall_left_a', { w: t, h: H, d: leftLen, x: wx, y: H / 2, z: zMin + leftLen / 2, mat: this.mats.wall, collide: true });
    this.box('wall_left_b', { w: t, h: H, d: rightLen, x: wx, y: H / 2, z: zMax - rightLen / 2, mat: this.mats.wall, collide: true });
    const below = win.y - win.h / 2;
    const above = H - (win.y + win.h / 2);
    this.box('wall_left_low', { w: t, h: below, d: win.w, x: wx, y: below / 2, z: win.z, mat: this.mats.wall, collide: true });
    this.box('wall_left_high', { w: t, h: above, d: win.w, x: wx, y: H - above / 2, z: win.z, mat: this.mats.wall });

    // "Céu" atrás da janela + caixilho
    const skyMat = this.mats.window;
    skyMat.emissiveColor = new Color3(0.42, 0.46, 0.55);
    skyMat.emissiveTexture = nightSky(this.scene);
    skyMat.disableLighting = true;
    const sky = MeshBuilder.CreatePlane('window_sky', { width: win.w + 0.2, height: win.h + 0.2 }, this.scene);
    sky.material = skyMat;
    sky.parent = this.root;
    sky.position.set(wx - 0.09, win.y, win.z);
    sky.rotation.y = -Math.PI / 2;
    this.box('window_bar_v', { w: 0.04, h: win.h, d: 0.04, x: wx + 0.05, y: win.y, z: win.z, mat: this.mats.trim });
    this.box('window_bar_h', { w: 0.04, h: 0.04, d: win.w, x: wx + 0.05, y: win.y, z: win.z, mat: this.mats.trim });
    this.box('window_sill', { w: 0.25, h: 0.05, d: win.w + 0.1, x: wx + 0.12, y: below, z: win.z, mat: this.mats.trim });

    // Rodapé
    this.box('baseboard_back', { w: W, h: 0.08, d: 0.03, x: 0, y: 0.04, z: D / 2 - 0.015, mat: this.mats.trim });
    this.box('baseboard_right', { w: 0.03, h: 0.08, d: D, x: W / 2 - 0.015, y: 0.04, z: 0, mat: this.mats.trim });

    // Fita de LED ciano no teto (parede do fundo) — assinatura visual
    this.box('led_strip', { w: W - 0.4, h: 0.03, d: 0.03, x: 0, y: H - 0.05, z: D / 2 - 0.03, mat: this.mats.neon });

    // Tapete
    this.box('rug', { w: 2.2, h: 0.01, d: 1.6, x: -0.3, y: 0.005, z: -0.3, mat: this.mats.rug });
  }

  // ---------- Móveis ----------

  private buildFurniture(): void {
    this.buildDesk();
    this.buildChair();
    this.buildBed();
    this.buildShelf();
    this.buildNightstand();
  }

  private buildDesk(): void {
    const g = new TransformNode('desk', this.scene);
    g.parent = this.root;
    g.position.copyFrom(DESK_POSITION);
    const w = 1.6, d = 0.75, h = 0.76, top = 0.04;
    this.box('desk_top', { w, h: top, d, x: 0, y: h - top / 2, z: 0, mat: this.mats.wood, parent: g, collide: true });
    for (const sx of [-1, 1]) {
      // Laterais sólidas (colidem — o jogador não passa por baixo da mesa)
      this.box(`desk_side_${sx}`, { w: 0.04, h: h - top, d: d - 0.04, x: sx * (w / 2 - 0.03), y: (h - top) / 2, z: 0, mat: this.mats.darkwood, parent: g, collide: true });
    }
    this.box('desk_back', { w: w - 0.08, h: 0.4, d: 0.02, x: 0, y: h - 0.24, z: d / 2 - 0.03, mat: this.mats.darkwood, parent: g });
    // Gaveteiro
    this.box('desk_drawers', { w: 0.4, h: 0.5, d: d - 0.1, x: w / 2 - 0.27, y: 0.25, z: 0, mat: this.mats.darkwood, parent: g });
  }

  private buildChair(): void {
    const g = new TransformNode('chair', this.scene);
    g.parent = this.root;
    g.position.set(DESK_POSITION.x - 0.15, 0, DESK_POSITION.z - 0.85);
    g.rotation.y = 0.35;
    this.box('chair_seat', { w: 0.5, h: 0.08, d: 0.5, x: 0, y: 0.48, z: 0, mat: this.mats.fabric, parent: g });
    this.box('chair_back', { w: 0.48, h: 0.6, d: 0.07, x: 0, y: 0.85, z: -0.24, mat: this.mats.fabric, parent: g });
    this.box('chair_post', { w: 0.06, h: 0.42, d: 0.06, x: 0, y: 0.23, z: 0, mat: this.mats.metal, parent: g });
    this.box('chair_base_a', { w: 0.6, h: 0.04, d: 0.06, x: 0, y: 0.03, z: 0, mat: this.mats.metal, parent: g });
    this.box('chair_base_b', { w: 0.06, h: 0.04, d: 0.6, x: 0, y: 0.03, z: 0, mat: this.mats.metal, parent: g });
    // Volume de colisão simples para a cadeira inteira
    const col = this.box('chair_collider', { w: 0.55, h: 1.1, d: 0.55, x: 0, y: 0.55, z: 0, mat: this.mats.metal, parent: g, collide: true });
    col.isVisible = false;
  }

  private buildBed(): void {
    const g = new TransformNode('bed', this.scene);
    g.parent = this.root;
    g.position.set(ROOM.width / 2 - 1.05, 0, -ROOM.depth / 2 + 1.15);
    this.box('bed_frame', { w: 1.9, h: 0.32, d: 2.1, x: 0, y: 0.16, z: 0, mat: this.mats.darkwood, parent: g, collide: true });
    this.box('bed_mattress', { w: 1.8, h: 0.2, d: 2.0, x: 0, y: 0.42, z: 0, mat: this.mats.sheet, parent: g, collide: true });
    this.box('bed_blanket', { w: 1.84, h: 0.08, d: 1.3, x: 0, y: 0.54, z: 0.3, mat: this.mats.fabric, parent: g });
    this.box('bed_pillow', { w: 0.7, h: 0.12, d: 0.4, x: -0.35, y: 0.58, z: -0.72, mat: this.mats.sheet, parent: g });
    this.box('bed_pillow2', { w: 0.7, h: 0.12, d: 0.4, x: 0.42, y: 0.58, z: -0.72, mat: this.mats.sheet, parent: g });
    this.box('bed_head', { w: 1.9, h: 0.9, d: 0.08, x: 0, y: 0.45, z: -1.05, mat: this.mats.darkwood, parent: g, collide: true });
  }

  private buildShelf(): void {
    const g = new TransformNode('shelf', this.scene);
    g.parent = this.root;
    g.position.set(-ROOM.width / 2 + 0.22, 0, ROOM.depth / 2 - 0.75);
    g.rotation.y = Math.PI / 2;
    const w = 1.0, h = 1.8, d = 0.35;
    this.box('shelf_body', { w, h, d, x: 0, y: h / 2, z: 0, mat: this.mats.darkwood, parent: g, collide: true });
    const bookMats = [this.mats.book1, this.mats.book2, this.mats.book3];
    for (let row = 0; row < 3; row++) {
      let x = -w / 2 + 0.08;
      let i = 0;
      while (x < w / 2 - 0.12) {
        const bw = 0.04 + ((row * 7 + i * 13) % 5) * 0.01;
        const bh = 0.2 + ((row * 3 + i * 5) % 4) * 0.025;
        this.box(`book_${row}_${i}`, { w: bw, h: bh, d: 0.22, x: x + bw / 2, y: 0.35 + row * 0.5 + bh / 2, z: -d / 2 - 0.02, mat: bookMats[(row + i) % 3], parent: g });
        x += bw + 0.008;
        i++;
      }
    }
  }

  private buildNightstand(): void {
    const g = new TransformNode('nightstand', this.scene);
    g.parent = this.root;
    g.position.set(ROOM.width / 2 - 0.3, 0, -0.35);
    this.box('ns_body', { w: 0.45, h: 0.5, d: 0.4, x: 0, y: 0.25, z: 0, mat: this.mats.wood, parent: g, collide: true });
    this.box('ns_lamp_base', { w: 0.1, h: 0.25, d: 0.1, x: 0, y: 0.62, z: 0, mat: this.mats.metal, parent: g });
    const shade = MeshBuilder.CreateCylinder('ns_lamp_shade', { diameterTop: 0.14, diameterBottom: 0.24, height: 0.18, tessellation: 8 }, this.scene);
    shade.material = this.mats.lamp;
    shade.parent = g;
    shade.position.y = 0.82;
  }

  // ---------- Luzes ----------

  private buildLights(): void {
    // Luar entrando pela janela
    const moon = new SpotLight('moonlight', new Vector3(-ROOM.width / 2 - 0.5, 2.3, -0.4), new Vector3(1, -0.55, 0.15), Math.PI / 2.4, 4, this.scene);
    moon.diffuse = PALETTE.moon;
    moon.specular = PALETTE.moon.scale(0.3);
    moon.intensity = 2.4;
    moon.range = 9;

    // Brilho ciano da fita de LED
    const led = new PointLight('led_glow', new Vector3(0, ROOM.height - 0.2, ROOM.depth / 2 - 0.3), this.scene);
    led.diffuse = PALETTE.cyan;
    led.specular = Color3.Black();
    led.intensity = 0.6;
    led.range = 5;

    // Abajur quente e fraco (contraste com o azul)
    const lamp = new PointLight('lamp_light', new Vector3(ROOM.width / 2 - 0.3, 0.95, -0.35), this.scene);
    lamp.diffuse = PALETTE.warm;
    lamp.specular = Color3.Black();
    lamp.intensity = 0.6;
    lamp.range = 2.5;

    // Luz quente do corredor, entrando por baixo da porta
    const hall = new PointLight('hall_light', new Vector3(-0.4, 0.5, -ROOM.depth / 2 + 0.35), this.scene);
    hall.diffuse = PALETTE.warm;
    hall.specular = Color3.Black();
    hall.intensity = 0.9;
    hall.range = 2.2;
  }
}
