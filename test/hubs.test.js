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
    const limpo = r.split('?')[0].split('#')[0].replace(/^\.?\//, '');
    if (!limpo) continue;
    assert.ok(existe(limpo) || existe(path.join('public', limpo)), 'index aponta pra arquivo que nao existe: ' + r);
  }
});

test('hubs: icones do manifest existem em public/', () => {
  const man = JSON.parse(fs.readFileSync(path.join(raiz, 'public/manifest.webmanifest'), 'utf8'));
  for (const ic of man.icons || []) {
    const limpo = String(ic.src).split('?')[0].replace(/^\.?\//, '');
    if (/^(https?:|data:)/.test(limpo)) continue;
    assert.ok(existe(path.join('public', limpo)), 'icone do manifest nao existe: ' + ic.src);
  }
});
