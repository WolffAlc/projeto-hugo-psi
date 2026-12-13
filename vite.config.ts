import type { IncomingMessage, ServerResponse } from 'node:http';
import path from 'node:path';
import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

function readRequestBody(req: IncomingMessage): Promise<unknown> {
  return new Promise((resolve) => {
    const chunks: Buffer[] = [];
    req.on('data', (chunk: Buffer) => chunks.push(chunk));
    req.on('end', () => {
      if (chunks.length === 0) {
        resolve({});
        return;
      }
      const raw = Buffer.concat(chunks).toString('utf8');
      try {
        resolve(JSON.parse(raw));
      } catch {
        resolve({});
      }
    });
    req.on('error', () => resolve({}));
  });
}

function vercelApiDevBridge(): Plugin {
  return {
    name: 'vercel-api-dev-bridge',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (!req.url || !req.url.startsWith('/api/')) {
          next();
          return;
        }

        const urlObj = new URL(req.url, 'http://localhost');
        const routeName = urlObj.pathname.replace(/^\/api\//, '').replace(/\/$/, '');
        const allowedRoutes = new Set([
          'public-state',
          'appointments',
          'appointments-manage',
          'contact',
          'admin-auth',
          'admin-data',
          'payments-create',
          'payments-webhook',
        ]);

        if (!allowedRoutes.has(routeName)) {
          res.statusCode = 404;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ error: 'API_ROUTE_NOT_FOUND' }));
          return;
        }

        try {
          const body =
            req.method && ['POST', 'PATCH', 'PUT', 'DELETE'].includes(req.method)
              ? await readRequestBody(req)
              : {};

          const query: Record<string, string> = {};
          urlObj.searchParams.forEach((value, key) => {
            query[key] = value;
          });

          const reqAdapter = Object.assign(req, { body, query });
          const resAdapter = createResAdapter(res);

          const modulePath = path.resolve(process.cwd(), 'api', `${routeName}.ts`);
          const mod = await server.ssrLoadModule(modulePath);
          await mod.default(reqAdapter, resAdapter);
        } catch (err) {
          console.error('[Vite API Bridge Error]', err);
          if (!res.writableEnded) {
            res.statusCode = 500;
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ error: 'DEV_API_BRIDGE_ERROR' }));
          }
        }
      });
    },
  };
}

function createResAdapter(res: ServerResponse) {
  const adapter = {
    status(code: number) {
      res.statusCode = code;
      return adapter;
    },
    setHeader(name: string, value: string | number | readonly string[]) {
      res.setHeader(name, value);
      return adapter;
    },
    json(payload: unknown) {
      if (!res.headersSent) {
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
      }
      res.end(JSON.stringify(payload));
      return adapter;
    },
    send(payload: unknown) {
      if (typeof payload === 'object' && payload !== null) {
        return adapter.json(payload);
      }
      res.end(String(payload ?? ''));
      return adapter;
    },
  };
  return adapter;
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  for (const [key, value] of Object.entries(env)) {
    if (process.env[key] === undefined) {
      process.env[key] = value;
    }
  }

  return {
    plugins: [react(), vercelApiDevBridge()],
  };
});
