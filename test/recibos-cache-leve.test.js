import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const ler = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

test('cache do Recibos é leve: sem foto/OCR/linhas, só campos usados', () => {
  const s = ler('src/lib/storage.ts');
  assert.match(s, /export function compactarCachePonte/);
  assert.match(s, /CAMPOS_RECIBO_CACHE/);
  assert.match(s, /k === 'photo' \|\| k === 'foto' \|\| k === 'ocrText'/);
  assert.doesNotMatch(s, /console\./);
});

test('✓ só após gravar; erro visível com motivo, sem sucesso silencioso', () => {
  const a = ler('src/App.tsx');
  const s = ler('src/lib/storage.ts');
  assert.match(s, /set\(k: string, v: unknown\): boolean/);
  assert.match(s, /export function validarLeituraPonte/);
  assert.match(s, /backup do Recibos sem itens legíveis/);
  assert.match(a, /validarLeituraPonte\(id, data\)/);
  assert.match(a, /if \(!store\.set\(cacheKey, compactarCachePonte\(id, data\)\)\)/);
  assert.match(a, /sem espaço neste aparelho/);
});

test('versão 3.3.14', () => {
  assert.equal(JSON.parse(ler('package.json')).version, '3.3.14');
  assert.match(ler('public/sw.js'), /salro-central-v3-3-14/);
});
