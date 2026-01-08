import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { NodeGlobalsPolyfillPlugin } from '@esbuild-plugins/node-globals-polyfill';
import nodePolyfills from 'rollup-plugin-polyfill-node';
import { nodePolyfills as np } from 'vite-plugin-node-polyfills';
import mkcert from 'vite-plugin-mkcert';
import * as fs from 'fs';
import * as path from 'path';
import * as http from 'http';

// Path to the local runtime workflows directory
// This is relative to the monorepo root (logic-apps-mc)
const LOCAL_RUNTIME_WORKFLOWS_DIR = path.resolve(__dirname, '../../../BPM/tools/devtools/be-runtime-local/workflows');

// https://vitejs.dev/config/
export default defineConfig({
  resolve: {
    alias: [
      {
        find: '~@xyflow/react',
        replacement: '@xyflow/react',
      },
    ],
  },
  plugins: [
    react(),
    NodeGlobalsPolyfillPlugin({
      process: true,
      buffer: true,
    }),
    np(),
    mkcert(),
    // Custom plugin to serve workflow files from local runtime directory
    {
      name: 'local-runtime-workflows',
      configureServer(server) {
        server.middlewares.use((req, res, next) => {
          // Handle workflow definition requests: /localWorkflows/{workflowName}/workflow.json
          if (req.url?.startsWith('/localWorkflows/')) {
            const match = req.url.match(/^\/localWorkflows\/([^/]+)\/workflow\.json/);
            if (match) {
              const workflowName = match[1];
              const workflowPath = path.join(LOCAL_RUNTIME_WORKFLOWS_DIR, workflowName, 'workflow.json');

              if (fs.existsSync(workflowPath)) {
                const content = fs.readFileSync(workflowPath, 'utf-8');
                res.setHeader('Content-Type', 'application/json');
                res.setHeader('Access-Control-Allow-Origin', '*');
                res.end(content);
                return;
              }
              res.statusCode = 404;
              res.end(JSON.stringify({ error: `Workflow not found: ${workflowName}` }));
              return;
            }

            // Handle connections.json request
            const connectionsMatch = req.url.match(/^\/localWorkflows\/connections\.json/);
            if (connectionsMatch) {
              const connectionsPath = path.join(LOCAL_RUNTIME_WORKFLOWS_DIR, '..', 'connections.json');
              if (fs.existsSync(connectionsPath)) {
                const content = fs.readFileSync(connectionsPath, 'utf-8');
                res.setHeader('Content-Type', 'application/json');
                res.setHeader('Access-Control-Allow-Origin', '*');
                res.end(content);
                return;
              }
              res.setHeader('Content-Type', 'application/json');
              res.end('{}');
              return;
            }
          }

          // Handle local runtime proxy: /localRuntime/{port}/... -> http://127.0.0.1:{port}/...
          if (req.url?.startsWith('/localRuntime/')) {
            // Check if URL has port prefix: /localRuntime/{port}/...
            const portMatch = req.url.match(/^\/localRuntime\/(\d+)(\/.*)/);
            let targetPort = 7071;
            let targetPath = req.url.replace(/^\/localRuntime/, '');

            if (portMatch) {
              targetPort = Number.parseInt(portMatch[1], 10);
              targetPath = portMatch[2];
            }

            console.log(`[Proxy] ${req.method} ${req.url} -> http://127.0.0.1:${targetPort}${targetPath}`);

            const proxyReq = http.request(
              {
                hostname: '127.0.0.1',
                port: targetPort,
                path: targetPath,
                method: req.method,
                headers: {
                  ...req.headers,
                  host: `127.0.0.1:${targetPort}`,
                },
              },
              (proxyRes: any) => {
                res.writeHead(proxyRes.statusCode, proxyRes.headers);
                proxyRes.pipe(res);
              }
            );

            proxyReq.on('error', (err: any) => {
              console.error('[Proxy] Error:', err.message);
              res.statusCode = 502;
              res.end(JSON.stringify({ error: `Failed to connect to runtime on port ${targetPort}` }));
            });

            req.pipe(proxyReq);
            return;
          }

          next();
        });
      },
    },
  ],
  server: {
    port: 4200,
    proxy: {
      '/templatesLocalProxy': {
        target: 'https://priti-cxf4h5cpcteue4az.b02.azurefd.net',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/templatesLocalProxy/, ''),
        secure: false, // Optional: skip SSL validation in dev
      },
      // Note: /localRuntime/{port}/... proxy is handled by the local-runtime-workflows plugin above
    },
  },
  define: {
    global: 'globalThis',
    'process.env': {},
  },
  build: {
    // sourcemap: true,
    minify: false,
    rollupOptions: {
      plugins: [nodePolyfills()],
      //external: ['react', 'react-dom', '@tanstack/react-query', '@tanstack/react-query-devtools'],
    },
  },
  optimizeDeps: {
    exclude: ['node_modules/.cache'],
  },
});
