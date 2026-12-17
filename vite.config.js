import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, loadEnv } from 'vite';
import { handleNotifyRequest } from './server/notifyHandler.js';

const ROOT_DIR = path.dirname(fileURLToPath(import.meta.url));

function localNotifyApiPlugin(env) {
  return {
    name: 'local-notify-api',
    configureServer(server) {
      server.middlewares.use('/api/notify', async (req, res) => {
        let rawBody = '';
        if (req.method === 'POST') {
          rawBody = await new Promise((resolve) => {
            let data = '';
            req.on('data', (chunk) => {
              data += chunk;
              if (data.length > 1024) resolve(data);
            });
            req.on('end', () => resolve(data));
            req.on('error', () => resolve(''));
          });
        }

        const result = await handleNotifyRequest({
          method: req.method,
          headers: req.headers || {},
          rawBody,
          env: {
            RESEND_API_KEY: env.RESEND_API_KEY || process.env.RESEND_API_KEY,
            NOTIFY_TO_EMAIL: env.NOTIFY_TO_EMAIL || process.env.NOTIFY_TO_EMAIL,
            NOTIFY_FROM_EMAIL: env.NOTIFY_FROM_EMAIL || process.env.NOTIFY_FROM_EMAIL,
          },
        });

        console.log(`[api/notify] ${req.method} -> ${result.status}`);
        res.statusCode = result.status;
        for (const [k, v] of Object.entries(result.headers)) {
          res.setHeader(k, v);
        }
        res.end(JSON.stringify(result.body));
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  const serverEnv = loadEnv(mode, ROOT_DIR, '');
  return {
    plugins: [localNotifyApiPlugin(serverEnv)],
  };
});
