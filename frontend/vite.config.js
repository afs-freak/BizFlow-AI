
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],

  server: {
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:4000',
        ws: true
      },
      '/socket.io': {
        target: 'http://127.0.0.1:4000',
        ws: true
      }
    }
  },

  build: {
    outDir: 'dist',
    emptyOutDir: true
  },

  ssr: {
    noExternal: ['react-router-dom']
  }
});
