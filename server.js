import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';
const DIST_DIR = path.join(__dirname, 'dist');

app.disable('x-powered-by');

app.get('/health', (_req, res) => {
  res.status(200).json({ ok: true });
});

app.use(express.static(DIST_DIR));

app.use((req, res, next) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.status(405).end();
    return;
  }
  if (!path.extname(req.path)) {
    res.sendFile(path.join(DIST_DIR, 'index.html'));
    return;
  }
  next();
});

app.listen(PORT, HOST, () => {
  process.stdout.write(`Salro Central listening on http://${HOST}:${PORT}\n`);
});
