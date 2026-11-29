import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import basicSsl from '@vitejs/plugin-basic-ssl'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  
  const enableSsl = env.VITE_SSL !== 'false' && process.env.VITE_SSL !== 'false'
  
  const plugins = [
    ...(enableSsl ? [basicSsl()] : []),
    react(),
    VitePWA({
        registerType: 'autoUpdate',
        workbox: {
          clientsClaim: true,
          skipWaiting: true,
          cleanupOutdatedCaches: true,
          // Never precache JS/CSS chunks — always fetch fresh from server
          // This prevents stale bundle problem after Railway redeploys
          globPatterns: ['**/*.{html,ico,svg,png,woff,woff2}'],
          runtimeCaching: [],
          navigateFallback: null,
        },
        includeAssets: ['favicon.svg', 'kr-logo.png', 'bg-image.png'],
        manifest: {
          name: 'GioTag Egg Counter',
          short_name: 'GioTag',
          description: 'Secure Evidence Management and AI Egg Detection',
          theme_color: '#ffffff',
          background_color: '#f8fafc',
          display: 'standalone',
          icons: [
            {
              src: 'kr-logo.png',
              sizes: '192x192',
              type: 'image/png'
            },
            {
              src: 'kr-logo.png',
              sizes: '512x512',
              type: 'image/png'
            }
          ]
        }
      })
  ]

  return {
    plugins,
    server: {
      host: true,
      port: 5173,
      proxy: {
        '/api': {
          target: env.VITE_API_URL || 'http://127.0.0.1:8000',
          changeOrigin: true,
          ws: true,
          timeout: 600000,
          proxyTimeout: 600000,
        },
        '/uploads': {
          target: env.VITE_API_URL || 'http://127.0.0.1:8000',
          changeOrigin: true,
          timeout: 600000,
          proxyTimeout: 600000,
        },
      },
    },
  }
})
