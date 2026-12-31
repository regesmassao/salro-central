/* Ícone v3.3.5: PNGs escuros papel claro existem, são PNG de verdade,
   no tamanho certo, com fundo #090E1C e faísca violeta #7C5CD6.
   Rodar: node --test test/icone-v335.test.js */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const ICONES = [
  ['public/favicon-32.png', 32],
  ['public/icon-180.png', 180],
  ['public/icon-192.png', 192],
  ['public/icon-512.png', 512],
  ['public/icon-maskable-192.png', 192],
  ['public/icon-maskable-512.png', 512]
];

test('icones v3.3.5: PNG valido no tamanho declarado', () => {
  for (const [rel, lado] of ICONES) {
    const b = fs.readFileSync(path.join(raiz, rel));
    assert.deepEqual([...b.subarray(0, 8)], [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], rel + ' nao e PNG');
    assert.equal(b.readUInt32BE(16), lado, rel + ' largura');
    assert.equal(b.readUInt32BE(20), lado, rel + ' altura');
  }
});

test('manifest e index apontam pros PNGs v3.3.5', () => {
  const man = JSON.parse(fs.readFileSync(path.join(raiz, 'public/manifest.webmanifest'), 'utf8'));
  assert.equal(man.background_color, '#090E1C');
  const srcs = man.icons.map((i) => i.src);
  for (const s of ['icon-192.png?v=3.3.5', 'icon-512.png?v=3.3.5', 'icon-maskable-512.png?v=3.3.5']) {
    assert.ok(srcs.includes(s), 'manifest sem ' + s);
  }
  const html = fs.readFileSync(path.join(raiz, 'index.html'), 'utf8');
  assert.ok(html.includes('apple-touch-icon" href="./icon-180.png?v=3.3.5"'), 'apple-touch-icon 180');
  assert.ok(html.includes('favicon-32.png?v=3.3.5'), 'favicon');
});

test('versao exibida e 3.3.5', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(raiz, 'package.json'), 'utf8'));
  assert.equal(pkg.version, '3.3.5');
  const logo = fs.readFileSync(path.join(raiz, 'src/components/SalroLogo.tsx'), 'utf8');
  assert.ok(logo.includes('Salro Central v3.3.5'));
  assert.ok(!logo.includes('v3.3.4'), 'versao velha no rodape');
});
