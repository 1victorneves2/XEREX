import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { Fighter } from '../Fighter';
import type { CombatController, Phase } from '../CombatController';
import { Gringo, TokenCore } from '../../characters/Gringo';
import { CombatSfx } from '../../ui/Sfx';
import { byDevice } from '../controlHints';

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const GROK = '#46f08a';
const CORE_HOME = new Vector3(0, 6.2, 16);

/**
 * Fase 2 (clímax): o Gringo absorve a energia do núcleo e luta com armadura.
 * Quando ele cai, o núcleo de tokens desce e fica exposto: destruí-lo recupera os 28 GB.
 */
export class GringoBossPhase implements Phase {
  readonly title = 'FASE 2 — CHEFE FINAL: GRINGO';
  readonly enemies: Fighter[] = [];
  private gringo!: Gringo;
  private core: TokenCore | null = null;
  private stage: 'boss' | 'falling' | 'core' = 'boss';
  private gringoDownAt = -1;
  private run = 0;
  private tips = new Set<string>();

  async start(world: CombatController): Promise<void> {
    this.gringo = new Gringo(world.scene);
    this.gringo.onAttack = (kind) => this.onGringoAttack(world, kind);
    this.enemies.push(this.gringo);
    world.addFighter(this.gringo);
    this.gringo.facing = -1;
    world.hud.setPhase(this.title);

    // O núcleo pulsa e o Gringo desce, absorvendo a energia
    world.hud.radio('Grok', GROK, 'O núcleo tá reagindo... tem alguém puxando a energia dele!', 3);
    world.hud.announce('FASE 2', 'info');
    const steps = 45;
    for (let i = 0; i <= steps; i++) {
      const k = i / steps;
      const y = 9 * (1 - k * k);
      this.gringo.place(5.5, y);
      if (i % 5 === 0) world.effects.beam(0, 8.4, 5.5, y + 1.4, this.gringo.color, 0.25, 0.06);
      await sleep(28);
    }
    world.arena.shake(0.5, 0.5);
    world.effects.burst(5.5, 0.2, this.gringo.color, 30, 8);
    CombatSfx.slam();
    world.hud.announce('CHEFE FINAL: GRINGO', 'special');
    await sleep(900);
    world.hud.say(this.gringo, 'Fala, rapaziada! Agora é ao vivo!', 2.2);
    await sleep(2000);
    world.hud.say(world.player, 'Devolve os 28 GB!', 1.4);
    await sleep(1200);
    world.hud.radio('Grok', GROK, byDevice('Ele tá blindado com tokens! Bate quando eu marcar ele (mira verde) ou usa o G com a barra cheia.', 'Ele tá blindado com tokens! Bate quando eu marcar ele (mira verde) ou usa o COMBO com a barra cheia.'), 4.2);
  }

  private tip(world: CombatController, id: string, text: string, sec = 3.4): void {
    if (this.tips.has(id)) return;
    this.tips.add(id);
    world.hud.radio('Grok', GROK, text, sec);
  }

  private onGringoAttack(world: CombatController, kind: 'rain' | 'slam' | 'live'): void {
    if (kind === 'rain') this.tip(world, 'rain', byDevice('Chuva de tokens! Soca as fichas (J) ou esquiva (L).', 'Chuva de tokens! Soca as fichas (ATAQUE) ou usa a ESQUIVA.'));
    if (kind === 'slam') this.tip(world, 'slam', byDevice('Onda de choque no chão! PULA (Espaço)!', 'Onda de choque no chão! PULA!'));
    if (kind === 'live') this.tip(world, 'live', 'Ele entrou no MODO LIVE! Tá mais rápido, cuidado!');
  }

  update(_dt: number, world: CombatController): void {
    if (this.stage === 'boss' && !this.gringo.alive) {
      if (this.gringoDownAt < 0) {
        this.gringoDownAt = world.time;
        world.hud.say(this.gringo, 'Corta! CORTA A LIVE!', 2.2);
        world.hud.announce('GRINGO CAIU!', 'ko');
      } else if (world.time - this.gringoDownAt > 1.2) {
        this.stage = 'falling';
        void this.exposeCore(world, this.run);
      }
    }
    if (world.player.energy >= 100) this.tip(world, 'combo', byDevice('Barra cheia! Aperta G que eu entro junto no golpe!', 'Barra cheia! Toca em COMBO que eu entro junto no golpe!'));
  }

  /** O núcleo desce do fundo da arena e vira alvo. */
  private async exposeCore(world: CombatController, run: number): Promise<void> {
    world.setCutscene(true);
    world.hud.radio('Grok', GROK, 'O núcleo tá caindo! Prepara!', 2.4);
    const node = world.arena.core;
    const from = CORE_HOME.clone();
    const to = new Vector3(0, 2.1, 1.2);
    const steps = 50;
    for (let i = 0; i <= steps; i++) {
      if (run !== this.run) return;
      const k = i / steps;
      const e = 1 - Math.pow(1 - k, 3);
      node.position = Vector3.Lerp(from, to, e);
      node.scaling.setAll(1 + (0.3 - 1) * e);
      await sleep(30);
    }
    if (run !== this.run) return;
    world.arena.shake(0.4, 0.4);
    world.effects.burst(0, 1.5, this.gringo.color, 30, 7);
    // O Gringo derrotado sai da arena
    world.removeFighter(this.gringo);
    this.enemies.length = 0;
    this.core = new TokenCore(world.scene, node);
    this.core.place(0, 0.2);
    world.addFighter(this.core);
    this.enemies.push(this.core);
    world.hud.setEnemies(this.enemies);
    world.hud.radio('Grok', GROK, 'O núcleo tá exposto! Destrói ele e os 28 GB voltam!', 3.4);
    world.hud.announce('DESTRUA O NÚCLEO!', 'fight');
    this.stage = 'core';
    world.setCutscene(false);
  }

  isComplete(): boolean {
    return this.stage === 'core' && !!this.core && !this.core.alive;
  }

  reset(world: CombatController): void {
    this.run++;
    if (this.core) {
      world.removeFighter(this.core);
      this.core = null;
    }
    if (!world.fighters.includes(this.gringo)) {
      this.gringo = new Gringo(world.scene);
      this.gringo.onAttack = (kind) => this.onGringoAttack(world, kind);
      world.addFighter(this.gringo);
    }
    this.enemies.length = 0;
    this.enemies.push(this.gringo);
    this.gringo.reset(5.5);
    this.gringo.facing = -1;
    const node = world.arena.core;
    node.position = CORE_HOME.clone();
    node.scaling.setAll(1);
    node.setEnabled(true);
    this.stage = 'boss';
    this.gringoDownAt = -1;
    world.setCutscene(false);
  }

  onVictory(world: CombatController): void {
    const core = world.arena.core;
    world.effects.burst(core.position.x, core.position.y, this.gringo.color, 60, 12);
    world.arena.shake(0.7, 0.8);
    core.setEnabled(false);
    world.hud.finale(28, () => {
      world.hud.radio('Grok', GROK, 'CONSEGUIMOS, Elgato! Os 28 GB voltaram pro PC!', 5);
      world.showResult(
        'win',
        'OS 28 GB VOLTARAM',
        'O Gringo caiu e o núcleo de tokens foi destruído. A transferência foi cancelada e a memória está voltando para o computador.',
        world.hasEnding
          ? [
              { label: 'Continuar ▸', primary: true, run: () => world.endGame('justica') },
              { label: '↻ Lutar de novo', run: () => world.retry() },
            ]
          : [
              { label: '↻ Lutar de novo', primary: true, run: () => world.retry() },
              { label: 'Voltar ao início', run: () => world.restartCampaign() },
            ],
      );
    });
  }
}
