import { resolve } from 'path'
import { Alias, defineConfig } from 'vite'
import { viteStaticCopy } from 'vite-plugin-static-copy'
import svgLoader from 'vite-svg-loader'
import { visualizer } from 'rollup-plugin-visualizer'
import vue from '@vitejs/plugin-vue'

export default defineConfig(({ command, mode }) => {
  const aliases: Alias[] = [
    { find: '@', replacement: resolve(__dirname, 'src') }
  ]
  if (command === 'serve') {
    aliases.push({
      find: /^@mlightcad\/(svg-renderer|three-renderer|cad-simple-viewer|cad-viewer)$/,
      replacement: resolve(__dirname, '../$1/src')
    })
    // Univer packages use non-standard sub-path imports that Vite can't resolve
    aliases.push({
      find: '@univerjs/preset-sheets-core/lib/index.css',
      replacement: resolve(__dirname, 'node_modules/@univerjs/preset-sheets-core/lib/index.css'),
    })
    aliases.push({
      find: '@univerjs/preset-sheets-core/locales/en-US',
      replacement: resolve(__dirname, 'node_modules/@univerjs/preset-sheets-core/lib/locales/en-US.js'),
    })
    aliases.push({
      find: '@univerjs/preset-sheets-core/locales/zh-CN',
      replacement: resolve(__dirname, 'node_modules/@univerjs/preset-sheets-core/lib/locales/zh-CN.js'),
    })
  }

  const plugins = [
    vue(),
    svgLoader(),
    viteStaticCopy({
      targets: [
        {
          src: './node_modules/@mlightcad/data-model/dist/dxf-parser-worker.js',
          dest: 'assets'
        },
        {
          src: './node_modules/@mlightcad/cad-simple-viewer/dist/*-worker.js',
          dest: 'assets'
        },
        {
          src: './node_modules/@thatopen/fragments/dist/Worker/worker.mjs',
          dest: 'assets'
        }
      ]
    })
  ]

  // Add conditional plugins
  if (mode === 'analyze') {
    plugins.push(visualizer())
  }

  return {
    base: './',
    resolve: {
      alias: aliases
    },
    server: {
      host: '0.0.0.0',
      port: 5173,
      hmr: {
        host: '192.168.3.2', // 强制指定 HMR 的客户端连接 IP 为你开发机的局域网 IP
      },
      proxy: {
        '/api': {
          // target: 'http://127.0.0.1:8120',
          target: 'http://test.api.maxi.com.cn',
          changeOrigin: true,
          rewrite: (path) => path.replace(/^\/api/, ''),
        },
        '/manager': {
          target: 'http://test.manager.maxi.com.cn',
          changeOrigin: true,
          rewrite: (path) => path.replace(/^\/manager/, ''),
        },
        '/ifc-api': {
          target: 'http://127.0.0.1:8008',
          changeOrigin: true,
          rewrite: (path) => path.replace(/^\/ifc-api/, ''),
        },
        '/qastreamapi': {
          target: 'http://58.211.165.130:18888',
          changeOrigin: true,
        },
      },
    },
    optimizeDeps: {
      force: command === 'serve', // Force re-optimization in dev mode to fix stale cache issues
      include: [
        'three',
        '@thatopen/components',
        '@thatopen/fragments',
      ]
    },
    build: {
      outDir: 'dist',
      modulePreload: false,
      minify: true,
      rollupOptions: {
        // Main entry point for the app
        input: {
          main: resolve(__dirname, 'index.html')
        }
      }
    },
    plugins: plugins
  }
})
