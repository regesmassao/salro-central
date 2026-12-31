import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const ler = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

test('componente: dois quadradinhos rotulados, clipboard read/write + fallback', () => {
  const c = ler('src/components/ui/input.tsx');
  assert.match(c, /export function QuadradinhosCopiarColar/);
  assert.match(c, /aria-label=\{`Copiar \$\{rotulo\}/);
  assert.match(c, /aria-label=\{`Colar no campo \$\{rotulo\}`\}/);
  assert.match(c, /title=\{`Copiar \$\{rotulo\}/);
  assert.match(c, /trate como senha: cole só onde confiar/);
  assert.match(c, /Toque e segure no campo/);
  assert.match(c, /navigator\.clipboard\.writeText/);
  assert.match(c, /navigator\.clipboard\.readText/);
  assert.match(c, /h-\[38px\] w-\[38px\]/);
  assert.doesNotMatch(c, /console\./);
});

test('Conexões: link+chave de cada ponte e brapi com quadradinhos, sem Copiar acesso', () => {
  const s = ler('src/components/Sheets.tsx');
  assert.match(s, /QuadradinhosCopiarColar rotulo=\{`link \$\{CONN_KEYS\[id\]\.label\}`\}/);
  assert.match(s, /QuadradinhosCopiarColar rotulo=\{`chave secreta \$\{CONN_KEYS\[id\]\.label\}`\} valor=\{values\[id\]\.key\} secreto/);
  assert.match(s, /QuadradinhosCopiarColar rotulo="chave brapi" valor=\{brapiKey\} secreto/);
  assert.doesNotMatch(s, /Copiar acesso|Copiar chave/);
  assert.match(s, /Importar deste aparelho/);
  assert.match(s, /<SecretInput\s+id=\{`conn-chave-\$\{id\}`\}/);
  assert.match(s, /<SecretInput\s+id="conn-chave-brapi"/);
});

test('versão 3.3.15, SW, manual e STATUS', () => {
  assert.equal(JSON.parse(ler('package.json')).version, '3.3.15');
  assert.match(ler('public/sw.js'), /salro-central-v3-3-15/);
  assert.match(ler('index.html'), /v=3\.3\.15/);
  assert.match(ler('manual-dos-apps-central.md'), /v3\.3\.15/);
  assert.match(ler('STATUS.md'), /v3\.3\.15/);
});
