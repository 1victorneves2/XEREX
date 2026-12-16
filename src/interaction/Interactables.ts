import type { Scene } from '@babylonjs/core/scene';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import type { Camera } from '@babylonjs/core/Cameras/camera';
import type { EventBus } from '../core/EventBus';

export interface Interactable {
  /** Identificador usado no evento `interact` (ex.: "computer"). */
  id: string;
  /** Texto exibido no HUD, ex.: "Usar computador". */
  label: string;
  /** Malhas que respondem ao olhar do jogador. */
  meshes: AbstractMesh[];
  /** Distância máxima de interação (m). */
  range?: number;
  /** Permite desativar temporariamente. */
  enabled?: boolean;
}

/**
 * Sistema de interação por mira central:
 * a cada frame lança um raio do centro da câmera; se atingir um objeto
 * interativo dentro do alcance, o HUD mostra "[E] <label>".
 * Pressionar E (ou o botão "Usar" no celular, via `interactCurrent`)
 * emite `interact` no EventBus.
 */
export class InteractionSystem {
  private items: Interactable[] = [];
  private meshToItem = new Map<AbstractMesh, Interactable>();
  private current: Interactable | null = null;
  private active = true;
  private scene: Scene;
  private camera: Camera;
  private bus: EventBus;
  private onFocusChange: (item: Interactable | null) => void;

  constructor(scene: Scene, camera: Camera, bus: EventBus, onFocusChange: (item: Interactable | null) => void) {
    this.scene = scene;
    this.camera = camera;
    this.bus = bus;
    this.onFocusChange = onFocusChange;
    scene.onBeforeRenderObservable.add(() => this.update());
    window.addEventListener('keydown', (e) => {
      if (e.code === 'KeyE' && !e.repeat) this.interactCurrent();
    });
  }

  /** Objeto na mira agora (ou null). */
  get focused(): Interactable | null {
    return this.current;
  }

  /**
   * Interage com o objeto na mira, como a tecla E (usado pelo botão "Usar" no celular).
   * @returns true se havia algo para interagir.
   */
  interactCurrent(): boolean {
    if (!this.active || !this.current) return false;
    this.bus.emit('interact', { id: this.current.id });
    return true;
  }

  register(item: Interactable): void {
    this.items.push(item);
    for (const m of item.meshes) {
      m.isPickable = true;
      this.meshToItem.set(m, item);
    }
  }

  setActive(value: boolean): void {
    this.active = value;
    if (!value) this.setCurrent(null);
  }

  private update(): void {
    if (!this.active) return;
    const ray = this.camera.getForwardRay(4);
    const hit = this.scene.pickWithRay(ray, (m) => m.isPickable && m.isEnabled() && m.isVisible);
    let found: Interactable | null = null;
    if (hit?.hit && hit.pickedMesh) {
      const item = this.meshToItem.get(hit.pickedMesh);
      if (item && item.enabled !== false && hit.distance <= (item.range ?? 2.2)) found = item;
    }
    this.setCurrent(found);
  }

  private setCurrent(item: Interactable | null): void {
    if (item === this.current) return;
    this.current = item;
    this.onFocusChange(item);
  }
}
