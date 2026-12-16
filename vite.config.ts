import { defineConfig } from 'vite';

export default defineConfig({
  server: {
    // Cópias de trabalho de outras sessões (.claude/worktrees) não devem recarregar o jogo.
    watch: { ignored: ['**/.claude/**'] },
  },
  build: {
    // O Babylon.js é grande por natureza; o aviso padrão de 500 kB não se aplica.
    chunkSizeWarningLimit: 2000,
  },
});
