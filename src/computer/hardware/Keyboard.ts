import type { Scene } from '@babylonjs/core/scene';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import type { RgbController } from '../../world/Rgb';
import { box, makeMat } from '../../world/build';

/** Tamanho de 1 tecla padrão ("1u"), em metros. */
const U = 0.019;
const GAP = 0.0028;

type Row = number[]; // larguras em "u"; negativos = espaço vazio

/** Layout TKL (sem teclado numérico), do fundo (F) para a frente (espaço). */
const MAIN: Row[] = [
  [1, -1, 1, 1, 1, 1, -0.5, 1, 1, 1, 1, -0.5, 1, 1, 1, 1],
  [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2],
  [1.5, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1.5],
  [1.75, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2.25],
  [2.25, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2.75],
  [1.25, 1.25, 1.25, 6.25, 1.25, 1.25, 1.25, 1.25],
];
/** Bloco de navegação + setas (3 colunas), linha a linha. */
const NAV: (number | null)[][] = [
  [1, 1, 1],
  [1, 1, 1],
  [1, 1, 1],
  [null, null, null],
  [null, 1, null],
  [1, 1, 1],
];
const ROW_GAP_AFTER_F = 0.25;
const NAV_OFFSET = 15.25;
const TOTAL_U = 18.25;

/**
 * Teclado mecânico com teclas individuais e retroiluminação RGB animada
 * (uma onda de cor que atravessa o teclado). As teclas viram uma malha só
 * para manter o desempenho.
 */
export class Keyboard {
  readonly root: TransformNode;
  readonly body: Mesh;
  private tex: DynamicTexture;
  private rgb: RgbController;
  private frame = 0;

  constructor(scene: Scene, parent: TransformNode, rgb: RgbController, position: [number, number, number]) {
    this.rgb = rgb;
    this.root = new TransformNode('keyboard', scene);
    this.root.parent = parent;
    this.root.position.set(...position);

    const width = TOTAL_U * U + 0.02;
    const depth = (6 + ROW_GAP_AFTER_F) * U + 0.02;

    // Base de alumínio escovado
    const caseMat = makeMat(scene, 'kb_case', new Color3(0.07, 0.075, 0.09), { specular: 0.35, specularPower: 48 });
    this.body = box(scene, 'kb_body', [width, 0.016, depth], [0, 0.008, 0], caseMat, this.root);

    // Placa retroiluminada (textura RGB dinâmica)
    this.tex = new DynamicTexture('kb_rgb_tex', { width: 256, height: 64 }, scene, false);
    const plateMat = makeMat(scene, 'kb_plate', Color3.Black(), { specular: 0 });
    plateMat.emissiveTexture = this.tex;
    plateMat.disableLighting = true;
    const plate = MeshBuilder.CreatePlane('kb_plate', { width: width - 0.012, height: depth - 0.012 }, scene);
    plate.material = plateMat;
    plate.parent = this.root;
    plate.rotation.x = Math.PI / 2;
    plate.position.y = 0.0165;

    // Teclas
    const capMat = makeMat(scene, 'kb_caps', new Color3(0.07, 0.075, 0.09), { specular: 0.25, specularPower: 24 });
    rgb.add(capMat, 0.3, 0.05); // leve brilho da retroiluminação no topo das teclas
    const caps: Mesh[] = [];
    const x0 = -(TOTAL_U * U) / 2;
    const zTop = ((6 + ROW_GAP_AFTER_F) * U) / 2 - U / 2;
    const zFor = (row: number) => zTop - (row * U + (row > 0 ? ROW_GAP_AFTER_F * U : 0));
    const addCap = (xu: number, wu: number, row: number) => {
      const w = wu * U - GAP;
      const cap = MeshBuilder.CreateBox('cap', { width: w, height: 0.009, depth: U - GAP }, scene);
      cap.position.set(x0 + (xu + wu / 2) * U, 0.0215, zFor(row));
      caps.push(cap);
      // topo levemente menor (formato esculpido)
      const top = MeshBuilder.CreateBox('cap_top', { width: w - 0.003, height: 0.002, depth: U - GAP - 0.003 }, scene);
      top.position.set(cap.position.x, 0.0265, cap.position.z - 0.0005);
      caps.push(top);
    };
    MAIN.forEach((row, r) => {
      let xu = 0;
      for (const wu of row) {
        if (wu > 0) addCap(xu, wu, r);
        xu += Math.abs(wu);
      }
    });
    NAV.forEach((row, r) =>
      row.forEach((wu, c) => {
        if (wu) addCap(NAV_OFFSET + c, wu, r);
      }),
    );
    const merged = Mesh.MergeMeshes(caps, true, true);
    if (merged) {
      merged.name = 'kb_caps';
      merged.material = capMat;
      merged.parent = this.root;
      merged.isPickable = false;
    }

    scene.onBeforeRenderObservable.add(() => this.paint());
    this.paint();
  }

  /** Onda de cor atravessando o teclado da esquerda para a direita. */
  private paint(): void {
    if (this.frame++ % 2) return; // metade da taxa de quadros já basta
    const ctx = this.tex.getContext() as CanvasRenderingContext2D;
    const { width: w, height: h } = this.tex.getSize();
    const cols = 32;
    for (let i = 0; i < cols; i++) {
      const hue = this.rgb.hueAt(-i / cols * 0.6);
      ctx.fillStyle = `hsl(${hue}, 90%, 55%)`;
      ctx.fillRect((i * w) / cols, 0, w / cols + 1, h);
    }
    this.tex.update();
  }
}
