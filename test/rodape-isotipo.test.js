import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createHash } from 'node:crypto';

const ler = (p) => fs.readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const logo = ler('src/components/SalroLogo.tsx');
const rodape = logo.slice(logo.indexOf('export function SalroFooter'));

test('rodapé usa o isotipo oficial sozinho, sem Salro ao lado', () => {
  assert.ok(rodape.includes('/salro-central/salro-mark-light.png?v=3.3.16'));
  assert.ok(!rodape.includes('SalroIsotype'), 'árvore desenhada fora do rodapé');
  assert.ok(!rodape.includes('>Salro <'), 'sem wordmark ao lado do isotipo');
  assert.ok(rodape.includes('Valorizando cada momento.'));
  assert.ok(rodape.includes('Salro Central v3.3.16'));
  assert.ok(rodape.includes('#7C5CD6'), 'violeta Central só detalhe');
});

test('frase só no rodapé (fora da tela de entrada)', () => {
  assert.ok(!ler('src/components/AuthGate.tsx').includes('Valorizando cada momento'));
});

test('asset oficial confere sha256 do Manual', () => {
  const linhas = ler('icones/isotipo-rodape-v3315.b64').split('\n').filter(Boolean);
  const [nome, sha] = linhas[0].split(' ');
  assert.equal(nome, 'salro-mark-light.png');
  assert.equal(sha, 'c615c3afaac09c8493f08a4248f5be8e472831f8a6f2ca6d7e7322ee9e2864a0');
  const dados = Buffer.from(linhas[1], 'base64');
  assert.equal(createHash('sha256').update(dados).digest('hex'), sha);
});

test('versão 3.3.16 em package, SW, manual e STATUS', () => {
  assert.equal(JSON.parse(ler('package.json')).version, '3.3.16');
  assert.ok(ler('public/sw.js').includes('salro-central-v3-3-16'));
  assert.ok(ler('public/sw.js').includes('/salro-central/salro-mark-light.png'));
  assert.ok(ler('manual-dos-apps-central.md').includes('Central v3.3.16'));
  assert.ok(ler('STATUS.md').includes('v3.3.16'));
  assert.ok(ler('index.html').includes('?v=3.3.16'));
});
