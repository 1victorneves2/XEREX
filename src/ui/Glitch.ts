import { Sfx } from './Sfx';

/**
 * Glitch visual em um elemento HTML: tremor, separação RGB, faixas
 * deslocadas e um flash. Usado pelos eventos de glitch da história.
 */
export function triggerGlitch(target: HTMLElement, durationMs = 900, withSound = true): Promise<void> {
  const layer = document.createElement('div');
  layer.className = 'glitch-layer';
  for (let i = 0; i < 7; i++) {
    const band = document.createElement('div');
    band.className = 'glitch-band';
    band.style.top = `${Math.random() * 95}%`;
    band.style.height = `${2 + Math.random() * 9}%`;
    band.style.animationDelay = `${Math.random() * 0.25}s`;
    layer.appendChild(band);
  }
  target.appendChild(layer);
  target.classList.add('glitching');
  if (withSound) Sfx.glitch();

  return new Promise((resolve) => {
    window.setTimeout(() => {
      target.classList.remove('glitching');
      layer.remove();
      resolve();
    }, durationMs);
  });
}
