/** Caixas 2D no plano da luta (x horizontal, y vertical; z é só visual). */
export interface Box {
  /** Centro horizontal. */
  x: number;
  /** Base (pés). */
  y: number;
  w: number;
  h: number;
}

export function overlap(a: Box, b: Box): boolean {
  return Math.abs(a.x - b.x) * 2 < a.w + b.w && a.y < b.y + b.h && b.y < a.y + a.h;
}

/** Um golpe que acertou. */
export interface Hit {
  damage: number;
  /** Empurrão horizontal (já com o sentido aplicado). */
  knockX: number;
  knockY: number;
  /** Segundos atordoado. */
  stun: number;
  /** Golpe pesado: tremor maior de câmera e pausa de impacto. */
  heavy?: boolean;
}
