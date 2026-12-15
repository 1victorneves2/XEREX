import { Engine } from '@babylonjs/core/Engines/engine';
import type { Scene } from '@babylonjs/core/scene';
import { EventBus } from '../core/EventBus';
import { createBaseScene } from './Scene';
import { Bedroom, DESK_POSITION, SPAWN } from '../world/Bedroom';
import { PlayerController } from '../player/Controller';
import { Computer } from '../computer/Computer';
import { InteractionSystem } from '../interaction/Interactables';
import { HUD } from '../ui/HUD';
import { ComputerUI } from '../ui/ComputerUI';
import { StoryState } from '../story/StoryState';
import { RgbController } from '../world/Rgb';
import { buildDecor } from '../world/Decor';
import { Chat } from '../story/Chat';
import { EvidenceLog } from '../story/Evidence';
import { StoryFlow } from '../story/StoryFlow';
import { Hints } from '../computer/Hints';

type GameMode = 'explore' | 'computer' | 'transition';

/**
 * Ponto central do jogo: cria engine, cena, mundo, jogador, interação, HUD
 * e a interface do computador, e liga os sistemas pelo EventBus.
 * Marcos futuros (personagens, história, arena) se conectam aqui.
 */
export class Game {
  readonly engine: Engine;
  readonly scene: Scene;
  readonly bus = new EventBus();
  readonly story: StoryState;
  readonly rgb: RgbController;
  readonly player: PlayerController;
  readonly computer: Computer;
  readonly interaction: InteractionSystem;
  readonly hud: HUD;
  readonly computerUI: ComputerUI;
  readonly chat = new Chat();
  readonly evidence = new EvidenceLog();
  readonly hints = new Hints();
  private mode: GameMode = 'explore';
  private alarmTimer = 0;

  constructor(canvas: HTMLCanvasElement, uiRoot: HTMLElement) {
    this.engine = new Engine(canvas, true, { preserveDrawingBuffer: false, stencil: true }, true);
    this.scene = createBaseScene(this.engine);
    this.story = new StoryState(this.bus);

    this.rgb = new RgbController(this.scene);
    new Bedroom(this.scene);
    buildDecor(this.scene, this.rgb);
    this.computer = new Computer(this.scene, this.rgb, DESK_POSITION);
    this.player = new PlayerController(this.scene, canvas, this.bus, SPAWN.position, SPAWN.lookAt);

    this.hud = new HUD(uiRoot, this.bus, () => this.player.requestPointerLock());
    this.computerUI = new ComputerUI(
      uiRoot,
      { story: this.story, chat: this.chat, evidence: this.evidence, hints: this.hints },
      {
        onExit: () => void this.closeComputer(true),
        onWorldGlitch: (ms) => this.worldGlitch(ms),
        onOpenFile: (file) => {
          if (file.onOpen) this.story.set(file.onOpen);
        },
      },
    );
    new StoryFlow(this.bus, this.story, this.chat, this.evidence, this.hints, this.computerUI);

    // Mensagem chegando com o jogador longe do computador
    this.chat.onMessage(() => {
      if (!this.computerUI.opened) this.bus.emit('toast', { text: '💬 Nova mensagem no computador.' });
    });

    this.interaction = new InteractionSystem(this.scene, this.player.camera, this.bus, (item) =>
      this.hud.setPrompt(item?.label ?? null),
    );
    this.interaction.register({ id: 'computer', label: 'Usar computador', meshes: this.computer.interactMeshes });

    this.bus.on('interact', ({ id }) => {
      if (id === 'computer') void this.openComputer();
    });

    // Depois que o XEREX se recusa a fechar, o monitor 3D passa a mostrar o alerta
    this.bus.on('story:flag', ({ flag }) => {
      if (flag === 'xerexKillAttempted') this.computer.drawAlertScreen();
    });

    // Esc fecha o computador (o navegador não permite retravar o mouse pelo Esc,
    // então a tela de pausa aparece e um clique retoma o jogo).
    window.addEventListener('keydown', (e) => {
      if (e.code === 'Escape' && this.mode === 'computer') void this.closeComputer(false);
    });

    window.addEventListener('resize', () => this.engine.resize());
  }

  /** Glitch no mundo 3D: tela pisca e todo o RGB do setup fica vermelho. */
  worldGlitch(ms = 900): void {
    this.computer.glitch(ms);
    this.rgb.alarm = true;
    window.clearTimeout(this.alarmTimer);
    this.alarmTimer = window.setTimeout(() => (this.rgb.alarm = false), ms);
  }

  start(): void {
    this.engine.runRenderLoop(() => this.scene.render());
  }

  /** Senta diante do monitor e abre o sistema fictício. */
  async openComputer(): Promise<void> {
    if (this.mode !== 'explore') return;
    this.mode = 'transition';
    this.interaction.setActive(false);
    this.hud.setComputerMode(true);
    this.player.releasePointerLock();
    await this.player.enterFixedView(this.computer.viewPoint, this.computer.screenCenter);
    this.story.set('computerOpened');
    this.computerUI.open();
    this.mode = 'computer';
    this.bus.emit('computer:open');
  }

  /**
   * Fecha o sistema e devolve o controle.
   * @param relock true quando vem de um clique (o navegador permite travar o mouse de novo).
   */
  async closeComputer(relock: boolean): Promise<void> {
    if (this.mode !== 'computer') return;
    this.mode = 'transition';
    this.computerUI.close();
    if (relock) this.player.requestPointerLock();
    await this.player.leaveFixedView();
    this.hud.setComputerMode(false);
    if (!relock || !this.player.isPointerLocked) this.hud.setPaused(!this.player.isPointerLocked);
    this.interaction.setActive(true);
    this.mode = 'explore';
    this.bus.emit('computer:close');
  }
}
