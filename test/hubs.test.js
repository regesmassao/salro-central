/* Teste de hubs: os arquivos centrais do app React + Vite que tudo aponta.
   Se um hub some/renomeia, o app quebra inteiro — este teste pega antes.
   Rodar: node --test test/hubs.test.js */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const raiz = path.join(__dirname, '..');
const HUBS = [
  'index.html',
  'vite.config.ts',
  'src/main.tsx',
  'src/App.tsx',
  'src/index.css',
  'public/manifest.webmanifest',
  'public/icon.svg'
];
const existe = (p) => fs.existsSync(path.join(raiz, p));

test('hubs Central: arquivos centrais existem e nao estao vazios', () => {
  for (const h of HUBS) {
    assert.ok(existe(h), 'hub sumiu: ' + h);
    assert.ok(fs.statSync(path.join(raiz, h)).size > 0, 'hub vazio: ' + h);
  }
});

test('hubs: toda referencia local do index.html resolve', () => {
  const html = fs.readFileSync(path.join(raiz, 'index.html'), 'utf8');
  const refs = [...html.matchAll(/(?:href|src)="([^"]+)"/g)].map((m) => m[1]);
  for (const r of refs) {
    if (/^(https?:|data:|#|mailto:|tel:|shortcuts:)/.test(r)) continue;
    const limpo = r.split('?')[0].split('#')[0].replace(/^\/salro-central\//, '').replace(/^\.?\//, '');
    if (!limpo) continue;
    const fontesIdx = fs.existsSync(path.join(raiz, 'icones'))
      ? fs.readdirSync(path.join(raiz, 'icones')).filter((n) => n.endsWith('.b64'))
          .flatMap((n) => fs.readFileSync(path.join(raiz, 'icones', n), 'utf8').split('\n'))
      : [];
    assert.ok(existe(limpo) || existe(path.join('public', limpo)) || fontesIdx.some((l) => l.startsWith(limpo + ' ')), 'index aponta pra arquivo que nao existe: ' + r);
  }
});

test('hubs: icones do manifest existem em public/ ou na fonte icones/', () => {
  // PNG binario nao sobe pelo conector GitHub: a fonte fica em icones/*.b64
  // e o plugin do vite.config.ts emite o PNG no dist a cada build (v3.3.5).
  const man = JSON.parse(fs.readFileSync(path.join(raiz, 'public/manifest.webmanifest'), 'utf8'));
  const fontes = fs.existsSync(path.join(raiz, 'icones'))
    ? fs.readdirSync(path.join(raiz, 'icones')).filter((n) => n.endsWith('.b64'))
        .flatMap((n) => fs.readFileSync(path.join(raiz, 'icones', n), 'utf8').split('\n'))
    : [];
  for (const ic of man.icons || []) {
    const limpo = String(ic.src).split('?')[0].replace(/^\/salro-central\//, '').replace(/^\.?\//, '');
    if (/^(https?:|data:)/.test(limpo)) continue;
    const naFonte = fontes.some((l) => l.startsWith(limpo + ' '));
    assert.ok(existe(path.join('public', limpo)) || naFonte, 'icone do manifest nao existe: ' + ic.src);
  }
});
