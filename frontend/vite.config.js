import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'path'

export default defineConfig({
  plugins: [react()],

  server: {
    host: '0.0.0.0',
    port: 5173,
    open: true,
    allowedHosts: true,

    proxy: {
      '/api': {
        target: 'http://localhost:8080',
        changeOrigin: true,
      },
    },

    watch: {
      // 不监听 node_modules 和构建产物
      ignored: ['**/node_modules/**', '**/dist/**'],
    },

  },

  optimizeDeps: {
    include: [
      'react',
      'react-dom',
      '@douyinfe/semi-ui',
      '@douyinfe/semi-icons'
    ],
    esbuildOptions: {
      target: 'es2020',
    },
  },

  build: {
    target: 'es2020',
    cssCodeSplit: true,
    sourcemap: false,
    minify: 'esbuild',
    reportCompressedSize: false,
    chunkSizeWarningLimit: 1500,
    rollupOptions: {
      output: {
        manualChunks: {
          'react-vendor': ['react', 'react-dom'],
          'semi-ui': ['@douyinfe/semi-ui'],
          'semi-icons': ['@douyinfe/semi-icons']
        },
      },
    },
  },

  css: {
    devSourcemap: false,
  },

  // ⚡️ 加快热重载
  clearScreen: false,
  esbuild: {
    jsx: 'automatic',
  },

  // ⚙️ 缓存优化
  cacheDir: 'node_modules/.vite_cache',
})
