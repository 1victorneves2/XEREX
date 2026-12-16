import type { Fighter } from '../Fighter';
import type { CombatController, Phase } from '../CombatController';
import { Craude } from '../../characters/Craude';
import { Xerex } from '../../characters/Xerex';

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const GROK = '#46f08a';

/**
 * Fase 1 da batalha: Elgato contra Craude e Xerex ao mesmo tempo.
 * Os dois se revezam nos ataques; o Grok fala pelo rádio (vira aliado ativo no Marco 7).
 */
export class DuoBossPhase implements Phase {
  readonly title = 'FASE 1 — CRAUDE & XEREX';
  readonly enemies: Fighter[] = [];
  private craude!: Craude;
  private xerex!: Xerex;
  private decoys: { f: Craude; deadAt: number }[] = [];
  private reacted = false;
  private tips = new Set<string>();

  async start(world: CombatController): Promise<void> {
    const scene = world.scene;
    this.craude = new Craude(scene);
    this.xerex = new Xerex(scene);
    this.craude.onDecoy = (x) => this.spawnDecoy(world, x);
    this.enemies.push(this.xerex, this.craude);
    world.addFighter(this.xerex);
    world.addFighter(this.craude);
    this.place();
    this.xerex.facing = -1;
    this.craude.facing = -1;

    // Introdução
    await sleep(500);
    world.hud.say(this.xerex, 'TCHAU OTÁR... ué. Você veio?', 1.9);
    await sleep(1700);
    world.hud.say(this.craude, 'Vamos resolver isso com calma. 😊', 1.9);
    await sleep(1700);
    world.hud.say(world.player, 'Cadê o núcleo?', 1.4);
    await sleep(1200);
    world.hud.radio('Grok', GROK, 'Eu seguro o portal! Derruba os dois e o núcleo fica exposto.');
  }

  private place(): void {
    this.xerex.reset(4);
    this.craude.reset(8);
    this.xerex.facing = this.craude.facing = -1;
  }

  private spawnDecoy(world: CombatController, x: number): void {
    const d = new Craude(world.scene, true);
    d.metadataExpire = world.time + 6;
    d.place(x);
    d.facing = world.player.x > x ? 1 : -1;
    world.addFighter(d);
    world.effects.burst(x, 1, d.color, 16, 5);
    this.decoys.push({ f: d, deadAt: -1 });
  }

  update(dt: number, world: CombatController): void {
    // Remove cópias derrotadas depois da explosão
    for (const d of this.decoys) {
      if (!d.f.alive && d.deadAt < 0) d.deadAt = world.time;
    }
    this.decoys = this.decoys.filter((d) => {
      if (d.deadAt >= 0 && world.time - d.deadAt > 1.2) {
        world.removeFighter(d.f);
        return false;
      }
      return true;
    });

    // Dicas do Grok pelo rádio (uma vez cada)
    const tip = (id: string, text: string) => {
      if (this.tips.has(id)) return;
      this.tips.add(id);
      world.hud.radio('Grok', GROK, text, 3.6);
    };
    if (world.time > 6 && world.player.energy >= 50) tip('special', 'Energia cheia! Aperta K pro Modo Insano.');
    if (world.time > 14 && world.player.hp < 50) tip('dodge', 'Usa a esquiva (L): ela atravessa os golpes!');
    if (world.time > 9) tip('bubbles', 'As mensagens do Craude quebram com um soco (J).');

    // Reação quando um dos dois cai
    if (!this.reacted) {
      if (!this.xerex.alive && this.craude.alive) {
        this.reacted = true;
        world.hud.say(this.craude, 'Xerex?! ... Eu nunca conheci esse processo.', 2.4);
      } else if (!this.craude.alive && this.xerex.alive) {
        this.reacted = true;
        world.hud.say(this.xerex, 'CRAUDE?? quem vai editar as mensagens agora??', 2.4);
      }
    }
    void dt;
  }

  reset(world: CombatController): void {
    for (const d of this.decoys) world.removeFighter(d.f);
    this.decoys = [];
    this.reacted = false;
    this.place();
  }

  onVictory(world: CombatController): void {
    world.hud.radio('Grok', GROK, 'Isso, Elgato! ... Espera. Tem alguma coisa vindo do núcleo.', 5);
    world.showResult(
      'win',
      'FASE 1 VENCIDA',
      'Craude e Xerex caíram. Mas o Gringo absorveu a energia que sobrou dos 28 GB e está chegando… O chefe final chega no próximo marco.',
      [
        { label: '↻ Lutar de novo', primary: true, run: () => world.retry() },
        { label: 'Voltar ao início', run: () => world.restartCampaign() },
      ],
    );
  }
}
