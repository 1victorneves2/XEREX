import { Engine } from '@babylonjs/core/Engines/engine';
import type { Scene } from '@babylonjs/core/scene';
import { EventBus } from '../core/EventBus';
import { createBaseScene } from './Scene';
import { Bedroom, DESK_POSITION, SPAWN } from '../world/Bedroom';
import { PlayerController } from '../player/Controller';
import { Computer } from '../computer/Computer';
import { InteractionSystem } from '../interaction/Interactables';
import { HUD } from '../ui/HUD';

/**
 * Ponto central do jogo: cria engine, cena, mundo, jogador, interação e HUD,
 * e liga os sistemas pelo EventBus.
 * Marcos futuros (computador/OS, personagens, história, arena) se conectam aqui.
 */
export class Game {
  readonly engine: Engine;
  readonly scene: Scene;
  readonly bus = new EventBus();
  readonly player: PlayerController;
  readonly computer: Computer;
  readonly interaction: InteractionSystem;
  readonly hud: HUD;

  constructor(canvas: HTMLCanvasElement, uiRoot: HTMLElement) {
    this.engine = new Engine(canvas, true, { preserveDrawingBuffer: false, stencil: true }, true);
    this.scene = createBaseScene(this.engine);

    new Bedroom(this.scene);
    this.computer = new Computer(this.scene, DESK_POSITION);
    this.player = new PlayerController(this.scene, canvas, this.bus, SPAWN.position, SPAWN.lookAt);

    this.hud = new HUD(uiRoot, this.bus, () => this.player.requestPointerLock());

    this.interaction = new InteractionSystem(this.scene, this.player.camera, this.bus, (item) =>
      this.hud.setPrompt(item?.label ?? null),
    );
    this.interaction.register({ id: 'computer', label: 'Usar computador', meshes: this.computer.interactMeshes });

    // Placeholder: o sistema operacional fictício chega no Marco 3
    this.bus.on('interact', ({ id }) => {
      if (id === 'computer') this.bus.emit('toast', { text: 'A tela pisca… o sistema ainda está carregando.' });
    });

    window.addEventListener('resize', () => this.engine.resize());
  }

  start(): void {
    this.engine.runRenderLoop(() => this.scene.render());
  }
}
