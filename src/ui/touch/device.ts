/**
 * Detecta se o jogo está num aparelho de toque (celular/tablet).
 * Para testar no PC: abra com `?toque` na URL (ou `?toque=0` para forçar o modo PC).
 */
function detectTouch(): boolean {
  const param = new URLSearchParams(location.search).get('toque');
  if (param !== null) return param !== '0';
  const coarse = window.matchMedia?.('(pointer: coarse)').matches ?? false;
  const noHover = window.matchMedia?.('(hover: none)').matches ?? false;
  return coarse && (noHover || navigator.maxTouchPoints > 0);
}

/** true em celular/tablet: controles na tela no lugar de teclado e mouse. */
export const IS_TOUCH = detectTouch();

/** Marca o <html> com a classe `touch` para o CSS se adaptar. */
export function applyTouchClass(): void {
  document.documentElement.classList.toggle('touch', IS_TOUCH);
}
