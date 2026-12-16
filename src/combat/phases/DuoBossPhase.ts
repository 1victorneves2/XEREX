import type { Fighter } from '../Fighter';
import type { CombatController, Phase } from '../CombatController';
import { Craude } from '../../characters/Craude';
import { Sherex } from '../../characters/Sherex';
import { byDevice } from '../controlHints';

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const GROK = '#46f08a';

/**
 * Fase 1 da batalha: Elgato contra Craude e Sherex ao mesmo tempo.
 * Os dois se revezam nos ataques; o Grok luta junto (suporte) e dá dicas pelo rádio.
 * Ao vencer, a luta segue direto para a Fase 2 (Gringo).
 */
export class DuoBossPhase implements Phase {
  readonly title = 'FASE 1 — CRAUDE & SHEREX';
  readonly enemies: Fighter[] = [];
  private craude!: Craude;
  private sherex!: Sherex;
  private decoys: { f: Craude; deadAt: number }[] = [];
  private reacted = false;
  private tips = new Set<string>();

  async start(world: CombatController): Promise<void> {
    const scene = world.scene;
    this.craude = new Craude(scene);
    this.sherex = new Sherex(scene);
    this.craude.onDecoy = (x) => this.spawnDecoy(world, x);
    this.enemies.push(this.sherex, this.craude);
    world.addFighter(this.sherex);
    world.addFighter(this.craude);
    this.place();
    this.sherex.facing = -1;
    this.craude.facing = -1;

    // Introdução
    await sleep(500);
    world.hud.say(this.sherex, 'TCHAU OTÁR... ué. Você veio?', 1.9);
    await sleep(1700);
    world.hud.say(this.craude, 'Vamos resolver isso com calma. 😊', 1.9);
    await sleep(1700);
    world.hud.say(world.player, 'Cadê o núcleo?', 1.4);
    await sleep(1200);
    world.hud.say(world.grok ?? world.player, 'Tô contigo! Eu marco os pontos fracos.', 1.8);
    await sleep(1500);
    world.hud.radio('Grok', GROK, byDevice('Quando eu marcar alguém (mira verde), bate forte! E com a barra cheia, aperta G.', 'Quando eu marcar alguém (mira verde), bate forte! E com a barra cheia, toca em COMBO.'), 3.8);
  }

  private place(): void {
    this.sherex.reset(4);
    this.craude.reset(8);
    this.sherex.facing = this.craude.facing = -1;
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
    if (world.time > 6 && world.player.energy >= 50) tip('special', byDevice('Energia cheia! Aperta K pro Modo Insano.', 'Energia cheia! Toca em INSANO pro Modo Insano.'));
    if (world.time > 14 && world.player.hp < 50) tip('dodge', byDevice('Usa a esquiva (L): ela atravessa os golpes!', 'Usa a ESQUIVA: ela atravessa os golpes!'));
    if (world.time > 9) tip('bubbles', byDevice('As mensagens do Craude quebram com um soco (J).', 'As mensagens do Craude quebram com um soco (ATAQUE).'));

    // Reação quando um dos dois cai
    if (!this.reacted) {
      if (!this.sherex.alive && this.craude.alive) {
        this.reacted = true;
        world.hud.say(this.craude, 'Sherex?! ... Eu nunca conheci esse processo.', 2.4);
      } else if (!this.craude.alive && this.sherex.alive) {
        this.reacted = true;
        world.hud.say(this.sherex, 'CRAUDE?? quem vai editar as mensagens agora??', 2.4);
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
    void this.toPhase2(world);
  }

  /** Pequena cena entre as fases e segue para o Gringo. */
  private async toPhase2(world: CombatController): Promise<void> {
    world.hud.announce('FASE 1 VENCIDA', 'fight');
    world.hud.radio('Grok', GROK, 'Isso, Elgato! ... Espera. Tem alguma coisa vindo do núcleo.', 3.2);
    await sleep(2600);
    await world.advance();
  }
}
