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
import { CombatTransition } from '../story/CombatTransition';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { CombatController } from '../combat/CombatController';
import { DuoBossPhase } from '../combat/phases/DuoBossPhase';
import { GringoBossPhase } from '../combat/phases/GringoBossPhase';
import type { CombatStats, EndingKind } from '../combat/CombatController';
import { EndingScreen } from '../story/Endings';
import { IS_TOUCH } from '../ui/touch/device';
import { TouchExplore } from '../ui/touch/TouchExplore';
import { enterImmersive } from '../ui/touch/immersive';

type GameMode = 'explore' | 'computer' | 'transition' | 'cutscene';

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
  /** No colapso o alarme do quarto fica ligado direto. */
  private alarmLocked = false;
  readonly transition: CombatTransition;
  /** Luta em andamento (a arena substitui o quarto na tela). */
  combat: CombatController | null = null;
  private uiRoot: HTMLElement;
  private endings: EndingScreen;
  /** Controles na tela da exploração (só no celular/tablet). */
  readonly touch: TouchExplore | null;

  constructor(canvas: HTMLCanvasElement, uiRoot: HTMLElement) {
    // No celular limita a resolução a 2× (telas 3×) para não pesar a GPU
    this.engine = new Engine(
      canvas,
      true,
      { preserveDrawingBuffer: false, stencil: true, limitDeviceRatio: IS_TOUCH ? 2 : undefined },
      true,
    );
    this.scene = createBaseScene(this.engine);
    this.uiRoot = uiRoot;
    this.story = new StoryState(this.bus);

    this.rgb = new RgbController(this.scene);
    new Bedroom(this.scene);
    buildDecor(this.scene, this.rgb);
    this.computer = new Computer(this.scene, this.rgb, DESK_POSITION);
    this.player = new PlayerController(this.scene, canvas, this.bus, SPAWN.position, SPAWN.lookAt);

    this.hud = new HUD(uiRoot, this.bus, () => this.onPlayPressed());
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
    this.transition = new CombatTransition(uiRoot, this.bus);
    this.endings = new EndingScreen(uiRoot);
    new StoryFlow(this.bus, this.story, this.chat, this.evidence, this.hints, this.computerUI, {
      onCollapse: () => this.onCollapse(),
      onPortal: () => this.enterPortal(),
    });

    // Mensagem chegando com o jogador longe do computador
    this.chat.onMessage(() => {
      if (!this.computerUI.opened) this.bus.emit('toast', { text: '💬 Nova mensagem no computador.' });
    });

    this.interaction = new InteractionSystem(this.scene, this.player.camera, this.bus, (item) => {
      this.hud.setPrompt(item?.label ?? null);
      this.touch?.setInteract(item?.label ?? null);
    });
    this.interaction.register({ id: 'computer', label: 'Usar computador', meshes: this.computer.interactMeshes });

    this.touch = IS_TOUCH ? this.createTouch(uiRoot) : null;

    this.bus.on('interact', ({ id }) => {
      if (id === 'computer') void this.openComputer();
    });

    // Depois que o SHEREX se recusa a fechar, o monitor 3D passa a mostrar o alerta
    this.bus.on('story:flag', ({ flag }) => {
      if (flag === 'sherexKillAttempted') this.computer.drawAlertScreen();
    });

    // Esc fecha o computador (o navegador não permite retravar o mouse pelo Esc,
    // então a tela de pausa aparece e um clique retoma o jogo).
    window.addEventListener('keydown', (e) => {
      if (e.code === 'Escape' && this.mode === 'computer' && !this.computerUI.desktop.locked) void this.closeComputer(false);
    });

    window.addEventListener('resize', () => this.engine.resize());

    this.bus.on('arena:enter', () => this.startArena());

    // Atalho de teste: ?arena abre direto a luta; ?arena=treino abre sem inimigos; ?arena=gringo vai direto ao chefe
    const params = new URLSearchParams(location.search);
    const arena = params.get('arena');
    const final = params.get('final');
    if (final === 'justica' || final === 'traicao') {
      this.hud.setVisible(false);
      void this.finishGame(final, null);
    } else if (arena !== null) {
      this.setMode('cutscene');
      this.hud.setVisible(false);
      void this.transition.showTitleCard(arena === "treino");
    }
  }

  /** Muda o modo do jogo e mostra/esconde os controles de toque de acordo. */
  private setMode(mode: GameMode): void {
    this.mode = mode;
    this.syncTouch();
  }

  /** Celular: controles de toque só aparecem explorando o quarto, fora da pausa. */
  private syncTouch(): void {
    this.touch?.setVisible(this.mode === 'explore' && !this.hud.isPaused && !this.combat);
  }

  /** Cria os controles de toque e liga pausa/"Usar" (sem Pointer Lock no celular). */
  private createTouch(uiRoot: HTMLElement): TouchExplore {
    const touch = new TouchExplore(uiRoot, {
      onUse: () => this.interaction.interactCurrent(),
      onPause: () => this.hud.setPaused(true),
    });
    this.player.useTouchControls(touch);
    this.hud.onPauseChange(() => this.syncTouch());
    // Saiu do app / bloqueou a tela: pausa para não andar sozinho
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && this.mode === 'explore') this.hud.setPaused(true);
    });
    return touch;
  }

  /** "Clique/Toque para jogar" e "Continuar". */
  private onPlayPressed(): void {
    if (!IS_TOUCH) {
      this.player.requestPointerLock();
      return;
    }
    enterImmersive();
    this.hud.setPaused(false);
    this.player.focusCanvas();
  }

  /** Troca o quarto pela arena digital e começa a luta. */
  private startArena(): void {
    if (this.combat) return;
    const arenaParam = new URLSearchParams(location.search).get('arena');
    const sandbox = arenaParam === 'treino';
    this.setMode('cutscene');
    this.player.releasePointerLock();
    this.player.setEnabled(false);
    this.interaction.setActive(false);
    this.hud.setVisible(false);
    this.combat = new CombatController(this.engine, this.uiRoot, {
      sandbox,
      phases: sandbox ? [] : [new DuoBossPhase(), new GringoBossPhase()],
      onRestartCampaign: () => location.assign(location.pathname),
      onEnding: sandbox ? undefined : (kind, stats) => void this.finishGame(kind, stats),
    });
    if (arenaParam === 'gringo') this.combat.skipTo(1);
    this.engine.getRenderingCanvas()?.focus();
    void this.combat.begin();
  }

  /**
   * Fim da história: a arena some num clarão, a câmera volta ao quarto de frente
   * para o monitor (que mostra o resultado) e a sequência final começa.
   */
  private async finishGame(kind: EndingKind, stats: CombatStats | null): Promise<void> {
    this.setMode('cutscene');
    await this.transition.whiteout();
    if (this.combat) {
      this.combat.dispose();
      this.combat = null;
    }
    this.player.releasePointerLock();
    this.interaction.setActive(false);
    this.hud.setVisible(false);
    this.computerUI.close();
    this.alarmLocked = kind === 'traicao';
    this.rgb.alarm = this.alarmLocked;
    this.computer.drawEndingScreen(kind);
    const screen = this.computer.screenCenter;
    await this.player.enterFixedView(screen.add(new Vector3(0, 0, -0.12)), screen, 1);
    this.transition.clear();
    void this.player.flyTo(this.computer.viewPoint.add(new Vector3(0, 0.18, -0.95)), screen, 5000);
    await this.endings.play(kind, stats, {
      onPlayAgain: () => location.assign(location.pathname),
      onRematch: kind === 'traicao' ? () => location.assign(`${location.pathname}?arena=gringo`) : undefined,
    });
  }

  /** Glitch no mundo 3D: tela pisca e todo o RGB do setup fica vermelho. */
  worldGlitch(ms = 900): void {
    this.computer.glitch(ms);
    this.rgb.alarm = true;
    window.clearTimeout(this.alarmTimer);
    this.alarmTimer = window.setTimeout(() => (this.rgb.alarm = this.alarmLocked), ms);
  }

  /** Ato 5: o sistema desaba. O quarto inteiro entra em alarme. */
  private onCollapse(): void {
    this.alarmLocked = true;
    this.rgb.alarm = true;
    this.computer.drawCollapseScreen();
  }

  /** Grok abriu o portal: a câmera é puxada para dentro do monitor. */
  private async enterPortal(): Promise<void> {
    this.setMode('cutscene');
    this.alarmLocked = false;
    this.rgb.alarm = false;
    this.computer.drawPortalScreen();
    this.computerUI.close();
    const target = this.computer.screenCenter;
    const into = target.add(new Vector3(0, 0, -0.04));
    const flight = this.player.flyTo(into, target.add(new Vector3(0, 0, 1)), 1700);
    await new Promise((r) => setTimeout(r, 1000));
    await this.transition.whiteout();
    await flight;
    await this.transition.showTitleCard();
  }

  start(): void {
    this.engine.runRenderLoop(() => (this.combat?.scene ?? this.scene).render());
  }

  /** Senta diante do monitor e abre o sistema fictício. */
  async openComputer(): Promise<void> {
    if (this.mode !== 'explore') return;
    this.setMode('transition');
    this.interaction.setActive(false);
    this.hud.setComputerMode(true);
    this.player.releasePointerLock();
    await this.player.enterFixedView(this.computer.viewPoint, this.computer.screenCenter);
    this.story.set('computerOpened');
    this.computerUI.open();
    this.setMode('computer');
    this.bus.emit('computer:open');
  }

  /**
   * Fecha o sistema e devolve o controle.
   * @param relock true quando vem de um clique (o navegador permite travar o mouse de novo).
   *   No celular não há mouse para travar: volta direto a explorar.
   */
  async closeComputer(relock: boolean): Promise<void> {
    if (this.mode !== 'computer') return;
    this.setMode('transition');
    this.computerUI.close();
    if (relock) this.player.requestPointerLock();
    await this.player.leaveFixedView();
    this.hud.setComputerMode(false);
    if (IS_TOUCH) this.hud.setPaused(false);
    else if (!relock || !this.player.isPointerLocked) this.hud.setPaused(!this.player.isPointerLocked);
    this.interaction.setActive(true);
    this.setMode('explore');
    this.bus.emit('computer:close');
  }
}
