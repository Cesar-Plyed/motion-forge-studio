import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import type { IncomingMessage, ServerResponse } from 'node:http';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { detectProject, readLocalFile, writeLocalFile } from './scripts/fsEngine.mjs';

const host = process.env.TAURI_DEV_HOST;

interface McpCommandEntry {
  id: string;
  tool: string;
  args: Record<string, unknown>;
  createdAt: number;
}

interface McpResultEntry {
  ok: boolean;
  result?: unknown;
  error?: string;
}

let liveStudioState: Record<string, unknown> | null = null;
let liveStateUpdatedAt = 0;
const pendingCommands: McpCommandEntry[] = [];
const completedResults = new Map<string, McpResultEntry>();

async function readJsonBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
  }
  const raw = Buffer.concat(chunks).toString('utf-8');
  return raw ? JSON.parse(raw) : {};
}

function sendJson(res: ServerResponse, status: number, data: unknown) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(data));
}

function localFsAndMcpPlugin(): Plugin {
  return {
    name: 'motionforge-local-fs-and-mcp-bridge',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (!req.url?.startsWith('/api/fs/') && !req.url?.startsWith('/api/mcp/')) {
          return next();
        }

        // Otra página web abierta en el navegador no puede usar estos endpoints.
        const origin = req.headers.origin;
        if (origin && origin.replace(/^\w+:\/\//, '') !== req.headers.host) {
          return sendJson(res, 403, { error: 'Origen no permitido' });
        }

        try {
          // Local FS endpoints
          if (req.url.startsWith('/api/fs/')) {
            const body = await readJsonBody(req);
            if (req.url === '/api/fs/dirs' && req.method === 'POST') {
              const at = path.resolve(String(body.dirPath || os.homedir()));
              const entries = await fs.readdir(at, { withFileTypes: true });
              const dirs = entries.filter((e) => e.isDirectory() && !e.name.startsWith('.') && e.name !== 'node_modules');
              return sendJson(res, 200, { path: at, parent: path.dirname(at), dirs: dirs.map((e) => e.name).sort() });
            }
            if (req.url === '/api/fs/detect' && req.method === 'POST') {
              const dirPath = String(body.dirPath ?? '');
              if (!dirPath) return sendJson(res, 400, { error: 'Falta dirPath' });
              const info = await detectProject(dirPath);
              return sendJson(res, 200, info);
            }
            if (req.url === '/api/fs/read' && req.method === 'POST') {
              const data = await readLocalFile(String(body.filePath ?? ''));
              return sendJson(res, 200, data);
            }
            if (req.url === '/api/fs/write' && req.method === 'POST') {
              const data = await writeLocalFile(String(body.filePath ?? ''), String(body.content ?? ''), String(body.encoding ?? ''));
              return sendJson(res, 200, data);
            }
            return sendJson(res, 404, { error: 'Endpoint FS no encontrado' });
          }

          // Live MCP Bridge endpoints (connects mcp-server/index.mjs with live UI)
          if (req.url === '/api/mcp/health' && req.method === 'GET') {
            const uiConnected = Date.now() - liveStateUpdatedAt < 4000 && liveStudioState !== null;
            return sendJson(res, 200, { ok: true, uiConnected, updatedAt: liveStateUpdatedAt });
          }

          if (req.url === '/api/mcp/state' && req.method === 'GET') {
            const uiConnected = Date.now() - liveStateUpdatedAt < 4000 && liveStudioState !== null;
            return sendJson(res, 200, { uiConnected, state: liveStudioState });
          }

          if (req.url === '/api/mcp/state' && req.method === 'POST') {
            const body = await readJsonBody(req);
            liveStudioState = body;
            liveStateUpdatedAt = Date.now();
            return sendJson(res, 200, { ok: true, pendingCount: pendingCommands.length });
          }

          if (req.url === '/api/mcp/poll' && req.method === 'GET') {
            const batch = pendingCommands.splice(0, pendingCommands.length);
            return sendJson(res, 200, { commands: batch });
          }

          if (req.url === '/api/mcp/result' && req.method === 'POST') {
            const body = await readJsonBody(req);
            const id = String(body.id ?? '');
            if (id) {
              completedResults.set(id, {
                ok: Boolean(body.ok),
                result: body.result,
                error: body.error ? String(body.error) : undefined,
              });
            }
            return sendJson(res, 200, { ok: true });
          }

          if (req.url === '/api/mcp/command' && req.method === 'POST') {
            const uiConnected = Date.now() - liveStateUpdatedAt < 4000 && liveStudioState !== null;
            if (!uiConnected) {
              return sendJson(res, 503, { error: 'UI_OFFLINE' });
            }
            const body = await readJsonBody(req);
            const id = `cmd-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
            pendingCommands.push({
              id,
              tool: String(body.tool ?? ''),
              args: (body.args as Record<string, unknown>) ?? {},
              createdAt: Date.now(),
            });

            // Wait up to 4.5 seconds for the live UI to execute and report back
            const deadline = Date.now() + 4500;
            while (Date.now() < deadline) {
              const found = completedResults.get(id);
              if (found) {
                completedResults.delete(id);
                return sendJson(res, found.ok ? 200 : 400, found);
              }
              await new Promise((r) => setTimeout(r, 40));
            }
            return sendJson(res, 504, { error: 'Timeout esperando respuesta del lienzo activo.' });
          }

          return sendJson(res, 404, { error: 'Endpoint MCP no encontrado' });
        } catch (err) {
          const message = err instanceof Error ? err.message : 'Error interno en bridge';
          return sendJson(res, 500, { error: message });
        }
      });
    },
  };
}

export default defineConfig({
  clearScreen: false,
  plugins: [react(), localFsAndMcpPlugin()],
  envPrefix: ['VITE_', 'TAURI_ENV_*'],
  server: {
    port: 5173,
    strictPort: true,
    host: host || false,
    hmr: host
      ? {
          protocol: 'ws',
          host,
          port: 1421,
        }
      : undefined,
    watch: {
      ignored: ['**/src-tauri/**', '**/.motionforge-mcp-state.json'],
    },
  },
});
