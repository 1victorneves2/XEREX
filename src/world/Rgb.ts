import type { Scene } from '@babylonjs/core/scene';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import type { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import type { PointLight } from '@babylonjs/core/Lights/pointLight';

/**
 * Faixa de matiz do RGB (graus). Em vez do arco-íris completo, o setup
 * percorre ciano → azul → roxo → rosa, mantendo o clima azulado do jogo.
 */
const HUE_MIN = 175;
const HUE_MAX = 325;
/** Segundos para um ciclo completo de ida e volta. */
const CYCLE = 9;

interface RgbTarget {
  material: StandardMaterial;
  phase: number;
  intensity: number;
}

/**
 * Controlador central do RGB: todos os componentes ficam sincronizados
 * (como um setup real com software de iluminação), cada um com uma defasagem.
 */
export class RgbController {
  private targets: RgbTarget[] = [];
  private lights: { light: PointLight; phase: number; intensity: number }[] = [];
  private time = 0;
  private tmp = new Color3();
  /** Quando true, o RGB pisca em vermelho (usado em glitches). */
  alarm = false;

  constructor(scene: Scene) {
    scene.onBeforeRenderObservable.add(() => {
      this.time += scene.getEngine().getDeltaTime() / 1000;
      for (const t of this.targets) {
        this.colorAt(t.phase, this.tmp);
        t.material.emissiveColor.copyFrom(this.tmp).scaleInPlace(t.intensity);
      }
      for (const l of this.lights) {
        this.colorAt(l.phase, this.tmp);
        l.light.diffuse.copyFrom(this.tmp);
        l.light.intensity = l.intensity * (this.alarm ? 0.6 + Math.random() * 0.8 : 1);
      }
    });
  }

  /** Cor RGB em `out` para uma defasagem (0..1) no instante atual. */
  colorAt(phase: number, out: Color3): Color3 {
    if (this.alarm) {
      const on = Math.sin(this.time * 30) > 0;
      return out.set(on ? 1 : 0.25, 0.05, 0.12);
    }
    // Onda triangular: vai e volta na faixa de matiz, sem "pular" de cor
    const p = ((this.time / CYCLE + phase) % 1 + 1) % 1;
    const tri = p < 0.5 ? p * 2 : 2 - p * 2;
    Color3.HSVtoRGBToRef(HUE_MIN + (HUE_MAX - HUE_MIN) * tri, 0.85, 1, out);
    return out;
  }

  /** Matiz atual (graus) para uma defasagem — usado por texturas dinâmicas. */
  hueAt(phase: number): number {
    if (this.alarm) return 350;
    const p = ((this.time / CYCLE + phase) % 1 + 1) % 1;
    const tri = p < 0.5 ? p * 2 : 2 - p * 2;
    return HUE_MIN + (HUE_MAX - HUE_MIN) * tri;
  }

  get elapsed(): number {
    return this.time;
  }

  /** Faz o material emitir a cor RGB animada. */
  add(material: StandardMaterial, phase = 0, intensity = 1): StandardMaterial {
    this.targets.push({ material, phase, intensity });
    return material;
  }

  addLight(light: PointLight, phase = 0, intensity = 1): void {
    this.lights.push({ light, phase, intensity });
  }
}
