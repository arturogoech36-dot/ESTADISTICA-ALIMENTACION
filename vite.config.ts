import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: ['icon.svg', 'apple-touch-icon.png'],
        manifest: {
          name: 'INVENTARIO ESTADISTICO UNIDAD ALIMENTACION',
          short_name: 'InventarioHAH',
          description: 'Sistema de Registro e Inventario Estadístico Unidad Alimentación HAH (Hospital Alto Hospicio). Responsable: Arturo Gómez Echegoyen (Bodega Tránsito).',
          theme_color: '#0D1526',
          background_color: '#0D1526',
          display: 'standalone',
          orientation: 'any',
          id: '/',
          start_url: '/',
          scope: '/',
          categories: ['medical', 'productivity', 'business'],
          icons: [
            {
              src: '/pwa-192x192.png',
              sizes: '192x192',
              type: 'image/png',
            },
            {
              src: '/pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png',
            },
            {
              src: '/pwa-maskable-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        devOptions: {
          enabled: false,
        },
        workbox: {
          globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2}'],
          navigateFallbackDenylist: [/^\/api\//],
        },
      }),
      {
        name: 'disable-hmr-websocket',
        apply: 'serve',
        enforce: 'post',
        transform(code, id) {
          if (id.includes('vite/dist/client/client.mjs')) {
            return code
              .replace(
                'transport.connect(createHMRHandler(handleMessage));',
                '/* HMR disabled: WebSocket connection skipped */'
              )
              .replace(
                'throw new Error("send was called before connect");',
                'return; /* HMR disabled */'
              )
              .replace(
                'throw new Error("invoke was called before connect");',
                'return; /* HMR disabled */'
              );
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR and WS are disabled in AI Studio environment to prevent WebSocket closed errors
      hmr: false,
      ws: false,
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
