import { UniversalCamera } from '@babylonjs/core/Cameras/universalCamera';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { Scene } from '@babylonjs/core/scene';
import type { EventBus } from '../core/EventBus';
import { IS_TOUCH } from '../ui/touch/device';
import { TouchCameraInput, type TouchSticks } from '../ui/touch/TouchCameraInput';

/** Altura dos olhos do jogador, em metros. */
export const EYE_HEIGHT = 1.65;

/**
 * Controlador em primeira pessoa:
 * - WASD (e setas) para andar
 * - mouse para olhar, com Pointer Lock (clique no canvas)
 * - colisões com paredes e móveis + gravidade
 * No celular (IS_TOUCH) não há Pointer Lock: joystick e arraste na tela
 * entram pela `TouchCameraInput` (ver `useTouchControls`).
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
    // No celular o olhar vem do arraste na camada de toque (sem Pointer Lock)
    if (IS_TOUCH) cam.inputs.removeByType('FreeCameraMouseInput');

    cam.attachControl(canvas, true);
    this.camera = cam;

    this.setupPointerLock();
  }

  /** Liga os controles de toque (joystick + arrastar para olhar) na câmera. */
  useTouchControls(sticks: TouchSticks): void {
    this.camera.inputs.add(new TouchCameraInput(sticks));
  }

  /** Ativa/desativa o controle do jogador (útil para telas do computador e cutscenes). */
  setEnabled(value: boolean): void {
    if (value === this.enabled) return;
    this.enabled = value;
    if (value) {
      this.camera.attachControl(this.canvas, true);
      this.focusCanvas();
    }
    else this.camera.detachControl();
  }

  // ---------- Vista fixa (computador, cutscenes) ----------

  private savedView: { pos: Vector3; rot: Vector3 } | null = null;

  /**
   * Leva a câmera suavemente até `pos` olhando para `lookAt` e trava o controle.
   * A posição anterior é guardada para `leaveFixedView`.
   */
  enterFixedView(pos: Vector3, lookAt: Vector3, ms = 650): Promise<void> {
    const cam = this.camera;
    this.savedView = { pos: cam.position.clone(), rot: cam.rotation.clone() };
    this.setEnabled(false);
    cam.applyGravity = false;
    cam.checkCollisions = false;
    return this.animateTo(pos, rotationFor(pos, lookAt), ms);
  }

  /** Volta para a posição guardada e devolve o controle ao jogador. */
  async leaveFixedView(ms = 500): Promise<void> {
    const cam = this.camera;
    if (this.savedView) await this.animateTo(this.savedView.pos, this.savedView.rot, ms);
    this.savedView = null;
    cam.applyGravity = true;
    cam.checkCollisions = true;
    this.setEnabled(true);
  }

  releasePointerLock(): void {
    if (this.isPointerLocked) document.exitPointerLock();
  }

  /** Move a câmera para um ponto olhando para outro (cenas: ex.: entrar no monitor). */
  flyTo(pos: Vector3, lookAt: Vector3, ms = 1200): Promise<void> {
    return this.animateTo(pos, rotationFor(pos, lookAt), ms);
  }

  private animateTo(toPos: Vector3, toRot: Vector3, ms: number): Promise<void> {
    const cam = this.camera;
    const fromPos = cam.position.clone();
    const fromRot = cam.rotation.clone();
    // Gira pelo menor caminho no eixo Y
    const full = Math.PI * 2;
    const dYaw = ((((toRot.y - fromRot.y + Math.PI) % full) + full) % full) - Math.PI;
    let t = 0;
    return new Promise((resolve) => {
      const obs = this.scene.onBeforeRenderObservable.add(() => {
        t += this.scene.getEngine().getDeltaTime() / ms;
        const k = Math.min(1, t);
        const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2; // easeInOutQuad
        Vector3.LerpToRef(fromPos, toPos, e, cam.position);
        cam.rotation.set(
          fromRot.x + (toRot.x - fromRot.x) * e,
          fromRot.y + dYaw * e,
          fromRot.z + (toRot.z - fromRot.z) * e,
        );
        cam.cameraDirection.setAll(0);
        cam.cameraRotation.setAll(0);
        if (k >= 1) {
          this.scene.onBeforeRenderObservable.remove(obs);
          resolve();
        }
      });
    });
  }

  get isPointerLocked(): boolean {
    return document.pointerLockElement === this.canvas;
  }

  /** O Babylon só recebe o teclado com o canvas em foco (cliques em menus tiram o foco). */
  focusCanvas(): void {
    this.canvas.focus({ preventScroll: true });
  }

  requestPointerLock(): void {
    this.focusCanvas();
    if (IS_TOUCH) return; // no celular não existe mouse para travar
    if (!this.isPointerLocked) this.canvas.requestPointerLock?.();
  }

  private setupPointerLock(): void {
    if (IS_TOUCH) return;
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

/** Rotação (pitch, yaw) de uma câmera em `pos` olhando para `lookAt`. */
function rotationFor(pos: Vector3, lookAt: Vector3): Vector3 {
  const dir = lookAt.subtract(pos).normalize();
  return new Vector3(-Math.asin(dir.y), Math.atan2(dir.x, dir.z), 0);
}
