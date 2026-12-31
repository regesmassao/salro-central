import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const ler = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

test('campo brapi mascarado com olho e copiar em Conexões', () => {
  const s = ler('src/components/Sheets.tsx');
  assert.match(s, /Cotações automáticas \(brapi\.dev\)/);
  assert.match(s, /<SecretInput\s+id="conn-chave-brapi"\s+label="chave brapi"/);
  assert.match(s, /QuadradinhosCopiarColar rotulo="chave brapi" valor=\{brapiKey\} secreto/);
  assert.doesNotMatch(s, /Copiar acesso|Copiar chave/);
  assert.doesNotMatch(s, /conn-chave-brapi[^>]*type="text"/);
});

test('chave salva só no aparelho e importa do Meu IR sem sobrescrever', () => {
  const s = ler('src/lib/storage.ts');
  assert.match(s, /brapiKey: 'central-brapi-token'/);
  assert.match(s, /BRAPI_FONTE_MEUI_R = 'mdi-brapi-token'/);
  assert.match(s, /export function importarChaveBrapiDoAparelho/);
  assert.match(s, /if \(atual\) return \{ chave: atual, importada: false \}/);
  assert.match(s, /export function salvarChaveBrapi/);
  assert.doesNotMatch(s, /console\./);
});

test('sincronizar usa brapi nas cotações e mantém anteriores em erro', () => {
  const a = ler('src/App.tsx');
  const s = ler('src/lib/storage.ts');
  assert.match(a, /buscarCotacoesBrapi\(irData, chave\)/);
  assert.match(a, /brapi: erro \(cotações anteriores mantidas\)/);
  assert.match(s, /https:\/\/brapi\.dev\/api\/quote\//);
  assert.match(s, /a\.type !== 'tesouro'/);
});

test('versão 3.3.12', () => {
  assert.equal(JSON.parse(ler('package.json')).version, '3.3.12');
  assert.match(ler('public/sw.js'), /salro-central-v3-3-12/);
});
