import type { Scene } from '@babylonjs/core/scene';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';

/**
 * Texturas procedurais desenhadas em canvas — nada de arquivos de imagem,
 * o que mantém o jogo leve e fácil de publicar.
 */

function make(scene: Scene, name: string, w: number, h: number, draw: (c: CanvasRenderingContext2D, w: number, h: number) => void): DynamicTexture {
  const tex = new DynamicTexture(name, { width: w, height: h }, scene, true);
  draw(tex.getContext() as CanvasRenderingContext2D, w, h);
  tex.update();
  return tex;
}

/** Gerador pseudoaleatório determinístico (mesmo desenho a cada carga). */
function rng(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/** Piso de tábuas de madeira. */
export function floorPlanks(scene: Scene): DynamicTexture {
  const tex = make(scene, 'tex_floor', 512, 512, (c, w, h) => {
    const r = rng(7);
    const rows = 8;
    const ph = h / rows;
    for (let row = 0; row < rows; row++) {
      let x = -r() * 200;
      while (x < w) {
        const len = 160 + r() * 220;
        const base = 62 + r() * 22;
        c.fillStyle = `rgb(${base + 18}, ${base}, ${base - 12})`;
        c.fillRect(x, row * ph, len, ph);
        // Veios da madeira
        c.strokeStyle = 'rgba(30, 18, 10, 0.18)';
        c.lineWidth = 1;
        for (let g = 0; g < 5; g++) {
          const gy = row * ph + 4 + r() * (ph - 8);
          c.beginPath();
          c.moveTo(x, gy);
          c.bezierCurveTo(x + len * 0.3, gy + (r() - 0.5) * 6, x + len * 0.7, gy + (r() - 0.5) * 6, x + len, gy);
          c.stroke();
        }
        // Junta entre tábuas
        c.fillStyle = 'rgba(10, 6, 4, 0.7)';
        c.fillRect(x, row * ph, 2, ph);
        x += len;
      }
      c.fillStyle = 'rgba(10, 6, 4, 0.75)';
      c.fillRect(0, row * ph, w, 2);
    }
  });
  tex.wrapU = Texture.WRAP_ADDRESSMODE;
  tex.wrapV = Texture.WRAP_ADDRESSMODE;
  return tex;
}

/** Céu noturno visto pela janela: lua, estrelas e prédios com janelas acesas. */
export function nightSky(scene: Scene): DynamicTexture {
  return make(scene, 'tex_sky', 512, 384, (c, w, h) => {
    const r = rng(42);
    const g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#020615');
    g.addColorStop(0.7, '#0b1f4a');
    g.addColorStop(1, '#1b3570');
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 140; i++) {
      c.fillStyle = `rgba(220, 235, 255, ${0.3 + r() * 0.7})`;
      const s = r() < 0.1 ? 2 : 1;
      c.fillRect(r() * w, r() * h * 0.65, s, s);
    }
    // Lua
    c.shadowColor = '#9cc4ff';
    c.shadowBlur = 40;
    c.fillStyle = '#e8f0ff';
    c.beginPath();
    c.arc(w * 0.72, h * 0.22, 26, 0, Math.PI * 2);
    c.fill();
    c.shadowBlur = 0;
    c.fillStyle = '#0a1a3d';
    c.beginPath();
    c.arc(w * 0.72 + 11, h * 0.22 - 6, 23, 0, Math.PI * 2);
    c.fill();
    // Prédios
    let x = 0;
    while (x < w) {
      const bw = 30 + r() * 50;
      const bh = 60 + r() * 150;
      c.fillStyle = '#040915';
      c.fillRect(x, h - bh, bw, bh);
      for (let wy = h - bh + 8; wy < h - 6; wy += 12) {
        for (let wx = x + 5; wx < x + bw - 6; wx += 9) {
          if (r() < 0.18) {
            c.fillStyle = r() < 0.7 ? 'rgba(255, 200, 120, 0.85)' : 'rgba(120, 220, 255, 0.85)';
            c.fillRect(wx, wy, 4, 6);
          }
        }
      }
      x += bw + 2;
    }
  });
}

/** Pôster synthwave: sol listrado, grade em perspectiva e título. */
export function poster(scene: Scene): DynamicTexture {
  return make(scene, 'tex_poster', 256, 384, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#120326');
    g.addColorStop(0.55, '#3a0b4f');
    g.addColorStop(0.56, '#05010d');
    g.addColorStop(1, '#05010d');
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
    // Sol
    const sun = c.createLinearGradient(0, 90, 0, 210);
    sun.addColorStop(0, '#ffd36b');
    sun.addColorStop(1, '#ff3d8b');
    c.fillStyle = sun;
    c.beginPath();
    c.arc(w / 2, 210, 80, Math.PI, 0);
    c.fill();
    c.fillStyle = '#3a0b4f';
    for (let i = 0; i < 6; i++) c.fillRect(0, 160 + i * 9, w, 2 + i);
    // Grade
    c.strokeStyle = '#ff3dd0';
    c.lineWidth = 1.5;
    for (let i = 0; i < 9; i++) {
      const y = 215 + Math.pow(i / 8, 2) * (h - 215);
      c.beginPath();
      c.moveTo(0, y);
      c.lineTo(w, y);
      c.stroke();
    }
    for (let i = -6; i <= 6; i++) {
      c.beginPath();
      c.moveTo(w / 2 + i * 6, 215);
      c.lineTo(w / 2 + i * 60, h);
      c.stroke();
    }
    c.fillStyle = '#5ad8ff';
    c.font = 'bold 30px monospace';
    c.textAlign = 'center';
    c.shadowColor = '#5ad8ff';
    c.shadowBlur = 12;
    c.fillText('NIGHT', w / 2, 50);
    c.fillText('DRIVE', w / 2, 82);
    // Moldura
    c.shadowBlur = 0;
    c.strokeStyle = '#0b0b12';
    c.lineWidth = 10;
    c.strokeRect(0, 0, w, h);
  });
}

/** Tapete com padrão geométrico. */
export function rugPattern(scene: Scene): DynamicTexture {
  return make(scene, 'tex_rug', 256, 192, (c, w, h) => {
    c.fillStyle = '#0d1630';
    c.fillRect(0, 0, w, h);
    c.strokeStyle = '#1f3566';
    c.lineWidth = 6;
    c.strokeRect(10, 10, w - 20, h - 20);
    c.strokeStyle = '#2a4f8a';
    c.lineWidth = 2;
    c.strokeRect(22, 22, w - 44, h - 44);
    c.fillStyle = '#16264d';
    for (let i = 0; i < 6; i++) {
      for (let j = 0; j < 4; j++) {
        c.save();
        c.translate(48 + i * 32, 50 + j * 32);
        c.rotate(Math.PI / 4);
        c.fillRect(-7, -7, 14, 14);
        c.restore();
      }
    }
  });
}
