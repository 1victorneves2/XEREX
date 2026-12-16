type LockableOrientation = ScreenOrientation & { lock?: (orientation: string) => Promise<void> };

/**
 * Tela cheia + paisagem no celular. Precisa ser chamado dentro de um toque
 * (gesto do usuário). Navegadores que não suportam (ex.: Safari do iPhone)
 * simplesmente ignoram: o jogo continua funcionando normalmente.
 */
export function enterImmersive(): void {
  const doc = document.documentElement;
  const lockLandscape = (): void => {
    const orientation = screen.orientation as LockableOrientation | undefined;
    orientation?.lock?.('landscape').catch(() => {});
  };
  try {
    if (document.fullscreenElement || !doc.requestFullscreen) {
      lockLandscape();
      return;
    }
    // O Chrome só deixa travar a orientação depois de entrar em tela cheia
    doc.requestFullscreen({ navigationUI: 'hide' }).then(lockLandscape, () => {});
  } catch {
    /* sem suporte: ignora */
  }
}
