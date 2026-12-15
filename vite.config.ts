import { defineConfig } from 'vite';

export default defineConfig({
  build: {
    // O Babylon.js é grande por natureza; o aviso padrão de 500 kB não se aplica.
    chunkSizeWarningLimit: 2000,
  },
});
