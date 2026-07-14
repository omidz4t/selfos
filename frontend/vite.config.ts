import { defineConfig } from 'vite'
import { devtools } from '@tanstack/devtools-vite'

import { tanstackStart } from '@tanstack/react-start/plugin/vite'

import viteReact from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// Prefer 127.0.0.1 — `localhost` can resolve to ::1 while the API binds IPv4 only.
const backendUrl = process.env.BACKEND_URL ?? 'http://127.0.0.1:8070'
const frontendPort = Number(process.env.FRONTEND_PORT) || 8071
const selfosDemo =
  process.env.VITE_SELFOS_DEMO ?? process.env.SELFOS_DEMO ?? ''
const selfosDemoWasm =
  process.env.VITE_SELFOS_DEMO_WASM ?? process.env.SELFOS_DEMO_WASM ?? ''

/** Normalize Vite `base` (must end with `/`). Used for GitHub Pages project sites. */
function normalizeBasePath(raw: string | undefined): string {
  if (!raw || raw === '/') return '/'
  const withLeading = raw.startsWith('/') ? raw : `/${raw}`
  return withLeading.endsWith('/') ? withLeading : `${withLeading}/`
}

const base = normalizeBasePath(
  process.env.BASE_PATH ?? process.env.VITE_BASE_PATH,
)

const config = defineConfig(({ command }) => ({
  base,
  define: {
    'import.meta.env.VITE_BACKEND_URL': JSON.stringify(
      command === 'serve' ? backendUrl : '',
    ),
    'import.meta.env.VITE_SELFOS_DEMO': JSON.stringify(
      selfosDemo === '1' || selfosDemo === 'true' ? '1' : '',
    ),
    'import.meta.env.VITE_SELFOS_DEMO_WASM': JSON.stringify(
      selfosDemoWasm === '1' || selfosDemoWasm === 'true' ? '1' : '',
    ),
  },
  resolve: {
    dedupe: ['react', 'react-dom'],
    tsconfigPaths: true,
  },
  optimizeDeps: {
    include: [
      'leaflet',
      'react-leaflet',
      '@xterm/xterm',
      '@xterm/addon-fit',
      'monaco-editor',
      '@monaco-editor/react',
    ],
  },
  worker: {
    format: 'es',
  },
  plugins: [
    devtools(),
    tailwindcss(),
    tanstackStart({
      spa:
        command === 'build'
          ? {
              enabled: true,
              prerender: {
                outputPath: '/index.html',
              },
            }
          : undefined,
    }),
    viteReact(),
  ],
  build: {
    // Main route bundle includes dashboard + entity detail; split later if needed.
    chunkSizeWarningLimit: 1500,
  },
  server: {
    host: true,
    port: frontendPort,
    strictPort: true,
    proxy: {
      '/api': backendUrl,
      '/api-docs': backendUrl,
      '/health': backendUrl,
      '/ws': {
        target: backendUrl,
        ws: true,
        changeOrigin: true,
      },
      '/swagger-ui': {
        target: backendUrl,
        changeOrigin: true,
      },
    },
  },
}))

export default config