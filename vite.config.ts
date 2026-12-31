import path from 'node:path';
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
/* Ícones PNG v3.3.5 (#7): o conector GitHub só sobe texto UTF-8 e corrompe
   PNG binário (conferido por sha256), e o app não tem permissão de
   workflows. A fonte dos PNGs fica em icones/*.b64 (nome + sha256 +
   base64); este plugin decodifica, confere o sha256 e emite os PNGs na
   raiz do dist (favicon-32, icon-180/192/512, maskable) a cada build.
   No dev, serve os mesmos PNGs por middleware. */
function iconesPng() {
  const ler = () => {
    const dir = path.resolve(__dirname, './icones');
    const saida = new Map();
    for (const nome of fs.readdirSync(dir).filter((n) => n.endsWith('.b64')).sort()) {
      const linhas = fs.readFileSync(path.join(dir, nome), 'utf8').split('\n').filter(Boolean);
      for (let i = 0; i < linhas.length; i += 2) {
        const [arquivo, sha] = linhas[i].split(' ');
        const dados = Buffer.from(linhas[i + 1], 'base64');
        const real = createHash('sha256').update(dados).digest('hex');
        if (real !== sha) throw new Error('sha256 do icone nao bate: ' + arquivo);
        saida.set(arquivo, dados);
      }
    }
    return saida;
  };
  return {
    name: 'salro-icones-png',
    generateBundle() {
      for (const [arquivo, dados] of ler()) {
        this.emitFile({ type: 'asset', fileName: arquivo, source: dados });
      }
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const nome = (req.url || '').split('?')[0].replace(/^\//, '');
        const dados = ler().get(nome);
        if (!dados) return next();
        res.setHeader('Content-Type', 'image/png');
        res.end(dados);
      });
    }
  };
}


export default defineConfig(({ command }) => ({
  base: command === 'build' ? './' : '/',
  plugins: [react(), tailwindcss(), iconesPng()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src')
    }
  },
  server: {
    host: '0.0.0.0',
    port: 3000,
    allowedHosts: true
  },
  preview: {
    host: '0.0.0.0',
    port: 3000
  }
}));
