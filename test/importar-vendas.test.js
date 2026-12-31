'use strict';
/* Importar Vendas v3.3.8 (issue #14): mesma origem/aparelho, so campos
   vazios, sem sobrescrever, sem mostrar/logar valor. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const raiz = path.join(__dirname, '..');
const ler = (p) => fs.readFileSync(path.join(raiz, p), 'utf8');

test('storage importa ven-driveUrl/ven-driveKey so para vazio', () => {
  const s = ler('src/lib/storage.ts');
  assert.match(s, /importVendasConnectionFromSameOrigin/);
  assert.match(s, /store\.getRaw\('ven-driveUrl'/);
  assert.match(s, /store\.getRaw\('ven-driveKey'/);
  assert.match(s, /if \(!urlAtual && urlVendas\)/);
  assert.match(s, /if \(!keyAtual && keyVendas\)/);
  assert.doesNotMatch(s, /console\./);
});

test('App importa ao abrir e avisa sem mostrar valor', () => {
  const a = ler('src/App.tsx');
  assert.match(a, /importVendasConnectionFromSameOrigin\(\)/);
  assert.match(a, /Conexão do Vendas importada deste aparelho\./);
});

test('versao/cache v3.3.8', () => {
  assert.match(ler('package.json'), /"version": "3\.3\.8"/);
  assert.match(ler('public/sw.js'), /salro-central-v3-3-8/);
});
