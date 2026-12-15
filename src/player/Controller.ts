import { UniversalCamera } from '@babylonjs/core/Cameras/universalCamera';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { Scene } from '@babylonjs/core/scene';
import type { EventBus } from '../core/EventBus';

/** Altura dos olhos do jogador, em metros. */
export const EYE_HEIGHT = 1.65;

/**
 * Controlador em primeira pessoa:
 * - WASD (e setas) para andar
 * - mouse para olhar, com Pointer Lock (clique no canvas)
 * - colisões com paredes e móveis + gravidade
 */
export class PlayerController {
  readonly camera: UniversalCamera;
  private enabled = true;
  private scene: Scene;
  private canvas: HTMLCanvasElement;
  private bus: EventBus;

  constructor(scene: Scene, canvas: HTMLCanvasElement, bus: EventBus, spawn: Vector3, lookAt: Vector3) {
    this.scene = scene;
    this.canvas = canvas;
    this.bus = bus;
    const cam = new UniversalCamera('player', spawn, scene);
    cam.setTarget(lookAt);
    cam.minZ = 0.05;
    cam.fov = 1.15;
    cam.inertia = 0.6;
    cam.speed = 0.18;
    cam.angularSensibility = 2500;

    // Teclas: W/S/A/D + setas
    cam.keysUp = [87, 38];
    cam.keysDown = [83, 40];
    cam.keysLeft = [65, 37];
    cam.keysRight = [68, 39];
    cam.keysUpward = [];
    cam.keysDownward = [];

    // Colisões: elipsoide do corpo. No Babylon a câmera em repouso fica a
    // 2 × ellipsoid.y do chão, então ellipsoid.y = metade da altura dos olhos.
    cam.checkCollisions = true;
    cam.applyGravity = true;
    cam.ellipsoid = new Vector3(0.3, EYE_HEIGHT / 2, 0.3);

    // Remove o controle por toque/roda que não usamos no desktop
    cam.inputs.removeByType('FreeCameraTouchInput');
    cam.inputs.removeByType('FreeCameraMouseWheelInput');

    cam.attachControl(canvas, true);
    this.camera = cam;

    this.setupPointerLock();
  }

  /** Ativa/desativa o controle do jogador (útil para telas do computador e cutscenes). */
  setEnabled(value: boolean): void {
    if (value === this.enabled) return;
    this.enabled = value;
    if (value) this.camera.attachControl(this.canvas, true);
    else this.camera.detachControl();
  }

  get isPointerLocked(): boolean {
    return document.pointerLockElement === this.canvas;
  }

  requestPointerLock(): void {
    if (!this.isPointerLocked) this.canvas.requestPointerLock?.();
  }

  private setupPointerLock(): void {
    this.canvas.addEventListener('click', () => {
      if (this.enabled) this.requestPointerLock();
    });
    document.addEventListener('pointerlockchange', () => {
      if (this.isPointerLocked) this.bus.emit('pointer:locked');
      else this.bus.emit('pointer:released');
    });
    // Evita que a câmera gire arrastando quando o mouse não está travado
    this.scene.onBeforeRenderObservable.add(() => {
      const mouse = this.camera.inputs.attached['mouse'] as { buttons?: number[] } | undefined;
      if (mouse) mouse.buttons = this.isPointerLocked ? [0, 1, 2] : [];
    });
  }
}
