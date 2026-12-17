import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

// Конфигурация сборки: PWA + офлайн-кеш, бандл Phaser выносим в отдельный чанк
export default defineConfig({
  base: './',
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg', 'icon-192.png', 'icon-512.png'],
      manifest: {
        name: 'UFO: Enemy Unknown — Ремастер',
        short_name: 'UFO Remaster',
        description: 'Изометрический ремастер UFO: Enemy Unknown на русском языке',
        lang: 'ru',
        theme_color: '#0b1a12',
        background_color: '#050a07',
        display: 'fullscreen',
        orientation: 'landscape',
        start_url: './',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
        ]
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,json,png,svg,woff2}'],
        maximumFileSizeToCacheInBytes: 12 * 1024 * 1024,
        navigateFallback: 'index.html'
      }
    })
  ],
  build: {
    target: 'es2020',
    chunkSizeWarningLimit: 3000,
    rollupOptions: {
      output: {
        manualChunks: { phaser: ['phaser'] }
      }
    }
  },
  // allowedHosts нужен, чтобы приложение открывалось через прокси рабочего окружения
  server: { host: '0.0.0.0', port: 12000, strictPort: true, allowedHosts: true },
  preview: { host: '0.0.0.0', port: 12001, strictPort: true, allowedHosts: true },
  test: {
    globals: true,
    environment: 'jsdom',
    include: ['tests/unit/**/*.test.{ts,tsx}'],
    setupFiles: ['./tests/setup.ts']
  }
} as any);
