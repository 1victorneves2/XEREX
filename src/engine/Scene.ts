import { Scene } from '@babylonjs/core/scene';
import type { Engine } from '@babylonjs/core/Engines/engine';
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight';
import { GlowLayer } from '@babylonjs/core/Layers/glowLayer';
import { ImageProcessingConfiguration } from '@babylonjs/core/Materials/imageProcessingConfiguration';

// Efeitos colaterais necessários com imports "tree-shakable" do Babylon:
import '@babylonjs/core/Collisions/collisionCoordinator'; // colisões da câmera
import '@babylonjs/core/Culling/ray'; // picking / raycast de interação

/** Cores-base da direção visual (azul/ciano, suspense). */
export const PALETTE = {
  night: new Color3(0.02, 0.03, 0.07),
  ambientSky: new Color3(0.16, 0.22, 0.42),
  ambientGround: new Color3(0.02, 0.02, 0.05),
  cyan: new Color3(0.25, 0.85, 1.0),
  moon: new Color3(0.45, 0.6, 1.0),
  warm: new Color3(1.0, 0.62, 0.35),
};

/**
 * Cria a cena base: céu noturno, névoa leve, luz ambiente azulada,
 * brilho (glow) para telas/LEDs e ajuste de tonemapping.
 * Luzes específicas do quarto ficam em `world/Bedroom.ts`.
 */
export function createBaseScene(engine: Engine): Scene {
  const scene = new Scene(engine);
  scene.clearColor = Color4.FromColor3(PALETTE.night, 1);
  scene.ambientColor = new Color3(0.05, 0.07, 0.12);

  // Gravidade por frame (usada pela câmera do jogador)
  scene.gravity = new Vector3(0, -0.15, 0);
  scene.collisionsEnabled = true;

  // Névoa leve para profundidade
  scene.fogMode = Scene.FOGMODE_EXP2;
  scene.fogDensity = 0.03;
  scene.fogColor = PALETTE.night;

  // Luz ambiente fraca e fria
  const hemi = new HemisphericLight('ambient', new Vector3(0, 1, 0), scene);
  hemi.diffuse = PALETTE.ambientSky;
  hemi.groundColor = PALETTE.ambientGround;
  hemi.specular = Color3.Black();
  hemi.intensity = 0.7;

  // Brilho cinematográfico em materiais emissivos
  const glow = new GlowLayer('glow', scene, { mainTextureSamples: 2 });
  glow.intensity = 0.7;

  // Tonemapping e leve vinheta
  const ip = scene.imageProcessingConfiguration;
  ip.toneMappingEnabled = true;
  ip.toneMappingType = ImageProcessingConfiguration.TONEMAPPING_ACES;
  ip.exposure = 1.4;
  ip.contrast = 1.15;
  ip.vignetteEnabled = true;
  ip.vignetteWeight = 1.6;
  ip.vignetteColor = new Color4(0, 0.01, 0.04, 0);

  return scene;
}
