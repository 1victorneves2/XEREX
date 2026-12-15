import type { ArenaScene } from './ArenaScene';
import type { Fighter, Team } from './Fighter';
import type { Box } from './HitboxSystem';
import type { Effects } from './Effects';
import type { CombatHUD } from './CombatHUD';
import type { Projectile } from './Projectile';

/** O que um lutador enxerga do mundo da luta (implementado pelo CombatController). */
export interface CombatWorld {
  readonly arena: ArenaScene;
  readonly effects: Effects;
  readonly hud: CombatHUD;
  readonly player: Fighter;
  /** Segundos desde o início da fase. */
  readonly time: number;
  opponentsOf(f: Fighter): Fighter[];
  addFighter(f: Fighter): void;
  spawnProjectile(p: Projectile): void;
  /** Golpes também destroem projéteis inimigos. */
  strikeProjectiles(box: Box, team: Team): void;
  /** Os inimigos se revezam: só um começa um ataque por vez. */
  enemyMayAct(): boolean;
  takeEnemyTurn(seconds: number): void;
  /** Golpe combinado com o Grok (tecla G). Retorna false se o Grok não está na luta. */
  comboWithAlly(): boolean;
  /** Congela a luta por um instante (impacto). */
  hitStop(seconds: number): void;
}
