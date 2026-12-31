/* Login só na primeira vez (2026-12-31, issue #11): sessão validada é
   honrada offline/erro transitório, 401 limpa o token, manifest/index
   absolutos para a Tela de Início e SW network-first same-origin.
   Rodar: node --test test/login-persistente.test.js */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const raiz = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const ler = (p) => fs.readFileSync(path.join(raiz, p), 'utf8');

test('sessão: liberados lembrados, rede honra validada, 401 limpa token', () => {
  const a = ler('src/components/AuthGate.tsx');
  assert.match(a, /liberados/);
  assert.match(a, /tipo: 'rede'/);
  assert.match(a, /res\.tipo === 'rede' && Array\.isArray\(conta!\.liberados\)/);
  assert.match(a, /res\.tipo === 'sessao'\) limparToken\(\)/);
  assert.match(a, /navigator\.storage\?\.\persist/);
  assert.doesNotMatch(a, /console\./);
  assert.doesNotMatch(a, /localStorage\.setItem\([^)]*senha/);
});

test('manifest absoluto: id/start_url/scope/ícones em /salro-central/', () => {
  const man = JSON.parse(ler('public/manifest.webmanifest'));
  assert.equal(man.id, '/salro-central/');
  assert.equal(man.start_url, '/salro-central/');
  assert.equal(man.scope, '/salro-central/');
  for (const ic of man.icons) assert.match(ic.src, /^\/salro-central\/icon[-\w.]*\?v=3\.3\.13$/);
  const html = ler('index.html');
  assert.match(html, /href="\/salro-central\/manifest\.webmanifest\?v=3\.3\.13"/);
  assert.match(html, /href="\/salro-central\/icon-180\.png\?v=3\.3\.13"/);
  assert.match(html, /apple-mobile-web-app-title" content="Salro Central"/);
});

test('SW registrado no escopo absoluto, network-first, sem cross-origin', () => {
  const main = ler('src/main.tsx');
  assert.match(main, /register\(prod \? '\/salro-central\/sw\.js'/);
  assert.match(main, /scope: '\/salro-central\/'/);
  const sw = ler('public/sw.js');
  assert.match(sw, /salro-central-v3-3-13/);
  assert.match(sw, /origin !== self\.location\.origin/);
  assert.match(sw, /method !== 'GET'/);
});

test('versão 3.3.13', () => {
  assert.equal(JSON.parse(ler('package.json')).version, '3.3.13');
  assert.match(ler('src/components/SalroLogo.tsx'), /Salro Central v3\.3\.13/);
});
