import type { ICameraInput } from '@babylonjs/core/Cameras/cameraInputsManager';
import type { UniversalCamera } from '@babylonjs/core/Cameras/universalCamera';
import type { Nullable } from '@babylonjs/core/types';

/** O que os controles de toque fornecem à câmera a cada quadro. */
export interface TouchSticks {
  /** Joystick: -1 (esquerda) a 1 (direita). */
  readonly moveX: number;
  /** Joystick: -1 (trás) a 1 (frente). */
  readonly moveY: number;
  /** Devolve e zera o arraste acumulado para olhar (em px). */
  takeLook(): { dx: number; dy: number };
}

/** Radianos de giro por pixel arrastado. */
const LOOK_SENSITIVITY = 0.0052;
/** Limite de olhar para cima/baixo (~85°). */
const MAX_PITCH = (85 * Math.PI) / 180;

/**
 * Entrada de câmera do Babylon alimentada pelos controles de toque.
 * Roda dentro do `checkInputs` da câmera, antes do movimento com colisão,
 * então o joystick respeita paredes e móveis como o teclado.
 */
export class TouchCameraInput implements ICameraInput<UniversalCamera> {
  camera: Nullable<UniversalCamera> = null;
  private sticks: TouchSticks;

  constructor(sticks: TouchSticks) {
    this.sticks = sticks;
  }

  getClassName(): string {
    return 'TouchCameraInput';
  }

  getSimpleName(): string {
    return 'touchExplore';
  }

  attachControl(): void {
    this.sticks.takeLook(); // descarta arraste feito enquanto estava desligado
  }

  detachControl(): void {}

  checkInputs(): void {
    const cam = this.camera;
    if (!cam) return;

    const { dx, dy } = this.sticks.takeLook();
    if (dx || dy) {
      cam.rotation.y += dx * LOOK_SENSITIVITY;
      cam.rotation.x = Math.max(-MAX_PITCH, Math.min(MAX_PITCH, cam.rotation.x + dy * LOOK_SENSITIVITY));
    }

    const mx = this.sticks.moveX;
    const my = this.sticks.moveY;
    if (!mx && !my) return;
    // Mesma conta de velocidade do teclado do Babylon (independe do FPS)
    const engine = cam.getEngine();
    const k = cam.speed * Math.sqrt(engine.getDeltaTime() / (engine.getFps() * 100));
    // Só o yaw: olhar para baixo não deve "afundar" o andar
    const sin = Math.sin(cam.rotation.y);
    const cos = Math.cos(cam.rotation.y);
    cam.cameraDirection.x += (sin * my + cos * mx) * k;
    cam.cameraDirection.z += (cos * my - sin * mx) * k;
  }
}
